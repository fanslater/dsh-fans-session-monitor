/**
 * Host half of dsh-fans-session-monitor.
 *
 * The client owns the sidebar and overview. This half exposes one narrow,
 * token-gated read-only route for the evidence the renderer cannot see:
 * Host boot time plus the last turn boundary of currently active Sessions.
 * It never returns session content, titles, prompts, or tool results.
 *
 * @module dsh-fans-session-monitor
 */

import { readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const ROUTE = "/session-monitor/runtime";
const CLIENT_TOKEN = /^[A-Za-z0-9_-]{16,128}$/;
let registeredToken = null;

/**
 * 会话目录清单不能缓存：一次全量扫描在 85 个会话时约 2ms，而缓存会带来一个真实
 * 副作用——刚创建、目录尚未进入上一轮缓存的会话会被误判成“已删除”，从总览里
 * 短暂消失。正确性优先，这里每次请求都重新扫盘。
 */

function dshHome() {
  return process.env.DSH_HOME ?? join(homedir(), ".dsh");
}

/**
 * 列出磁盘上真实存在的会话目录名（`session-<uuid>`）。
 * @returns 存在的会话目录集合；读取失败返回 null（调用方按“未知、全部保留”处理）。
 */
function existingSessionIds() {
  const root = join(dshHome(), "sessions");
  let buckets;
  try {
    buckets = readdirSync(root, { withFileTypes: true });
  } catch {
    return null;
  }
  const ids = new Set();
  for (const bucket of buckets) {
    if (bucket.isDirectory() !== true) continue;
    let entries;
    try {
      entries = readdirSync(join(root, bucket.name), { withFileTypes: true });
    } catch {
      // 单个 bucket 读不到时无法给出可信结论，整体放弃（fail open）。
      return null;
    }
    for (const entry of entries) {
      if (entry.isDirectory() === true && entry.name.startsWith("session-")) ids.add(entry.name);
    }
  }
  return ids;
}

/**
 * 找出客户端仍在列举、但磁盘上已无会话目录的 id。
 *
 * 会话被彻底删除后，DSH 的 store 可能仍持有它，本插件若照单全收就会把已删除的
 * 会话继续列在会话总览里（折叠头徽标也会把它算进去）。这里以磁盘为准给出名单，
 * 客户端据此过滤。任何读取异常都返回空名单，保证“宁可多显示，也不误藏”。
 *
 * @param ids - 客户端列举的会话 id。
 * @returns 磁盘上已不存在的 id 列表。
 */
function missingSessions(ids) {
  const existing = existingSessionIds();
  if (existing === null) return [];
  // 兜底：sessions 根存在却一个会话目录都没有，而客户端仍列着若干会话，说明
  // DSH_HOME 很可能指错了目录。此时若照常判定，会把全部会话判成“已删除”并连带
  // 清掉它们的标记，代价远大于漏报，因此直接放弃判定。
  if (existing.size === 0 && ids.length > 0) return [];
  const out = [];
  for (const id of ids) {
    const bare = id.startsWith("session-") ? id.slice("session-".length) : id;
    if (existing.has(id) || existing.has(`session-${bare}`) || existing.has(bare)) continue;
    out.push(id);
  }
  return out;
}

/** Host services needed before the route can be registered. */
export const inject = ["webServer"];

function sendJson(res, status, body) {
  // A client that disconnects mid-request leaves the response destroyed/ended;
  // writing then throws, and an exception here would escape the HTTP callback.
  if (res.writableEnded === true || res.destroyed === true) return;
  try {
    res.writeHead(status, {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    });
    res.end(JSON.stringify(body));
  } catch {
    try {
      res.destroy();
    } catch {
      /* already gone */
    }
  }
}

function bootInfo() {
  return {
    bootAt: Date.now() - Math.floor(process.uptime() * 1000),
    pid: process.pid,
  };
}

function turnStateOf(session) {
  const log = Array.isArray(session?.log) ? session.log : [];
  let lastStart = null;
  let lastEnd = null;
  for (const event of log) {
    if (event?.type === "turn/start") lastStart = event;
    else if (event?.type === "turn/end") lastEnd = event;
  }
  const open = lastStart !== null && (lastEnd === null || lastStart.seq > lastEnd.seq);
  const reason = lastEnd?.data?.reason?.kind;
  const abortCause = lastEnd?.data?.reason?.reason?.kind;
  let lastTurn = "none";
  if (open) lastTurn = "open";
  else if (
    reason === "interrupted" ||
    reason === "aborted" ||
    reason === "blocked" ||
    reason === "error" ||
    reason === "max-tokens"
  ) {
    lastTurn = "interrupted";
  } else if (lastEnd !== null) {
    // completed and forked turns are settled completions.
    lastTurn = "completed";
  }
  return {
    lastTurn,
    lastReason: reason ?? null,
    lastAbortCause: abortCause ?? null,
    lastEventAt: Number(log.at(-1)?.time) || 0,
    lastTurnEndAt: Number(lastEnd?.time) || 0,
  };
}

function runState(ctx, ids) {
  const sessions = ctx.get("sessions") ?? ctx.sessions;
  const agents = ctx.get("agents") ?? ctx.agents;
  const out = {};
  for (const id of ids) {
    let session;
    try {
      session = sessions?.get?.(id);
    } catch {
      session = undefined;
    }
    if (session === undefined) continue;
    let agent;
    try {
      agent = agents?.get?.(id);
    } catch {
      agent = undefined;
    }
    const turn = turnStateOf(session);
    out[id] = {
      running: agent?.status === "running",
      agentAvailable: agent !== undefined,
      ...turn,
    };
  }
  return out;
}

function handle(ctx, req, res) {
  if (req.method !== "POST") {
    sendJson(res, 405, { ok: false, message: "只接受 POST" });
    return;
  }
  let body = "";
  let oversized = false;
  req.setEncoding("utf8");
  req.on("data", (chunk) => {
    if (oversized) return;
    body += chunk;
    if (body.length > 64 * 1024) {
      oversized = true;
      sendJson(res, 413, { ok: false, message: "请求体过大" });
      req.destroy();
    }
  });
  req.on("end", () => {
    // 事件回调里的异常会逃成 uncaughtException（可直接打崩主进程），必须就地兜住。
    try {
      if (oversized) return;
      respondToRequest(ctx, req, res, body);
    } catch (error) {
      ctx.logger?.warn?.("session-monitor: runtime request failed", error);
      sendJson(res, 500, { ok: false, message: "服务端处理请求失败" });
    }
  });

  function respondToRequest(ctx, req, res, body) {
    let request;
    try {
      request = JSON.parse(body);
    } catch {
      sendJson(res, 400, { ok: false, message: "请求不是合法 JSON" });
      return;
    }
    if (request === null || typeof request !== "object" || Array.isArray(request)) {
      sendJson(res, 400, { ok: false, message: "请求不是合法对象" });
      return;
    }
    if (request.action === "register") {
      if (typeof request.token !== "string" || !CLIENT_TOKEN.test(request.token)) {
        sendJson(res, 400, { ok: false, message: "令牌不合法" });
        return;
      }
      registeredToken = request.token;
      sendJson(res, 200, { ok: true });
      return;
    }
    const provided =
      (typeof request.token === "string" ? request.token : null) ??
      req.headers["x-session-monitor-token"];
    if (provided === null || provided !== registeredToken) {
      sendJson(res, 403, { ok: false, message: "无效的状态监测令牌" });
      return;
    }
    if (request.action !== "run-state" || !Array.isArray(request.sessionIds) || request.sessionIds.length > 200) {
      sendJson(res, 400, { ok: false, message: "请求参数不合法" });
      return;
    }
    const ids = [...new Set(request.sessionIds)].filter(
      (id) => typeof id === "string" && /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/.test(id),
    );
    sendJson(res, 200, {
      ok: true,
      ...bootInfo(),
      sessions: runState(ctx, ids),
      missing: missingSessions(ids),
    });
  }
}

export function apply(ctx) {
  const webServer = ctx.get("webServer") ?? ctx.webServer;
  if (webServer === undefined || webServer === null) {
    ctx.logger?.warn?.("session-monitor: webServer unavailable; runtime route disabled");
    return;
  }
  ctx.effect(
    () => {
      try {
        return webServer.register({
          kind: "exact",
          path: ROUTE,
          handler: (req, res) => handle(ctx, req, res),
        });
      } catch (error) {
        // 路由注册失败（例如路径冲突）不能让插件整体加载失败：客户端在没有该
        // 证据源时会自动降级（403/不可达都只是少一份样本）。
        ctx.logger?.warn?.("session-monitor: runtime route registration failed", error);
        return undefined;
      }
    },
    "session-monitor: runtime route",
  );
  ctx.logger?.info?.("session-monitor: token-gated runtime route registered");
}

export const name = "session-monitor";

/** Test-only surface; not used by the Host at runtime. */
export const __test = { sendJson, turnStateOf, runState, handle, missingSessions, existingSessionIds };

/**
 * 兼容保留：清单不再缓存，测试里调用它无副作用。
 */
export function __resetDirCache() {}
