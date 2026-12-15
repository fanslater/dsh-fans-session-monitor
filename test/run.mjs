import assert from "node:assert";
import { existsSync, readFileSync } from "node:fs";
import vm from "node:vm";

const file = "D:/__workspace/__workspace_ai/20261105_DSH插件整理安装/plugins/dsh-fans-session-monitor/lib/client.js";
const store = new Map();
const fakeReact = {
  createElement(type, props, ...children) {
    return { type, props: props ?? {}, children };
  },
  useState(initial) {
    return [typeof initial === "function" ? initial() : initial, () => {}];
  },
  useEffect() {},
  useMemo(factory) {
    return factory();
  },
  useCallback(fn) {
    return fn;
  },
};
let captured;
const sandbox = {
  window: {
    __ModuleLoader__: {
      load(definition) {
        captured = definition.factory((name) => (name === "react" ? fakeReact : {}));
      },
    },
    localStorage: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
    },
    addEventListener() {},
    removeEventListener() {},
    requestAnimationFrame(callback) {
      callback();
      return 1;
    },
    setTimeout() {},
    setInterval() { return 0; },
    clearInterval() {},
    innerWidth: 1280,
  },
  document: {
    querySelectorAll: () => [],
    querySelector: () => null,
    getElementById: () => null,
    createElement: () => ({ remove() {} }),
    head: { appendChild() {} },
    body: {},
    documentElement: {
      setAttribute() {},
      removeAttribute() {},
      style: { setProperty() {}, removeProperty() {} },
    },
  },
  MutationObserver: class {
    observe() {}
    disconnect() {}
  },
  // Bare timer globals exist in the renderer too; the helper stubs above only
  // cover the window.* form.
  setTimeout() {
    return 0;
  },
  clearTimeout() {},
  setInterval() {
    return 0;
  },
  clearInterval() {},
  console,
};
vm.createContext(sandbox);
sandbox.localStorage = sandbox.window.localStorage;
vm.runInContext(readFileSync(file, "utf8"), sandbox, { filename: file });

const { resolveStatus, normalizeSettings, readSettings, setOverride, clearOverride, SettingsPage, updateSettings, collectLive, rememberSticky, forgetSticky, injectRuntime, clearRuntime, BUCKETS, PHASE_LABELS, MENU_ICONS, normalizeOverrides, aggregateWorkspaces, isUngroupedHeaderKey, isWorkspaceCollapsed, clearCorrection, clearStateMark, isRunningForPulse, shouldSettlePulse, loadBootScene, sceneSnapshot } = captured.__test;

// "保存配置后必须立即生效"：解析器每次都读取当前 settings，下面逐项验证
// 同一份会话数据在不同设置下得到不同结果（而不是要重启才变）。
const liveRun = { id: "s-config", updatedAt: Date.now() - 3 * 3600 * 1000, running: true, agentAvailable: true, pending: null, unread: false, subagents: 0 };
assert.ok(resolveStatus(liveRun, normalizeSettings({ quietRunMinutes: 30 })).note.includes("无新输出"));
assert.equal(resolveStatus(liveRun, normalizeSettings({ quietRunMinutes: 0 })).note, "运行中");
assert.equal(normalizeSettings({ quietRunMinutes: 0 }).quietRunMinutes, 0, "0 must be preserved, not treated as empty");

const idleSeen = { ...liveRun, running: false, updatedAt: Date.now() };
rememberSticky("s-config", "seen", Date.now());
assert.equal(resolveStatus(idleSeen, normalizeSettings({ stickyColors: true, showSeen: true })).bucket, "seen");
assert.equal(resolveStatus(idleSeen, normalizeSettings({ stickyColors: false })).bucket, null, "stickyColors off must drop the retained colour");
rememberSticky("s-config", "seen", Date.now());
assert.equal(resolveStatus(idleSeen, normalizeSettings({ showSeen: false })).bucket, null, "showSeen off must hide the seen state");
forgetSticky("s-config");

// stickyHours is read at resolve time: a 2h-old mark expires at 1h but holds at 24h.
const marked2hAgo = Date.now() - 2 * 3600 * 1000;
setOverride("s-config", "archived", idleSeen.updatedAt, marked2hAgo);
assert.notEqual(resolveStatus({ ...idleSeen, id: "s-config" }, normalizeSettings({ stickyHours: 1 })).source, "manual");
// The expired attempt cleared the mark, so re-mark before the 24h check.
setOverride("s-config", "archived", idleSeen.updatedAt, marked2hAgo);
assert.equal(resolveStatus({ ...idleSeen, id: "s-config" }, normalizeSettings({ stickyHours: 24 })).bucket, "archived");
clearOverride("s-config");

// The save path itself must persist and be readable straight away.
updateSettings({ quietRunMinutes: 5, stickyHours: 48 });
const stored = readSettings();
assert.equal(stored.quietRunMinutes, 5);
assert.equal(stored.stickyHours, 48);
updateSettings({ quietRunMinutes: 30, stickyHours: 24 });

// 「恢复上次关闭时的现场」/「现场有效期」改动必须立即生效，而不是等重启。
const SCENE_KEY = "dsh-session-overview.scene.v1";
const scenePayload = { version: 1, savedAt: Date.now(), sessions: { "s-scene": { running: true, pending: null, unread: false, lastActivity: Date.now(), seenAt: 0 } } };
sandbox.localStorage.setItem(SCENE_KEY, JSON.stringify(scenePayload));
loadBootScene(normalizeSettings({ restoreScene: true, sceneHours: 24 }));
assert.equal(sceneSnapshot().hasBoot, true, "restoreScene on must load the saved scene");
loadBootScene(normalizeSettings({ restoreScene: false, sceneHours: 24 }));
assert.equal(sceneSnapshot().hasBoot, false, "turning restoreScene off must clear the loaded scene");
assert.equal(sceneSnapshot().summary, null, "turning restoreScene off must clear the banner summary");
loadBootScene(normalizeSettings({ restoreScene: true, sceneHours: 24 }));
assert.equal(sceneSnapshot().hasBoot, true, "re-enabling must reload the scene");
const staleScene = { version: 1, savedAt: Date.now() - 48 * 3600 * 1000, sessions: { "s-scene": { running: true, pending: null, unread: false, lastActivity: Date.now(), seenAt: 0 } } };
sandbox.localStorage.setItem(SCENE_KEY, JSON.stringify(staleScene));
loadBootScene(normalizeSettings({ restoreScene: true, sceneHours: 24 }));
assert.equal(sceneSnapshot().hasBoot, false, "a scene older than sceneHours must be dropped");
loadBootScene(normalizeSettings({ restoreScene: true, sceneHours: 72 }));
assert.equal(sceneSnapshot().hasBoot, true, "raising sceneHours must accept the same scene");
sandbox.localStorage.removeItem(SCENE_KEY);

// Every bucket must have a trailing state word; a missing entry renders the
// literal "undefined" on the row (regression: archived had no label).
for (const bucket of BUCKETS) {
  assert.equal(typeof PHASE_LABELS[bucket.key], "string", `missing PHASE_LABELS entry for ${bucket.key}`);
}
const settings = normalizeSettings({});

// All seven manual phases must survive a reload — the loader used to keep only
// running/interrupted, so archived/review/waiting/unread/seen marks vanished
// after a DSH restart while still looking applied in memory.
const rawOverrides = normalizeOverrides({
  version: 1,
  sessions: {
    a: { phase: "archived", at: 1, basisUpdatedAt: 0 },
    b: { phase: "review", at: 2, basisUpdatedAt: 0 },
    c: { phase: "waiting", at: 3, basisUpdatedAt: 0 },
    d: { phase: "running", at: 4, basisUpdatedAt: 0 },
    e: { phase: "interrupted", at: 5, basisUpdatedAt: 0 },
    f: { phase: "unread", at: 6, basisUpdatedAt: 0 },
    g: { phase: "seen", at: 7, basisUpdatedAt: 0 },
    h: { phase: "bogus", at: 8, basisUpdatedAt: 0 },
  },
});
assert.equal(Object.keys(rawOverrides.sessions).length, 7, "all seven phases must survive override normalization");
for (const phase of ["archived", "review", "waiting", "running", "interrupted", "unread", "seen"]) {
  assert.ok(
    Object.values(rawOverrides.sessions).some((entry) => entry.phase === phase),
    `override phase ${phase} was dropped on load`,
  );
}

// The basis snapshot must survive a round trip and be sanitised on load:
// a corrupt pending kind must not stay as-is, or `pendingChanged` would compare
// it against the real kind forever and wipe every fresh mark.
const basisRoundTrip = normalizeOverrides({
  version: 1,
  sessions: {
    ok: { phase: "waiting", at: 1, basisUpdatedAt: 9, basisRunning: true, basisPending: "question", basisUnread: true },
    junkPending: { phase: "waiting", at: 1, basisUpdatedAt: 9, basisPending: "not-a-kind" },
    numericPending: { phase: "waiting", at: 1, basisUpdatedAt: 9, basisPending: 123 },
    legacy: { phase: "seen", at: 1, basisUpdatedAt: 0 },
  },
});
assert.deepEqual(
  {
    running: basisRoundTrip.sessions.ok.basisRunning,
    pending: basisRoundTrip.sessions.ok.basisPending,
    unread: basisRoundTrip.sessions.ok.basisUnread,
  },
  { running: true, pending: "question", unread: true },
  "a complete basis snapshot must round-trip",
);
assert.equal(basisRoundTrip.sessions.junkPending.basisPending, null, "an unknown pending kind normalises to null");
assert.equal(basisRoundTrip.sessions.numericPending.basisPending, null, "a non-string pending kind normalises to null");
assert.deepEqual(
  {
    running: basisRoundTrip.sessions.legacy.basisRunning,
    pending: basisRoundTrip.sessions.legacy.basisPending,
    unread: basisRoundTrip.sessions.legacy.basisUnread,
  },
  { running: false, pending: null, unread: false },
  "legacy records default to “nothing was active at mark time”",
);

// 折叠判定：aria-expanded 是 DSH 的真·折叠布尔，为 "true" 必须否决；
// 只看“行数 0”会把「会话全被归档且隐藏归档」误判成折叠。
assert.equal(isWorkspaceCollapsed("false", 0, 5), true, "aria-expanded=false + sessions = collapsed");
assert.equal(isWorkspaceCollapsed("false", 0, 0), false, "no sessions at all is not collapsed");
assert.equal(isWorkspaceCollapsed("true", 0, 5), false, "aria-expanded=true overrides the row count (all sessions archived+hidden)");
assert.equal(isWorkspaceCollapsed("true", 3, 5), false);
assert.equal(isWorkspaceCollapsed(null, 0, 5), true, "missing aria-expanded falls back to row count");
assert.equal(isWorkspaceCollapsed(null, 2, 5), false, "partially expanded still renders rows");
assert.equal(isWorkspaceCollapsed(null, 0, 0), false);

// The 「未分组」 header row-key is "workspace:" with an empty id (measured in the
// live DOM). Misreading it as a workspace made the group fall back to rows and
// reorder on collapse.
assert.equal(isUngroupedHeaderKey("workspace:"), true);
assert.equal(isUngroupedHeaderKey("workspace:null"), true);
assert.equal(isUngroupedHeaderKey("workspace: undefined"), true);
assert.equal(isUngroupedHeaderKey(null), true);
assert.equal(isUngroupedHeaderKey("workspace:8a941d12-ed0b-44e3-957b-6b8ca073aa37"), false);
assert.equal(isUngroupedHeaderKey("overflow:3"), false);

// Workspace aggregation must come from the model, so collapsing a workspace
// (which unmounts its rows) cannot change its sort key or header badge.
const aggNow = Date.now();
const aggItems = [
  { id: "s-a1", workspaceId: "ws-a", updatedAt: aggNow - 1000 },
  { id: "s-a2", workspaceId: "ws-a", updatedAt: aggNow },
  { id: "s-b1", workspaceId: "ws-b", updatedAt: aggNow - 5000 },
  { id: "s-c1", workspaceId: null, updatedAt: aggNow },
];
const aggPhases = new Map([
  ["s-a1", { bucket: "interrupted" }],
  ["s-a2", { bucket: "running" }],
  ["s-b1", { bucket: "seen" }],
  ["s-c1", { bucket: "running" }],
]);
const agg = aggregateWorkspaces(aggItems, aggPhases, settings);
assert.equal(agg.get("ws-a").at, aggNow, "workspace activity is the newest model session");
assert.equal(agg.get("ws-a").best.phase, "running", "strongest phase wins the header badge");
assert.equal(agg.get("ws-a").count, 1);
assert.equal(agg.get("ws-b").best.phase, "seen");
// Ungrouped sessions aggregate under the null key so the 「未分组」 section keeps
// its sort position and badge while collapsed.
assert.equal(agg.get(null).at, aggNow, "ungrouped activity is aggregated under null");
assert.equal(agg.get(null).best.phase, "running");
// Same input, same result: no DOM involvement, so toggling cannot reorder.
const aggAgain = aggregateWorkspaces(aggItems, aggPhases, settings);
assert.deepEqual(
  [...aggAgain.entries()].map(([k, v]) => [k, v.at, v.best?.phase ?? null]),
  [...agg.entries()].map(([k, v]) => [k, v.at, v.best?.phase ?? null]),
);

// The count must be order-independent: when every session shares the winning
// state, all of them must be counted. The old tie-break reset the count to 1
// whenever a later session had a newer activity time, so N sessions could read
// as few as 1 depending on the sessions.byId iteration order.
{
  const times = [8, 21, 240, 240, 240, 540].map((m) => m * 60000);
  const orders = [
    [0, 1, 2, 3, 4, 5],
    [5, 0, 1, 2, 3, 4],
    [0, 5, 1, 2, 3, 4],
    [5, 4, 3, 2, 1, 0],
  ];
  for (const order of orders) {
    const items = order.map((i) => ({ id: `c${i}`, workspaceId: "ws-arch", updatedAt: aggNow - times[i] }));
    const phases = new Map(order.map((i) => [`c${i}`, { bucket: "archived" }]));
    const counted = aggregateWorkspaces(items, phases, settings).get("ws-arch");
    assert.equal(counted.best.phase, "archived");
    assert.equal(counted.count, 6, `all-archived count must be 6 regardless of order ${order.join(",")}`);
    assert.equal(counted.total, 6);
  }
  // A stronger state still wins and carries only its own count.
  const mixedItems = times.map((t, i) => ({ id: `m${i}`, workspaceId: "ws-mix", updatedAt: aggNow - t }));
  mixedItems.push({ id: "m-extra", workspaceId: "ws-mix", updatedAt: aggNow });
  const mixedPhases = new Map(times.map((_, i) => [`m${i}`, { bucket: "archived" }]));
  mixedPhases.set("m-extra", { bucket: "waiting" });
  const mixedAgg = aggregateWorkspaces(mixedItems, mixedPhases, settings).get("ws-mix");
  assert.equal(mixedAgg.best.phase, "waiting");
  assert.equal(mixedAgg.count, 1, "the count belongs to the winning state only");
  assert.equal(mixedAgg.total, 7);
}

// The header badge is a COUNT of sessions, not a state of the workspace itself:
// even a single session must read 「1 个 <状态>」. The count always covers only
// the winning (strongest) state, so it is never 0 when a best state exists.
for (const [, value] of agg) {
  if (value.best === null) {
    assert.equal(value.count, 0, "no best state means no badge count");
  } else {
    assert.ok(value.count >= 1, `best state must come with a nonzero count: ${value.best.phase}`);
  }
}
const badgeCase = aggregateWorkspaces(
  [
    { id: "b1", workspaceId: "ws", updatedAt: aggNow },
    { id: "b2", workspaceId: "ws", updatedAt: aggNow - 1 },
    { id: "b3", workspaceId: "ws", updatedAt: aggNow - 2 },
  ],
  new Map([
    ["b1", { bucket: "waiting" }],
    ["b2", { bucket: "waiting" }],
    ["b3", { bucket: "running" }],
  ]),
  settings,
).get("ws");
assert.equal(badgeCase.best.phase, "waiting", "strongest state wins regardless of order");
assert.equal(badgeCase.count, 2, "count covers only the winning state, not every highlighted session");

// The badge must always render「<状态> ×N」 (option C), so a lone session is still
// a statistic and cannot be read as the workspace's own state.
const clientSource = readFileSync(file, "utf8");
assert.ok(
  clientSource.includes('content: attr(data-busy-label) " ×" attr(data-busy-count)'),
  "header badge must render「<状态> ×N」 so it cannot be read as the workspace's own state",
);
assert.ok(!clientSource.includes("data-busy-multi"), "the count must not be conditional on count > 1");

// The badge must always carry the count, and the count must come AFTER the state
// name so a lone session still reads as a statistic (「待审核 ×1」).
assert.ok(
  clientSource.indexOf('attr(data-busy-label)') <
    clientSource.indexOf('attr(data-busy-count)', clientSource.indexOf("data-busy-header=\"true\"]::after")),
  "the badge must put the state name before the count",
);


// The badge text must sit on ONE baseline: laying 「状态名 / × / 数字」 out with
// inline-flex turns them into separate anonymous flex items centred per line box,
// and line-height:1 clips CJK glyphs — together they visibly offset the glyphs.
const badgeStart = clientSource.indexOf('[class*="_projectRow"][data-busy-header="true"]::after');
assert.ok(badgeStart >= 0, "badge rule must exist");
const badgeBody = clientSource
  .slice(badgeStart, clientSource.indexOf("}", badgeStart))
  .replace(/\/\*[\s\S]*?\*\//g, "");
assert.ok(!badgeBody.includes("inline-flex"), "badge text must not be laid out as flex items");
assert.ok(!/line-height:\s*1\s*;/.test(badgeBody), "badge line-height:1 clips CJK glyphs");
assert.ok(/line-height:\s*17px/.test(badgeBody), "badge line-height must equal its height");

// The collapse badge is driven by aria-expanded, so the observer must watch it:
// a workspace whose rows are all hidden by the archive filter changes ONLY that
// attribute when toggled, and without it the badge waits for the 30s timer.
const filterStart = clientSource.indexOf("attributeFilter:");
assert.ok(filterStart > 0, "the sidebar observer must declare an attributeFilter");
const filterBody = clientSource.slice(filterStart, clientSource.indexOf("]", filterStart));
assert.ok(filterBody.includes('"aria-expanded"'), "attributeFilter must include aria-expanded");

// Our own attributes must stay out of the filter, otherwise each paint retriggers.
for (const own of ["data-busy-header", "data-busy-session", "data-busy-label", "data-busy-count"]) {
  assert.ok(!filterBody.includes(`"${own}"`), `${own} must not be watched (self-trigger loop)`);
}


const colored = normalizeSettings({
  stateColors: { review: "not-a-color", seen: "#0A91B2", waiting: "eab308", running: "#48f" },
});
assert.equal(colored.stateColors.review, "#f97316", "invalid hex must fall back to the default");
assert.equal(colored.stateColors.seen, "#0a91b2");
assert.equal(colored.stateColors.waiting, "#eab308");
assert.equal(colored.stateColors.running, "#4488ff", "3-digit hex expands");
// 默认配色：未查看 = 青、已查看 = 绿（两个「已完成」状态的颜色按需求互换过）。
assert.equal(normalizeSettings({}).stateColors.unread, "#00c8c8", "未查看 must default to the cyan tone");
assert.equal(normalizeSettings({}).stateColors.seen, "#22c55e", "已查看 must default to the green tone");

// Long-running tasks are authoritative; elapsed time must not turn them red.
const staleRunning = {
  id: "session-running",
  updatedAt: Date.now() - 3 * 3600 * 1000,
  running: true,
  agentAvailable: true,
  pending: null,
  unread: false,
  subagents: 0,
};
const running = resolveStatus(staleRunning, settings);
assert.equal(running.bucket, "running");
assert.ok(running.note.includes("无新输出"), running.note);

// An explicit manual correction is shared by both surfaces.
const idle = { ...staleRunning, running: false, updatedAt: Date.now() };
setOverride("session-running", "interrupted", idle.updatedAt);
assert.equal(resolveStatus(idle, settings).bucket, "interrupted");
clearOverride("session-running");
// 清掉人工修正后，该会话没有任何状态证据（没在跑、没未读、没已读记录），
// 因此属于「无状态」，不能凭空算成「已完成 · 已查看」。
assert.equal(resolveStatus(idle, settings).bucket, null);

// An idle Session with no read evidence at all is not part of the seven states:
// it must not be reported as 「已完成 · 已查看」, and no sticky may be fabricated
// for it (that used to accumulate forever and kept deleted sessions listed).
const oldIdle = { ...idle, id: "session-old", updatedAt: Date.now() - 3 * 24 * 3600 * 1000 };
forgetSticky("session-old");
for (let i = 0; i < 5; i += 1) {
  assert.equal(resolveStatus({ ...oldIdle, id: `session-idle-${i}` }, settings).bucket, null);
}
const stickyForTest = captured.__test.stickyFor;
assert.equal(stickyForTest("session-idle-0"), undefined, "an idle repaint must not fabricate a seen record");
assert.equal(stickyForTest("session-old"), undefined, "an old idle session must not fabricate a seen record");
// A deleted Session behaves exactly like that: DSH may still list it, but it has
// no state evidence, so it never reaches the overview (and can no longer be
// clicked into a session/not-found error).
const deleted = { ...oldIdle, id: "session-be63005e-657c-4b20-bf10-06388c74c430" };
assert.equal(resolveStatus(deleted, settings).bucket, null, "a deleted session must not be listed");

// Unread must persist across repaints; only selecting it or a recorded
// scene seenAt may promote it to seen.
rememberSticky("session-memory-unread", "unread", Date.now());
const memoryUnread = { ...idle, id: "session-memory-unread", running: false, unread: false, selected: false };
assert.equal(resolveStatus(memoryUnread, settings).bucket, "unread");
assert.equal(resolveStatus({ ...memoryUnread, selected: true }, settings).bucket, "seen");
assert.equal(resolveStatus(oldIdle, settings).bucket, null);
const oldUnread = { ...oldIdle, unread: true };
assert.equal(resolveStatus(oldUnread, settings).bucket, "unread");

// The selected row's official data-state is a direct renderer fact.
const selectedLive = { ...idle, id: "session-selected", running: false, selected: true, domState: "ongoing" };
assert.equal(resolveStatus(selectedLive, settings).bucket, "running");

// Host-completed turns: seen evidence must be NEWER than the completion.
// A sticky "seen" left over from a PREVIOUS turn must not swallow a fresh
// completion — the user reported exactly this false grey "已查看".
const turnDone = Date.now() - 5 * 60 * 1000;
const completedLive = {
  ...idle,
  id: "session-fresh-done",
  running: false,
  updatedAt: turnDone,
  unread: false,
  selected: false,
};
injectRuntime({ "session-fresh-done": { running: false, agentAvailable: true, lastTurn: "completed", lastTurnEndAt: turnDone } }, Date.now() - 60 * 1000);
forgetSticky("session-fresh-done");
assert.equal(resolveStatus(completedLive, settings).bucket, "unread", "fresh completion without read evidence must be unread");
// Selecting it promotes to seen and records a sticky AFTER the completion.
assert.equal(resolveStatus({ ...completedLive, selected: true }, settings).bucket, "seen");
assert.equal(resolveStatus({ ...completedLive, selected: false }, settings).bucket, "seen", "sticky seen written after the completion keeps it seen");
// A NEW turn completes after the sticky seen was recorded: must be unread again.
const secondTurnEnd = Date.now() - 60 * 1000;
injectRuntime({ "session-fresh-done": { running: false, agentAvailable: true, lastTurn: "completed", lastTurnEndAt: secondTurnEnd } }, Date.now());
assert.equal(
  resolveStatus({ ...completedLive, updatedAt: secondTurnEnd }, settings).bucket,
  "unread",
  "a new completion after a previous seen must be unread, not grey",
);
clearRuntime();

// Flip-back regression: the client snapshot's updatedAt can lag the Host's
// turn-end timestamp. Viewing must write the sticky at completion time so the
// NEXT paint (selection moved elsewhere) still passes its own freshness check.
const lagEnd = Date.now() - 60 * 1000;
const laggedLive = { ...completedLive, id: "session-lag", updatedAt: lagEnd - 40, running: false, unread: false };
injectRuntime({ "session-lag": { running: false, agentAvailable: true, lastTurn: "completed", lastTurnEndAt: lagEnd } }, Date.now());
forgetSticky("session-lag");
assert.equal(resolveStatus({ ...laggedLive, selected: true }, settings).bucket, "seen");
assert.equal(
  resolveStatus({ ...laggedLive, selected: false }, settings).bucket,
  "seen",
  "sticky written at completion time must survive the selection moving away",
);
clearRuntime();

// Manual 已完结 (archived): right-click mark, grey terminal state; new
// activity, running, pending, or unread auto-clears it like other overrides.
forgetSticky("session-arch");
setOverride("session-arch", "archived", Date.now());
const archLive = { ...idle, id: "session-arch", running: false, unread: false, selected: false };
const archived = resolveStatus(archLive, settings);
assert.equal(archived.bucket, "archived");
assert.equal(archived.note, "手动标记为已完结");
assert.equal(archived.source, "manual");
const afterActivity = resolveStatus({ ...archLive, updatedAt: Date.now() + 5000 }, settings);
assert.notEqual(afterActivity.bucket, "archived", "new activity must clear the archived override");
clearOverride("session-arch");

// 「已完结」 pins are explicit human decisions: they HOLD even on long-idle
// Sessions (stickyHours expiry only governs AUTOMATIC final states, not
// manual marks). Only contradictions or 清除状态修正 remove them.
setOverride("session-arch-old", "archived", Date.now() - 2 * 24 * 3600 * 1000);
const archOld = { ...idle, id: "session-arch-old", running: false, unread: false, selected: false, updatedAt: Date.now() - 2 * 24 * 3600 * 1000 };
const pinnedArchOld = resolveStatus(archOld, settings);
assert.equal(pinnedArchOld.source, "manual", "a manual mark on an old session must hold");
assert.equal(pinnedArchOld.bucket, "archived");
clearOverride("session-arch-old");

// 方案③: 「已完结」 expires stickyHours after it was MARKED (override.at),
// independent of activity — an old mark on a fresh session still expires.
setOverride("session-arch-exp", "archived", Date.now(), Date.now() - 2 * 24 * 3600 * 1000);
const archExpLive = { ...idle, id: "session-arch-exp", running: false, unread: false, selected: false, updatedAt: Date.now() };
const expiredMark = resolveStatus(archExpLive, settings);
assert.notEqual(expiredMark.source, "manual", "an expired 已完结 mark must be cleared");
assert.notEqual(expiredMark.bucket, "archived");
clearOverride("session-arch-exp");

// The other six manual marks NEVER time-expire, even when marked long ago.
setOverride("session-int-old", "interrupted", Date.now(), Date.now() - 2 * 24 * 3600 * 1000);
const intOld = { ...idle, id: "session-int-old", running: false, unread: false, selected: false, updatedAt: Date.now() };
const pinnedInt = resolveStatus(intOld, settings);
assert.equal(pinnedInt.source, "manual", "non-archived manual marks never time-expire");
assert.equal(pinnedInt.bucket, "interrupted");
clearOverride("session-int-old");

// Settled lifecycle: 已完结 cleared (manually or by timeout) must fall to the
// PLAIN style and stay there — not bounce back to the emerald seen.
const settleEnd = Date.now() - 3 * 60 * 1000;
injectRuntime({ "session-settle": { running: false, agentAvailable: true, lastTurn: "completed", lastTurnEndAt: settleEnd } }, Date.now());
forgetSticky("session-settle");
const settleLive = { ...completedLive, id: "session-settle", updatedAt: settleEnd, running: false, unread: false };
assert.equal(resolveStatus(settleLive, settings).bucket, "unread");
assert.equal(resolveStatus({ ...settleLive, selected: true }, settings).bucket, "seen");
setOverride("session-settle", "archived", settleLive.updatedAt);
assert.equal(resolveStatus(settleLive, settings).bucket, "archived");
// 清除状态标记 → settled memory → plain even though Host still says completed
clearOverride("session-settle");
rememberSticky("session-settle", "settled", settleEnd);
assert.equal(resolveStatus(settleLive, settings).bucket, null, "settled session must stay plain");
assert.equal(resolveStatus({ ...settleLive, selected: false, updatedAt: settleEnd }, settings).bucket, null);
// Opening a settled row alone must NOT re-highlight it.
assert.equal(resolveStatus({ ...settleLive, selected: true }, settings).bucket, null);
// Manual marks still win over settled (any of the seven phases).
setOverride("session-settle", "archived", settleLive.updatedAt);
assert.equal(resolveStatus({ ...settleLive, selected: true }, settings).bucket, "archived");
clearOverride("session-settle");
rememberSticky("session-settle", "settled", settleEnd);
setOverride("session-settle", "review", settleLive.updatedAt);
assert.equal(resolveStatus({ ...settleLive, selected: true }, settings).bucket, "review");
clearOverride("session-settle");
rememberSticky("session-settle", "settled", settleEnd);
// Automatic contradictions still beat settled.
assert.equal(resolveStatus({ ...settleLive, unread: true }, settings).bucket, "unread");
assert.equal(resolveStatus({ ...settleLive, running: true }, settings).bucket, "running");
// New activity breaks settled and falls back to automatic judgment.
const afterActivitySettled = resolveStatus({ ...settleLive, updatedAt: settleEnd + 1000 }, settings);
assert.notEqual(afterActivitySettled.bucket, null, "new activity after settling must leave the plain state");
assert.notEqual(afterActivitySettled.source, "settled", "new activity must not stay in settled");
forgetSticky("session-settle");
// A NEW completion after settling breaks the plain state.
const newEnd = Date.now() - 30 * 1000;
injectRuntime({ "session-settle": { running: false, agentAvailable: true, lastTurn: "completed", lastTurnEndAt: newEnd } }, Date.now());
assert.equal(
  resolveStatus({ ...settleLive, updatedAt: newEnd }, settings).bucket,
  "unread",
  "a new completion after settling must show unread again",
);
clearOverride("session-settle");
clearRuntime();

// 清除状态修正 vs 清除状态标记 must differ:
// - correction restores the previous automatic/seen highlight;
// - mark-clear is the early-timeout backdoor and writes settled plain.
const clearLive = {
  ...idle,
  id: "session-clear-kinds",
  running: false,
  unread: false,
  selected: false,
  updatedAt: Date.now() - 1000,
};
rememberSticky("session-clear-kinds", "seen", Date.now() - 500);
setOverride("session-clear-kinds", "archived", clearLive.updatedAt);
assert.equal(resolveStatus(clearLive, settings).bucket, "archived");
clearCorrection("session-clear-kinds");
assert.equal(resolveStatus(clearLive, settings).bucket, "seen", "清除状态修正 must restore the previous seen highlight");
setOverride("session-clear-kinds", "archived", clearLive.updatedAt);
assert.equal(resolveStatus(clearLive, settings).bucket, "archived");
clearStateMark("session-clear-kinds");
assert.equal(resolveStatus(clearLive, settings).bucket, null, "清除状态标记 is the early timeout and becomes plain");
forgetSticky("session-clear-kinds");

// The unified manual menu marks ANY of the seven states via override.
setOverride("session-mark-any", "review", Date.now());const markedReview = resolveStatus({ ...idle, id: "session-mark-any", running: false, unread: false }, settings);
assert.equal(markedReview.bucket, "review");
assert.equal(markedReview.note, "手动标记为待审核");
assert.equal(markedReview.source, "manual");
clearOverride("session-mark-any");
setOverride("session-mark-any", "seen", Date.now());
assert.equal(resolveStatus({ ...idle, id: "session-mark-any", running: false, unread: false }, settings).bucket, "seen");
clearOverride("session-mark-any");

// Opening a Session clears a manual "unread" pin: viewing contradicts unread.
setOverride("session-pin-unread", "unread", Date.now());
const pinnedUnread = { ...idle, id: "session-pin-unread", running: false, unread: false, selected: false };
assert.equal(resolveStatus(pinnedUnread, settings).bucket, "unread");
assert.equal(
  resolveStatus({ ...pinnedUnread, selected: true }, settings).bucket,
  "seen",
  "viewing a manually-pinned unread Session must flip it to seen",
);

// Regression: a settled (plain, no-highlight) Session marked unread, then
// opened, must become seen — not fall back to the plain settled row.
rememberSticky("session-pin-settled", "settled", Date.now() - 1000);
setOverride("session-pin-settled", "unread", Date.now());
const settledPinned = {
  ...idle,
  id: "session-pin-settled",
  running: false,
  unread: false,
  selected: false,
  updatedAt: Date.now() - 5000,
};
assert.equal(resolveStatus(settledPinned, settings).bucket, "unread");
assert.equal(
  resolveStatus({ ...settledPinned, selected: true }, settings).bucket,
  "seen",
  "opening a pinned unread Session must clear settled and show seen",
);

// Menu icon slot registrations must cover every menu icon key.
const iconKeys = Object.keys(captured.__test.MENU_ICONS ?? {});
for (const phase of ["review", "waiting", "running", "interrupted", "unread", "seen", "archived"]) {
  assert.ok(iconKeys.includes(phase), `missing menu icon for ${phase}`);
}
assert.ok(iconKeys.includes("mark") && iconKeys.includes("clear"), "menu parent/clear icons missing");

// Invalidation matrix: every manual phase must yield to real evidence —
// new activity, running, pending, or unread each clears the pin.
for (const phase of ["review", "waiting", "running", "interrupted", "unread", "seen", "archived"]) {
  const id = `pin-${phase}`;
  const base = { ...idle, id, running: false, unread: false, pending: null, selected: false };
  setOverride(id, phase, Date.now());
  assert.equal(resolveStatus(base, settings).source, "manual", `${phase} pin should hold without contradictions`);
  clearOverride(id);

  // new activity clears it
  setOverride(id, phase, Date.now());
  assert.notEqual(
    resolveStatus({ ...base, updatedAt: Date.now() + 60000 }, settings).source,
    "manual",
    `${phase} pin must clear on new activity`,
  );
  clearOverride(id);

  // running clears it
  setOverride(id, phase, Date.now());
  assert.notEqual(
    resolveStatus({ ...base, running: true }, settings).source,
    "manual",
    `${phase} pin must clear when the Session runs`,
  );
  clearOverride(id);

  // pending clears it
  setOverride(id, phase, Date.now());
  assert.notEqual(
    resolveStatus({ ...base, pending: "question" }, settings).source,
    "manual",
    `${phase} pin must clear when a pending interaction appears`,
  );
  clearOverride(id);

  // unread clears it
  setOverride(id, phase, Date.now());
  assert.notEqual(
    resolveStatus({ ...base, unread: true }, settings).source,
    "manual",
    `${phase} pin must clear when unread appears`,
  );
  clearOverride(id);
}

// Reported bug: while a Session sits in the automatic 「已完成 · 未查看」 state,
// any right-click mark was wiped inside the very same resolve — the old rule used
// “is unread now” instead of “did the automatic state change”, so marking looked
// ignored until you opened the Session (which clears unread).
//
// Rule: whoever happened later wins. A mark records a snapshot of the automatic
// state at mark time; only a change relative to that snapshot lets the automatic
// side take over again, and a fresh mark can then take over in turn.
{
  const id = "pin-while-unread";
  const unreadLive = { ...idle, id, running: false, unread: true, pending: null, selected: false };
  const unreadBasis = { running: false, pending: null, unread: true };
  for (const phase of ["review", "waiting", "running", "interrupted", "unread", "seen", "archived"]) {
    setOverride(id, phase, unreadLive.updatedAt, undefined, unreadBasis);
    const resolved = resolveStatus(unreadLive, settings);
    assert.equal(resolved.source, "manual", `${phase} mark made while already unread must survive`);
    assert.equal(resolved.bucket, phase);
    clearOverride(id);
  }
  // An unread that appears AFTER the mark still wins (basisUnread was false).
  setOverride(id, "waiting", unreadLive.updatedAt, undefined, { running: false, pending: null, unread: false });
  assert.notEqual(
    resolveStatus({ ...unreadLive, unread: true }, settings).source,
    "manual",
    "a newly appeared unread must still clear the mark",
  );
  clearOverride(id);
  // New activity still wins even when the mark was made while unread.
  setOverride(id, "waiting", unreadLive.updatedAt, undefined, unreadBasis);
  assert.notEqual(
    resolveStatus({ ...unreadLive, updatedAt: unreadLive.updatedAt + 60000 }, settings).source,
    "manual",
    "new activity must still clear a mark made while unread",
  );
  clearOverride(id);
  // Clicking the Session afterwards: only a manual 「已完成 · 未查看」 pin flips to
  // 「已完成 · 已查看」 (viewing contradicts unread). For the other six phases the
  // mark must stay — the automatic 「已查看」 only ever comes from 「未查看」 being
  // opened, and the displayed state is the manual mark.
  for (const phase of ["review", "waiting", "running", "interrupted", "unread", "seen", "archived"]) {
    setOverride(id, phase, unreadLive.updatedAt, undefined, unreadBasis);
    const clicked = resolveStatus({ ...unreadLive, unread: false, selected: true }, settings);
    if (phase === "unread") {
      assert.equal(clicked.bucket, "seen", "clicking a manually pinned unread must flip it to seen");
    } else {
      assert.equal(clicked.source, "manual", `clicking must not wipe a ${phase} mark`);
      assert.equal(clicked.bucket, phase);
    }
    clearOverride(id);
  }
}

// Mutual override for running / pending: marking while the Session is running or
// waiting must hold, and the automatic side takes over again only once that
// running/pending state actually changes.
{
  const id = "pin-running";
  const runningLive = { ...idle, id, running: true, unread: false, pending: null, selected: false };
  setOverride(id, "waiting", runningLive.updatedAt, undefined, { running: true, pending: null, unread: false });
  assert.equal(
    resolveStatus(runningLive, settings).source,
    "manual",
    "a mark made while the Session is already running must not be wiped immediately",
  );
  assert.equal(resolveStatus(runningLive, settings).bucket, "waiting");
  // The run ending is an automatic transition: it takes over again.
  assert.notEqual(
    resolveStatus({ ...runningLive, running: false }, settings).source,
    "manual",
    "the run ending must let the automatic state take over",
  );
  clearOverride(id);

  const id2 = "pin-pending";
  const pendingLive = { ...idle, id: id2, running: false, unread: false, pending: "question", selected: false };
  setOverride(id2, "archived", pendingLive.updatedAt, undefined, { running: false, pending: "question", unread: false });
  assert.equal(
    resolveStatus(pendingLive, settings).source,
    "manual",
    "a mark made while a pending interaction exists must not be wiped immediately",
  );
  // The pending interaction changing kind (or disappearing) is an automatic event.
  assert.notEqual(
    resolveStatus({ ...pendingLive, pending: "approval" }, settings).source,
    "manual",
    "a changed pending interaction must let the automatic state take over",
  );
  clearOverride(id2);
}

// Invariant demanded by the user: after ANY automatic state, a fresh manual mark
// must take effect immediately — the automatic side may never make marking
// impossible. This exhausts running × pending × unread against all seven phases.
{
  const phases = ["review", "waiting", "running", "interrupted", "unread", "seen", "archived"];
  let checked = 0;
  for (const running of [false, true]) {
    for (const pending of [null, "approval", "plan-review", "question"]) {
      for (const unread of [false, true]) {
        for (const phase of phases) {
          const id = `inv-${running}-${pending ?? "none"}-${unread}-${phase}`;
          const live = { ...idle, id, running, pending, unread, selected: false, domState: null };
          setOverride(id, phase, live.updatedAt, undefined, { running, pending, unread });
          const resolved = resolveStatus(live, settings);
          assert.equal(
            resolved.source,
            "manual",
            `mark ${phase} must survive right after auto(running=${running}, pending=${pending}, unread=${unread})`,
          );
          assert.equal(resolved.bucket, phase);
          clearOverride(id);
          checked += 1;
        }
      }
    }
  }
  assert.equal(checked, 2 * 4 * 2 * 7, "the invariant must cover every automatic combination");
}

// A field missing from the live object must not be read as “the state changed”:
// both sides are normalised before comparing (undefined would otherwise differ
// from the stored `false`/`null` and wipe the mark on every paint).
{
  const id = "missing-live-fields";
  const live = { ...idle, id };
  delete live.running;
  delete live.pending;
  delete live.unread;
  setOverride(id, "waiting", live.updatedAt, undefined, { running: false, pending: null, unread: false });
  assert.equal(
    resolveStatus(live, settings).source,
    "manual",
    "undefined live fields must not clear a mark that matches the stored basis",
  );
  clearOverride(id);
}

// The target-coloured “run stopped” pulse must fire only when a REAL run stops. A manual
// 「执行中」 mark is an annotation, not a run: marking it and then clearing the
// correction used to fire the pulse because the resolved phase was “running”.
assert.equal(isRunningForPulse("running", "live"), true, "a real run counts");
assert.equal(isRunningForPulse("running", "turn"), true);
assert.equal(isRunningForPulse("running", "manual"), false, "a manual 执行中 mark is not a run");
assert.equal(isRunningForPulse("running", undefined), true, "auto results without a source still count");
assert.equal(isRunningForPulse("seen", "live"), false);
assert.equal(isRunningForPulse(null, null), false);
// Pulse decision: only an automatic running phase leaving for one of the seven
// explicit states, never for interruptions, manual marks or a blank/plain row, and
// only when the option is on.
const pulseOn = { notifyOnCompletion: true };
const pulseOff = { notifyOnCompletion: false };
assert.equal(shouldSettlePulse(true, false, "seen", pulseOn), true, "run stopped -> pulse");
assert.equal(shouldSettlePulse(true, false, "interrupted", pulseOn), false, "interruptions do not pulse");
assert.equal(shouldSettlePulse(true, false, null, pulseOn), false, "no target state -> no pulse");
assert.equal(shouldSettlePulse(true, false, "running", pulseOn), false, "a manual running mark -> no pulse");
assert.equal(shouldSettlePulse(true, true, "running", pulseOn), false, "still running -> no pulse");
assert.equal(shouldSettlePulse(true, false, "seen", pulseOn, "manual"), false, "manual target mark -> no pulse");
assert.equal(shouldSettlePulse(true, false, "unread", pulseOn, "turn"), true, "automatic target state -> pulse");
assert.equal(shouldSettlePulse(false, false, "seen", pulseOn), false, "never ran -> no pulse");
assert.equal(shouldSettlePulse(true, false, "seen", pulseOff), false, "option off -> no pulse");
assert.equal(shouldSettlePulse(true, false, "seen", {}), false, "missing option -> no pulse");

// A stale raw session.running must not override an explicit status running:false.
const staleRawCtx = {
  get: (name) => {
    if (name === "sessions") return { list: { getSnapshot: () => ({ byId: { "session-stale": { title: "测试会话效果", updatedAt: Date.now(), blank: false, origin: "main", running: true, agentAvailable: true } } }) } };
    if (name === "workspaces") return { list: { getSnapshot: () => ({ items: [{ workspaceId: "w1", title: "工作区", sessionIds: ["session-stale"] }], archivedSessionIds: [] }) } };
    if (name === "uiSession") return { sessionStatus: { getSnapshot: () => new Map([["session-stale", { running: false, pendingInteraction: null, completionUnread: false }]]) } };
    return undefined;
  },
};
assert.equal(collectLive(staleRawCtx).items[0].running, false);

// A live agent whose list summary says running=true wins over a transient
// sessionStatus.running=false (the current-session startup race).
const activeAgentCtx = {
  get: (name) => {
    if (name === "sessions") return { list: { getSnapshot: () => ({ byId: { "session-live": { title: "当前会话", updatedAt: Date.now(), blank: false, origin: "main", running: true, agentAvailable: true } } }) } };
    if (name === "workspaces") return { list: { getSnapshot: () => ({ items: [{ workspaceId: "w1", title: "工作区", sessionIds: ["session-live"] }], archivedSessionIds: [] }) } };
    if (name === "uiSession") return { sessionStatus: { getSnapshot: () => new Map([["session-live", { running: true, pendingInteraction: null, completionUnread: false }]]) } };
    return undefined;
  },
};
assert.equal(collectLive(activeAgentCtx).items[0].running, true);

// No live Agent means no "running", even if a stale status map still says true.
const noAgentCtx = {
  get: (name) => {
    if (name === "sessions") return { list: { getSnapshot: () => ({ byId: { "session-ghost": { title: "无 Agent 会话", updatedAt: Date.now(), blank: false, origin: "main", running: true, agentAvailable: false } } }) } };
    if (name === "workspaces") return { list: { getSnapshot: () => ({ items: [{ workspaceId: "w1", title: "工作区", sessionIds: ["session-ghost"] }], archivedSessionIds: [] }) } };
    if (name === "uiSession") return { sessionStatus: { getSnapshot: () => new Map([["session-ghost", { running: true, pendingInteraction: null, completionUnread: false }]]) } };
    return undefined;
  },
};
assert.equal(collectLive(noAgentCtx).items[0].running, false);

// Old A/C settings migrate into the monitor settings key.
store.clear();
store.set("dsh-session-overview.settings", JSON.stringify({ showSeen: false, sceneHours: 48, restoreScene: true }));
store.set("dsh-plugin-busy-workspace:settings:v2", JSON.stringify({ highlightRunningSessions: false, stickyHours: 12, intensity: 0.3 }));
const migrated = readSettings();
assert.equal(migrated.showSeen, false);
assert.equal(migrated.highlightSessionRows, false);
assert.equal(migrated.stickyHours, 12);
assert.equal(migrated.intensity, 0.3);
assert.equal(migrated.sceneHours, 48);

const texts = (node, out = []) => {
  if (node === null || node === undefined || node === false) return out;
  if (typeof node === "string" || typeof node === "number") { out.push(String(node)); return out; }
  if (Array.isArray(node)) { for (const item of node) texts(item, out); return out; }
  if (typeof node === "object" && node.children !== undefined) texts(node.children, out);
  return out;
};
// Attribute values are not part of the text content; the colour inputs are only
// identifiable by their aria-label.
const ariaLabels = (node, out = []) => {
  if (node === null || node === undefined || node === false) return out;
  if (typeof node === "string" || typeof node === "number") return out;
  if (Array.isArray(node)) {
    for (const item of node) ariaLabels(item, out);
    return out;
  }
  const props = node.props ?? {};
  if (typeof props["aria-label"] === "string") out.push(props["aria-label"]);
  // Composite inputs (HexColorInput) carry the row label as a prop; they are not
  // expanded by the fake React, so collect it here.
  if (typeof node.type === "function" && typeof props.label === "string") out.push(props.label);
  if (node.children !== undefined) ariaLabels(node.children, out);
  return out;
};
const page = texts(SettingsPage({ view: "page" })).join(" ");
for (const needle of ["fans会话状态监测总览", "启用侧栏状态高亮", "高亮会话行", "长时间无输出提示", "保存配置", "恢复默认"]) {
  assert.ok(page.includes(needle), `config missing ${needle}`);
}
// 侧栏总开关必须在配置页可改，否则一旦被存成 false 就再也打不开。
assert.equal(normalizeSettings({}).sidebarEnabled, true);
assert.equal(normalizeSettings({ sidebarEnabled: false }).sidebarEnabled, false);

const panelCtx = {
  get: (name) => {
    if (name === "sessions") {
      return {
        list: {
          getSnapshot: () => ({
            phase: "ready",
            byId: {
              "session-idle": { title: "长任务", updatedAt: Date.now(), blank: false, origin: "main", running: false, agentAvailable: false },
            },
          }),
          subscribe: () => () => {},
        },
      };
    }
    if (name === "workspaces") {
      return {
        list: {
          getSnapshot: () => ({
            items: [{ workspaceId: "w1", title: "工作区 A", sessionIds: ["session-idle"] }],
            archivedSessionIds: [],
          }),
          subscribe: () => () => {},
        },
      };
    }
    if (name === "uiSession") {
      return {
        sessionStatus: {
          getSnapshot: () => new Map([["session-idle", { running: false, pendingInteraction: null, completionUnread: false }]]),
          subscribe: () => () => {},
        },
      };
    }
    return undefined;
  },
};
updateSettings({ showSeen: true });
// 这个夹具会话必须带真实已读证据才属于七态之一：现在空闲且无证据的会话会被判为
// 无状态（不再凭空算成「已完成 · 已查看」），所以这里显式写入一条 seen 记录。
rememberSticky("session-idle", "seen", Date.now());
const panelPage = texts(captured.__test.PanelPage({ ctx: panelCtx })).join(" ");
for (const needle of ["会话总览", "已完成 · 已查看"]) {
  assert.ok(panelPage.includes(needle), `panel missing ${needle}`);
}
// 插件详情页读取 locale 的 meta.detail 指向的文档；文件改名后曾指向已删除的
// README.zh.md，详情页因此报“插件声明的详细介绍文件无效”。
const pkgDir = file.replace(/\/lib\/client\.js$/, "");
const pkgFiles = JSON.parse(readFileSync(`${pkgDir}/package.json`, "utf8")).files;
for (const [localePath, expectEnglish] of [["locale/zh.json", false], ["locale/en.json", true]]) {
  const meta = JSON.parse(readFileSync(`${pkgDir}/${localePath}`, "utf8")).meta;
  assert.ok(typeof meta.detail === "string" && meta.detail.length > 0, `${localePath} meta.detail missing`);
  assert.ok(existsSync(`${pkgDir}/${meta.detail}`), `${localePath} meta.detail points to a missing file: ${meta.detail}`);
  assert.ok(pkgFiles.includes(meta.detail), `${meta.detail} must be listed in package.json files`);
  assert.equal(meta.detail.includes(".en."), expectEnglish, `${localePath} points at the wrong language document: ${meta.detail}`);
}

// 文档不得再承诺已废弃的“最终态按活动时间过期”，也不得残留六态/旧配置名。
for (const docFile of ["README.md", "README.en.md", "docs/state-guide/README.zh.md"]) {
  const text = readFileSync(`${pkgDir}/${docFile}`, "utf8");
  for (const bad of [
    "超过 `stickyHours` 或归档后清除",
    "final states (interrupted/unread/seen) lose highlighting",
    "six buckets",
    "## Six states",
    "六桶",
    "最终颜色保留时长",
    "Final colour retention",
  ]) {
    assert.ok(!text.includes(bad), `${docFile} still claims the removed behaviour: ${bad}`);
  }
}

// ── Host half: route guards and exception safety ────────────────────────────
// The runtime route is the only Host surface; an exception escaping its HTTP
// callbacks becomes an uncaughtException, so these paths must be proven, not
// eyeballed.
{
  // 「彻底删除」后的会话在 DSH 的 store 里可能还在；Host 以磁盘为准给出名单。
  {
    const fs = await import("node:fs");
    const os = await import("node:os");
    const pathMod = await import("node:path");
    const { pathToFileURL } = await import("node:url");
    const host = await import(pathToFileURL(`${pkgDir}/lib/index.js`).href);
    // 用系统临时目录：仓库目录内删除受限，测试产物不应留在源码树里。
    const withSessions = fs.mkdtempSync(pathMod.join(os.tmpdir(), "dsh-monitor-a-"));
    const withoutSessions = fs.mkdtempSync(pathMod.join(os.tmpdir(), "dsh-monitor-b-"));
    fs.mkdirSync(pathMod.join(withSessions, "sessions", "--bucket--", "session-live-1"), { recursive: true });
    const previous = process.env.DSH_HOME;
    try {
      process.env.DSH_HOME = withSessions;
      host.__resetDirCache();
      assert.deepEqual(
        host.__test.missingSessions(["session-live-1", "session-gone-1", "gone-2"]).sort(),
        ["gone-2", "session-gone-1"],
        "only sessions without a directory are reported missing",
      );
      // 裸 UUID 写法与带前缀写法都要能命中同一目录。
      host.__resetDirCache();
      assert.deepEqual(host.__test.missingSessions(["live-1"]), [], "the bare uuid spelling resolves");
      // 刚创建的会话必须立刻被识别：清单一旦缓存，新会话会被误判成“已删除”，
      // 从总览里短暂消失。这里模拟“上一次扫描之后才创建的会话”。
      fs.mkdirSync(pathMod.join(withSessions, "sessions", "--bucket--", "session-new-1"), { recursive: true });
      assert.deepEqual(
        host.__test.missingSessions(["session-new-1"]),
        [],
        "a session created after the previous scan must not be reported missing",
      );
      // sessions 根不存在（或不可读）时必须 fail open：宁可多显示，也不能误藏正常会话。
      process.env.DSH_HOME = withoutSessions;
      host.__resetDirCache();
      assert.deepEqual(host.__test.missingSessions(["session-gone-1"]), [], "a missing root keeps everything");
      // 空目录 + 客户端仍列着会话 = DSH_HOME 可能指错，必须整体放弃判定，
      // 否则会把全部会话判成已删除并清掉它们的标记。
      fs.mkdirSync(pathMod.join(withoutSessions, "sessions"), { recursive: true });
      assert.deepEqual(
        host.__test.missingSessions(["session-gone-1", "session-gone-2"]),
        [],
        "an empty sessions root must not condemn every session",
      );
    } finally {
      if (previous === undefined) delete process.env.DSH_HOME;
      else process.env.DSH_HOME = previous;
      host.__resetDirCache();
      fs.rmSync(withSessions, { recursive: true, force: true });
      fs.rmSync(withoutSessions, { recursive: true, force: true });
    }
  }

  const { EventEmitter } = await import("node:events");
  const { pathToFileURL } = await import("node:url");
  const host = await import(pathToFileURL(`${pkgDir}/lib/index.js`).href);
  const { sendJson, turnStateOf, handle } = host.__test;

  function fakeReq(method) {
    const req = new EventEmitter();
    req.method = method ?? "POST";
    req.headers = {};
    req.destroyed = false;
    req.setEncoding = () => {};
    req.destroy = () => {
      req.destroyed = true;
    };
    return req;
  }
  function fakeRes() {
    const res = {
      status: 0,
      body: "",
      writableEnded: false,
      destroyed: false,
      writeHead(status) {
        res.status = status;
      },
      end(text) {
        res.body = text;
        res.writableEnded = true;
      },
      destroy() {
        res.destroyed = true;
      },
    };
    return res;
  }
  function call(payload, method) {
    const req = fakeReq(method);
    const res = fakeRes();
    handle(ctxWith(), req, res);
    if (payload !== undefined) {
      req.emit("data", typeof payload === "string" ? payload : JSON.stringify(payload));
      req.emit("end");
    }
    return res;
  }
  function ctxWith(over) {
    return {
      logger: { warn() {}, info() {} },
      get(name) {
        const custom = over?.[name];
        if (custom !== undefined) return custom;
        if (name === "sessions") return { get: () => ({ log: [] }) };
        if (name === "agents") return { get: () => undefined };
        return undefined;
      },
    };
  }

  // turnStateOf: the four shapes the client relies on.
  const turn = (events) => turnStateOf({ log: events });
  assert.equal(turn([]).lastTurn, "none");
  assert.equal(turn([{ type: "turn/start", seq: 1, time: 10 }]).lastTurn, "open");
  assert.equal(
    turn([
      { type: "turn/start", seq: 1, time: 10 },
      { type: "turn/end", seq: 2, time: 20, data: { reason: { kind: "completed" } } },
    ]).lastTurn,
    "completed",
  );
  for (const reason of ["interrupted", "aborted", "blocked", "error", "max-tokens"]) {
    assert.equal(
      turn([
        { type: "turn/start", seq: 1, time: 10 },
        { type: "turn/end", seq: 2, time: 20, data: { reason: { kind: reason } } },
      ]).lastTurn,
      "interrupted",
      `${reason} must read as interrupted`,
    );
  }
  assert.equal(
    turn([
      { type: "turn/start", seq: 1, time: 10 },
      { type: "turn/end", seq: 2, time: 20, data: { reason: { kind: "completed" } } },
      { type: "turn/start", seq: 3, time: 30 },
    ]).lastTurn,
    "open",
    "a newer turn/start re-opens the turn",
  );
  const ends = turn([
    { type: "turn/start", seq: 1, time: 10 },
    { type: "turn/end", seq: 2, time: 2000, data: { reason: { kind: "completed", reason: { kind: "user" } } } },
  ]);
  assert.equal(ends.lastTurnEndAt, 2000);
  assert.equal(ends.lastReason, "completed");
  assert.equal(ends.lastAbortCause, "user");
  assert.equal(ends.lastEventAt, 2000);

  // Methods other than POST are refused.
  assert.equal(call(undefined, "GET").status, 405);
  // Malformed bodies are refused without throwing.
  assert.equal(call("{not json").status, 400);
  assert.equal(call("null").status, 400);
  assert.equal(call("[]").status, 400);

  // Token registration rules.
  assert.equal(call({ action: "register", token: "short" }).status, 400);
  assert.equal(call({ action: "register", token: "has space and $ymbols" }).status, 400);
  const goodToken = "abcdefghijklmnopqrstuvwxyz012345";
  assert.equal(call({ action: "register", token: goodToken }).status, 200);
  // Requesting state without the registered token is refused.
  assert.equal(call({ action: "run-state", sessionIds: ["s1"] }).status, 403);
  assert.equal(call({ action: "run-state", token: "wrong-token-value-1234", sessionIds: ["s1"] }).status, 403);
  // Too many ids is refused up front.
  assert.equal(
    call({ action: "run-state", token: goodToken, sessionIds: Array.from({ length: 201 }, (_, i) => `s${i}`) }).status,
    400,
  );
  // A valid request returns boot info plus the per-session evidence.
  const okRes = call({ action: "run-state", token: goodToken, sessionIds: ["s1", "s1", "bad id!", "s2"] }, undefined);
  assert.equal(okRes.status, 200);
  const okBody = JSON.parse(okRes.body);
  assert.equal(okBody.ok, true);
  assert.ok(typeof okBody.bootAt === "number" && okBody.bootAt > 0, "bootAt must be a timestamp");
  assert.deepEqual(Object.keys(okBody.sessions), ["s1", "s2"], "ids are de-duplicated and sanitised");
  // 「已删除会话」名单必须随运行证据一起返回，客户端据此剔除幽灵会话。
  assert.ok(Array.isArray(okBody.missing), "the response carries the missing-session list");

  // sendJson must never throw once the response is already finished.
  const ended = fakeRes();
  ended.writableEnded = true;
  sendJson(ended, 200, { ok: true });
  assert.equal(ended.body, "", "writing after end is a no-op");
  const destroyed = fakeRes();
  destroyed.destroyed = true;
  sendJson(destroyed, 500, { ok: false });
  assert.equal(destroyed.writeHead === undefined || destroyed.status === 0, true);

  // An oversized body is rejected with 413 and never reaches the handler.
  const bigReq = fakeReq();
  const bigRes = fakeRes();
  handle(ctxWith(), bigReq, bigRes);
  bigReq.emit("data", "x".repeat(70 * 1024));
  assert.equal(bigRes.status, 413);
  assert.equal(bigReq.destroyed, true);
  bigReq.emit("end");
  assert.equal(JSON.parse(bigRes.body).ok, false, "the oversized body must not be processed");

  // A failing capability must not stop the others: each is registered through
  // safeApply, so one broken feature cannot take the whole plugin down.
  {
    const { safeApply } = captured.__test;
    const originalWarn = console.warn;
    let second = false;
    console.warn = () => {};
    assert.doesNotThrow(() => {
      safeApply("broken", () => {
        throw new Error("boom");
      });
      safeApply("works", () => {
        second = true;
      });
    }, "safeApply must swallow the failure");
    assert.equal(second, true, "the next capability must still run");
    console.warn = () => {
      throw new Error("warn exploded");
    };
    assert.doesNotThrow(() =>
      safeApply("broken", () => {
        throw new Error("boom");
      }),
    );
    console.warn = originalWarn;
  }

  // Host apply must survive a failing route registration and a missing webServer.
  {
    const warnings = [];
    const failing = {
      logger: { warn: (...args) => warnings.push(args), info() {} },
      get: (n) =>
        n === "webServer"
          ? {
              register() {
                throw new Error("path conflict");
              },
            }
          : undefined,
      effect: (fn) => {
        const disposer = fn();
        return typeof disposer === "function" ? disposer : () => {};
      },
    };
    assert.doesNotThrow(() => host.apply(failing), "a route conflict must not break plugin load");
    assert.equal(warnings.length, 1, "the failure is reported once as a warning");

    const missing = { logger: { warn() {}, info() {} }, get: () => undefined, effect: () => () => {} };
    assert.doesNotThrow(() => host.apply(missing), "no webServer means no route, not a crash");

    let registeredPath = null;
    const working = {
      logger: { warn() {}, info() {} },
      get: (n) =>
        n === "webServer"
          ? {
              register(spec) {
                registeredPath = spec.path;
                return () => {};
              },
            }
          : undefined,
      effect: (fn) => {
        const disposer = fn();
        return typeof disposer === "function" ? disposer : () => {};
      },
    };
    host.apply(working);
    assert.equal(registeredPath, "/session-monitor/runtime", "the route path must stay stable");
  }
}

// The scene tracker must release what it subscribes to. It used to drop the
// unsubscribe handles, so every re-apply leaked three store subscriptions whose
// closures still pointed at a dead ctx (and could write the scene from a disposed
// context).
{
  const { startSceneTracker } = captured.__test;
  let unsubscribed = 0;
  const store = () => ({
    subscribe: () => () => {
      unsubscribed += 1;
    },
  });
  const sceneCtx = {
    get: (name) => {
      if (name === "sessions") return { list: store() };
      if (name === "workspaces") return { list: store() };
      if (name === "uiSession") return { sessionStatus: store() };
      return undefined;
    },
  };
  const stop = startSceneTracker(sceneCtx);
  assert.equal(typeof stop, "function", "startSceneTracker must return a disposer");
  assert.equal(unsubscribed, 0, "nothing is released before teardown");
  stop();
  assert.equal(unsubscribed, 3, "teardown must release all three store subscriptions");
  const stopAgain = startSceneTracker(sceneCtx);
  assert.equal(typeof stopAgain, "function", "a re-apply must re-register");
  stopAgain();
  assert.equal(unsubscribed, 6, "a re-apply subscribes and releases again");
}

// The package description is user-visible in the plugin list; it must describe the
// model that is actually shipped (seven states since 已完结 was added).
{
  const pkgJson = JSON.parse(readFileSync(`${pkgDir}/package.json`, "utf8"));
  const desc = typeof pkgJson.description === "string" ? pkgJson.description : "";
  assert.ok(!/六种状态|six states?|six-state/i.test(desc), `description still claims the old model: ${desc}`);
  assert.ok(desc.includes("七种状态"), `description must state the seven-state model: ${desc}`);
  assert.equal(BUCKETS.length, 7, "the shipped model must have exactly seven buckets");
  assert.equal(pkgJson.version, JSON.parse(readFileSync(`${pkgDir}/package.json`, "utf8")).version);
}

// ── Direct coverage for the pure helpers and store accessors ─────────────────
// These used to be verified only by reading the code.
{
  const T2 = captured.__test;

  // Numeric settings parsing: empty/garbage falls back, values are clamped.
  assert.equal(T2.parseHours("", 24), 24);
  assert.equal(T2.parseHours("abc", 24), 24);
  assert.equal(T2.parseHours("0", 24), 1, "hours clamp to the minimum");
  assert.equal(T2.parseHours("9999", 24), 720, "hours clamp to the maximum");
  assert.equal(T2.parseHours("36", 24), 36);
  assert.equal(T2.parseCount("", 30, 0, 1440), 30);
  assert.equal(T2.parseCount("-5", 30, 0, 1440), 0);
  assert.equal(T2.parseCount("99999", 30, 0, 1440), 1440);
  assert.equal(T2.parseCount("0", 30, 0, 1440), 0, "0 is a meaningful value, not a fallback");
  assert.equal(T2.parseBoolean(true, false), true);
  assert.equal(T2.parseBoolean("true", false), false, "only real booleans are accepted");
  assert.equal(T2.parseBoolean(undefined, true), true);

  // Colour parsing.
  assert.equal(T2.parseHexColor("#ABC", "#000000"), "#aabbcc", "3-digit expands and lowercases");
  assert.equal(T2.parseHexColor("00C8C8", "#000000"), "#00c8c8", "a missing # is tolerated");
  assert.equal(T2.parseHexColor("zzz", "#123456"), "#123456", "non-hex characters fall back");
  assert.equal(T2.parseHexColor("#12345", "#123456"), "#123456", "a 5-digit value is not a valid colour");
  assert.equal(T2.parseHexColor(null, "#123456"), "#123456");
  assert.deepEqual(
    T2.normalizeColors({ seen: "#123", bogus: "#fff" }, { seen: "#00c8c8", review: "#f97316" }),
    { seen: "#112233", review: "#f97316" },
    "only known keys survive and invalid values fall back per key",
  );

  // Pending-kind whitelist.
  for (const kind of ["approval", "plan-review", "question"]) assert.equal(T2.normalizePendingKind(kind), kind);
  for (const bad of ["other", "", null, undefined, 42, {}]) assert.equal(T2.normalizePendingKind(bad), null);

  // Sticky normalisation: only the four final phases are kept.
  assert.deepEqual(T2.emptySticky().sessions, {});
  // 用当前 epoch，避免“旧 epoch 丢弃 seen”的迁移逻辑干扰本用例（该逻辑另有专门断言）。
  const stickyRaw = T2.normalizeSticky({
    seenEpoch: 3,
    sessions: {
      a: { phase: "seen", at: 1, updatedAt: 5 },
      b: { phase: "unread", at: 1, updatedAt: 5 },
      c: { phase: "archived", at: 1, updatedAt: 5 },
      "": { phase: "seen" },
      d: null,
    },
  });
  assert.deepEqual(Object.keys(stickyRaw.sessions).sort(), ["a", "b"], "unknown phases and ids are dropped");
  // A legacy epoch drops seen records once (this is what removes the bogus
  // 「已完成 · 已查看」 entries that older builds fabricated for every idle session).
  const stickyLegacy = T2.normalizeSticky({ sessions: { a: { phase: "seen", at: 1, updatedAt: 5 } } });
  assert.deepEqual(Object.keys(stickyLegacy.sessions), [], "pre-epoch seen records are discarded");
  const stickyEpoch2 = T2.normalizeSticky({
    seenEpoch: 2,
    sessions: { a: { phase: "seen", at: 1, updatedAt: 5 }, b: { phase: "unread", at: 1, updatedAt: 5 } },
  });
  assert.deepEqual(
    Object.keys(stickyEpoch2.sessions).sort(),
    ["b"],
    "epoch 2 seen records are dropped while real unread records survive",
  );

  // Time helpers.
  assert.equal(T2.toMillis(1234), 1234);
  assert.equal(T2.toMillis("2026-01-02T03:04:05Z"), Date.parse("2026-01-02T03:04:05Z"));
  assert.equal(T2.toMillis("nope"), 0);
  assert.equal(T2.toMillis(undefined), 0);
  assert.equal(T2.toMillis(Number.NaN), 0);
  const now2 = Date.now();
  assert.ok(T2.ago(0).length > 0);
  assert.ok(T2.ago(now2).includes("刚刚"));
  assert.ok(T2.ago(now2 - 5 * 60000).includes("5"));
  assert.ok(T2.ago(now2 - 2 * 3600000).includes("2"));
  assert.ok(T2.ago(now2 - 3 * 86400000).includes("3"));
  assert.ok(T2.ago(now2 + 60000).includes("刚刚"), "a future timestamp must not produce a negative age");
  assert.ok(T2.stamp(0).length > 0);
  assert.ok(/^\d{2}-\d{2} \d{2}:\d{2}$/.test(T2.stamp(now2)), "stamp format is MM-DD HH:mm");

  // Path basename.
  assert.equal(T2.baseName("C:\\work\\alpha"), "alpha");
  assert.equal(T2.baseName("/home/u/beta/"), "beta");
  assert.equal(T2.baseName(""), "");
  assert.equal(T2.baseName(undefined), "");

  // DOM key parsing with shape-compatible fakes.
  const rowKey = (key) => ({ getAttribute: () => key });
  assert.equal(T2.sessionIdOf(rowKey("session:abc-1")), "abc-1");
  assert.equal(T2.sessionIdOf(rowKey("workspace:w1")), null);
  assert.equal(T2.sessionIdOf(rowKey(null)), null);
  assert.equal(T2.sessionIdOf({ getAttribute: () => undefined }), null);
  assert.equal(
    T2.workspaceIdOf({ querySelector: () => rowKey("workspace:w1") }),
    "w1",
    "the workspace id comes from the header row",
  );
  assert.equal(T2.workspaceIdOf({ querySelector: () => null }), null);
  assert.equal(T2.workspaceIdOf({ querySelector: () => rowKey("workspace:") }), null, "empty id is ungrouped");
  assert.equal(T2.isSelectedRow({ getAttribute: () => "true", className: "" }), true);
  assert.equal(T2.isSelectedRow({ getAttribute: () => "false", className: "x _selected y" }), true);
  assert.equal(T2.isSelectedRow({ getAttribute: () => "false", className: "plain" }), false);
  assert.equal(
    T2.statusStateOf({ querySelector: () => ({ getAttribute: () => "ongoing" }) }),
    "ongoing",
  );
  assert.equal(T2.statusStateOf({ querySelector: () => null }), null);
  assert.equal(T2.statusStateOf({ querySelector: () => ({ getAttribute: () => "bogus" }) }), null);

  // Quiet-run hint.
  const quietSettings = T2.normalizeSettings({ quietRunMinutes: 30 });
  assert.equal(T2.quietNote({ updatedAt: now2 }, quietSettings), "运行中");
  assert.ok(T2.quietNote({ updatedAt: now2 - 40 * 60000 }, quietSettings).includes("40"));
  assert.equal(T2.quietNote({ updatedAt: now2 - 40 * 60000 }, T2.normalizeSettings({ quietRunMinutes: 0 })), "运行中");
  assert.equal(T2.quietNote({ updatedAt: 0 }, quietSettings), "运行中");

  // Store accessors.
  T2.setOverride("acc-1", "waiting", 111, 222, { running: true, pending: "question", unread: true });
  const stored = T2.overrideFor("acc-1");
  assert.deepEqual(
    { phase: stored.phase, at: stored.at, basisUpdatedAt: stored.basisUpdatedAt, running: stored.basisRunning, pending: stored.basisPending, unread: stored.basisUnread },
    { phase: "waiting", at: 222, basisUpdatedAt: 111, running: true, pending: "question", unread: true },
  );
  assert.equal(T2.overrideFor("absent"), undefined);
  T2.clearOverride("acc-1");
  assert.equal(T2.overrideFor("acc-1"), undefined);

  T2.rememberSticky("acc-2", "unread", 500);
  assert.equal(T2.stickyFor("acc-2").phase, "unread");
  T2.forgetSticky("acc-2");
  assert.equal(T2.stickyFor("acc-2"), undefined);

  // Subscriptions deliver and release.
  let statusHits = 0;
  const offStatus = T2.subscribeStatus(() => {
    statusHits += 1;
  });
  T2.notifyStatus();
  assert.equal(statusHits, 1);
  offStatus();
  T2.notifyStatus();
  assert.equal(statusHits, 1, "an unsubscribed listener must not fire");

  let settingHits = 0;
  const offSettings = T2.subscribeSettings(() => {
    settingHits += 1;
  });
  T2.updateSettings({ intensity: 0.5 });
  assert.equal(settingHits, 1);
  offSettings();
  T2.updateSettings({ intensity: 0.6 });
  assert.equal(settingHits, 1, "settings listeners are released too");

  assert.equal(T2.currentSettings().intensity, 0.6);
  assert.equal(typeof T2.currentSettings().sidebarEnabled, "boolean");

  // Service accessor must never throw.
  assert.equal(T2.service({ get: () => 42 }, "x"), 42);
  assert.equal(T2.service({ get: () => { throw new Error("gone"); } }, "x"), undefined);
  assert.equal(T2.service({}, "x"), undefined);
}

// ── Entry-point integration: apply() must survive missing capabilities ──────
// Everything below exercises the real `apply`, not the helpers, so registration
// and teardown are proven end to end (this is what DSH actually calls).
{
  const apply = captured.apply;
  assert.equal(typeof apply, "function", "the plugin must export apply()");
  // These cases deliberately break capabilities, which logs warnings; keep the
  // expected noise out of the test output.
  const originalWarn = console.warn;
  console.warn = () => {};

  const makeStore = (snapshot) => ({ getSnapshot: () => snapshot, subscribe: () => () => {} });
  const fullServices = {
    sessions: { list: makeStore({ byId: {} }) },
    workspaces: { list: makeStore({ items: [], archivedSessionIds: [] }) },
    uiSession: { sessionStatus: makeStore(new Map()) },
  };
  function makeCtx(extra) {
    const disposers = [];
    const ctx = {
      get: (name) => (extra && Object.prototype.hasOwnProperty.call(extra, name) ? extra[name] : fullServices[name]),
      effect: (fn) => {
        const disposer = fn();
        disposers.push(typeof disposer === "function" ? disposer : () => {});
        return () => {};
      },
    };
    return { ctx, disposeAll: () => disposers.forEach((d) => d()) };
  }

  // 1. All services present: registers and tears down cleanly.
  {
    const { ctx, disposeAll } = makeCtx();
    assert.doesNotThrow(() => apply(ctx), "apply with full services must not throw");
    assert.doesNotThrow(() => disposeAll(), "teardown must not throw");
  }
  // 2. No services at all: the plugin must stay inert, not crash.
  {
    const { ctx, disposeAll } = makeCtx({
      sessions: undefined,
      workspaces: undefined,
      uiSession: undefined,
      slots: undefined,
      contextMenus: undefined,
    });
    assert.doesNotThrow(() => apply(ctx), "apply without any service must not throw");
    assert.doesNotThrow(() => disposeAll());
  }
  // 3. Slots present but every registration throws: other capabilities survive.
  {
    const { ctx, disposeAll } = makeCtx({
      slots: {
        inject() {
          throw new Error("slot unavailable");
        },
        register() {
          throw new Error("slot unavailable");
        },
      },
    });
    assert.doesNotThrow(() => apply(ctx), "a broken slot layer must not break the plugin");
    assert.doesNotThrow(() => disposeAll());
  }
  // 4. Context menu registration throws.
  {
    const { ctx, disposeAll } = makeCtx({
      contextMenus: {
        register() {
          throw new Error("menu unavailable");
        },
      },
    });
    assert.doesNotThrow(() => apply(ctx), "a broken context menu must not break the plugin");
    assert.doesNotThrow(() => disposeAll());
  }
  // 5. get() itself throws for every capability.
  {
    const disposers = [];
    const hostile = {
      get() {
        throw new Error("ctx exploded");
      },
      effect: (fn) => {
        const d = fn();
        disposers.push(typeof d === "function" ? d : () => {});
      },
    };
    assert.doesNotThrow(() => apply(hostile), "a hostile ctx.get must not break apply");
    assert.doesNotThrow(() => disposers.forEach((d) => d()));
  }

  // 7. Teardown must be exception-safe: a DOM that lost `style` must not stop the
  //    rest of the cleanup (the old code aborted mid-way and left `order` behind).
  {
    const original = sandbox.document.documentElement;
    sandbox.document.documentElement = { setAttribute() {}, removeAttribute() {} };
    try {
      const { ctx, disposeAll } = makeCtx();
      assert.doesNotThrow(() => apply(ctx), "apply must tolerate a documentElement without style");
      assert.doesNotThrow(() => disposeAll(), "teardown must keep going when one step fails");
    } finally {
      sandbox.document.documentElement = original;
    }
  }

  // 6. A single-session model still resolves through the real entry points.
  {
    const live = [
      { id: "s1", workspaceId: "w1", updatedAt: Date.now(), running: false, pending: null, unread: true, subagent: 0 },
    ];
    const phases = new Map([["s1", { bucket: "unread" }]]);
    const agg = captured.__test.aggregateWorkspaces(live, phases, captured.__test.normalizeSettings({}));
    assert.equal(agg.get("w1").best.phase, "unread");
    assert.equal(agg.get("w1").count, 1);
  }
  console.warn = originalWarn;
}

// ── Sidebar paint against a controllable DOM ────────────────────────────────
// paint() was never executed outside the real client. This builds a minimal but
// shape-accurate DOM so the ordering, the collapsed-header badge and the row
// markers are asserted instead of assumed.
{
  function matchSimple(el, selector) {
    const parts = selector.match(/\[[^\]]+\]/g);
    if (!parts) return false;
    return parts.every((raw) => {
      const body = raw.slice(1, -1);
      const eq = /^([\w-]+)="([^"]*)"$/.exec(body);
      if (eq) return el.getAttribute(eq[1]) === eq[2];
      const prefix = /^([\w-]+)\^="([^"]*)"$/.exec(body);
      if (prefix) {
        const value = el.getAttribute(prefix[1]);
        return typeof value === "string" && value.startsWith(prefix[2]);
      }
      const containsStar = /^([\w-]+)\*="([^"]*)"$/.exec(body);
      if (containsStar) {
        const value = el.getAttribute(containsStar[1]);
        return typeof value === "string" && value.includes(containsStar[2]);
      }
      const presence = /^([\w-]+)$/.exec(body);
      if (presence) return el.hasAttribute(presence[1]);
      // class*= is written as [class*="_x"] which the first regex already caught
      return false;
    });
  }

  const nodes = [];
  class El {
    constructor(tag, cls) {
      this.tagName = tag;
      this.className = cls || "";
      this.attrs = new Map();
      this.children = [];
      this.parentElement = null;
      const props = {};
      this.style = {
        setProperty: (k, v) => {
          props[k] = String(v);
        },
        removeProperty: (k) => {
          delete props[k];
        },
        getPropertyValue: (k) => props[k] ?? "",
        get order() {
          return props.order ?? "";
        },
        set order(v) {
          props.order = String(v);
        },
      };
      nodes.push(this);
    }
    append(child) {
      child.parentElement = this;
      this.children.push(child);
      return child;
    }
    remove() {
      if (this.parentElement) {
        const i = this.parentElement.children.indexOf(this);
        if (i >= 0) this.parentElement.children.splice(i, 1);
      }
    }
    setAttribute(k, v) {
      this.attrs.set(k, String(v));
    }
    getAttribute(k) {
      return this.attrs.has(k) ? this.attrs.get(k) : null;
    }
    hasAttribute(k) {
      return this.attrs.has(k);
    }
    removeAttribute(k) {
      this.attrs.delete(k);
    }
    matches(selector) {
      if (selector === '[class*="_groupSection"]') return this.className.includes("_groupSection");
      if (selector === '[class*="_projectRow"]') return this.className.includes("_projectRow");
      if (selector === '[class*="_sessionRow"]') return this.className.includes("_sessionRow");
      return matchSimple(this, selector);
    }
    closest(selector) {
      let node = this;
      while (node) {
        if (node.matches && node.matches(selector)) return node;
        node = node.parentElement;
      }
      return null;
    }
    querySelectorAll(selector) {
      const out = [];
      const walk = (node) => {
        for (const child of node.children) {
          if (child.matches(selector)) out.push(child);
          walk(child);
        }
      };
      walk(this);
      return out;
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] ?? null;
    }
    addEventListener() {}
    removeEventListener() {}
    focus() {}
  }

  const body = new El("body");
  const list = body.append(new El("div", "GAkraW_list"));
  const g1 = list.append(new El("div", "GAkraW_groupSection"));
  const h1 = g1.append(new El("div", "wnFoaW_projectRow"));
  h1.setAttribute("data-row-key", "workspace:w1");
  h1.setAttribute("aria-expanded", "false");
  const g2 = list.append(new El("div", "GAkraW_groupSection"));
  const h2 = g2.append(new El("div", "wnFoaW_projectRow"));
  h2.setAttribute("data-row-key", "workspace:w2");
  h2.setAttribute("aria-expanded", "true");
  const r4 = g2.append(new El("div", "wnFoaW_sessionRow"));
  r4.setAttribute("data-row-key", "session:s4");
  const r5 = g2.append(new El("div", "wnFoaW_sessionRow"));
  r5.setAttribute("data-row-key", "session:s5");

  const docStyle = new Map();
  const fakeDocument = {
    body,
    documentElement: {
      setAttribute() {},
      removeAttribute() {},
      style: {
        setProperty: (k, v) => docStyle.set(k, String(v)),
        removeProperty: (k) => docStyle.delete(k),
        getPropertyValue: (k) => docStyle.get(k) ?? "",
      },
    },
    querySelectorAll: (selector) => body.querySelectorAll(selector),
    querySelector: (selector) => body.querySelector(selector),
    getElementById: () => null,
    createElement: () => new El("style"),
    head: { appendChild() {} },
    addEventListener() {},
    removeEventListener() {},
    visibilityState: "visible",
  };

  const originalDocument = sandbox.document;
  const originalObserver = sandbox.MutationObserver;
  let observerCallback = null;
  sandbox.document = fakeDocument;
  sandbox.MutationObserver = class {
    constructor(callback) {
      observerCallback = callback;
    }
    observe() {}
    disconnect() {}
  };
  try {
    const now3 = Date.now();
    const sessions = {
      byId: {
        s1: { title: "a", updatedAt: now3 - 30000, blank: false, origin: "main", agentAvailable: true },
        s2: { title: "b", updatedAt: now3 - 20000, blank: false, origin: "main", agentAvailable: true },
        s3: { title: "c", updatedAt: now3 - 10000, blank: false, origin: "main", agentAvailable: true },
        s4: { title: "d", updatedAt: now3, blank: false, origin: "main", agentAvailable: true },
        s5: { title: "e", updatedAt: now3 - 60000, blank: false, origin: "main", agentAvailable: true },
      },
    };
    const statuses = new Map([
      ["s1", { running: false, pendingInteraction: null, completionUnread: true }],
      ["s2", { running: false, pendingInteraction: null, completionUnread: true }],
      ["s3", { running: false, pendingInteraction: null, completionUnread: true }],
      ["s4", { running: true, pendingInteraction: null, completionUnread: false }],
      ["s5", { running: false, pendingInteraction: null, completionUnread: false }],
    ]);
    const workspaces = {
      items: [
        { workspaceId: "w1", title: "W1", path: "C:/w1", createdAt: new Date(now3).toISOString(), sessionIds: ["s1", "s2", "s3"] },
        { workspaceId: "w2", title: "W2", path: "C:/w2", createdAt: new Date(now3).toISOString(), sessionIds: ["s4", "s5"] },
      ],
      archivedSessionIds: [],
    };
    const disposers = [];
    const ctx = {
      get: (name) => {
        if (name === "sessions") return { list: { getSnapshot: () => sessions, subscribe: () => () => {} } };
        if (name === "workspaces") return { list: { getSnapshot: () => workspaces, subscribe: () => () => {} } };
        if (name === "uiSession") return { sessionStatus: { getSnapshot: () => statuses, subscribe: () => () => {} } };
        return undefined;
      },
      effect: (fn) => {
        const d = fn();
        disposers.push(typeof d === "function" ? d : () => {});
      },
    };

    captured.apply(ctx);
    assert.equal(typeof observerCallback, "function", "the sidebar must observe mutations");

    // The collapsed group carries the badge; the expanded one does not.
    assert.equal(h1.getAttribute("data-busy-header"), "true", "collapsed group with active sessions must be highlighted");
    assert.equal(h1.getAttribute("data-busy-state"), "unread");
    assert.equal(h1.getAttribute("data-busy-count"), "3", "the badge counts every session in the winning state");
    assert.equal(h1.getAttribute("data-busy-label"), "已完成 · 未查看");
    assert.equal(h2.getAttribute("data-busy-header"), "false", "an expanded header stays as DSH renders it");

    // Ordering follows the newest activity (w2 has the newest session).
    assert.equal(g2.style.order, "1");
    assert.equal(g1.style.order, "2");
    assert.equal(list.getAttribute("data-busy-list"), "true");

    // Row markers are painted for the rendered rows only. An idle finished Session
    // resolves to the seen bucket (「空闲」), which is the documented behaviour.
    // An idle Session with no read evidence belongs to none of the seven states,
    // so it must stay unmarked instead of being reported as 已完成 · 已查看.
    assert.equal(r4.getAttribute("data-busy-session"), "running");
    assert.equal(r5.getAttribute("data-busy-session"), null, "an idle session without evidence is not a state");

    // The selection variables reach the document so the stylesheet can use them.
    assert.equal(docStyle.get("--bw-select"), "#a425f8", "the selection colour is published to the DOM");
    assert.equal(docStyle.get("--bw-select-width"), "3px", "the selection border width is published in px");
    captured.__test.updateSettings({ selectColor: "#ff0000", selectWidth: 5 });
    assert.equal(docStyle.get("--bw-select"), "#ff0000", "a saved colour applies immediately");
    assert.equal(docStyle.get("--bw-select-width"), "5px", "a saved width applies immediately");
    // Restore the shared settings so later blocks start from the defaults.
    captured.__test.updateSettings({ selectColor: "#a425f8", selectWidth: 3 });

    // Disposing restores the host DOM.
    disposers.forEach((d) => d());
    assert.equal(h1.getAttribute("data-busy-header"), null);
    assert.equal(g1.style.order, "");
    assert.equal(list.getAttribute("data-busy-list"), null);
    assert.equal(r4.getAttribute("data-busy-session"), null);
    assert.equal(docStyle.has("--bw-select"), false, "teardown removes the selection colour variable");
    assert.equal(docStyle.has("--bw-select-width"), false, "teardown removes the selection width variable");
  } finally {
    sandbox.document = originalDocument;
    sandbox.MutationObserver = originalObserver;
  }
}

// ── Runtime evidence chain (fetch / token / 403 re-register) ────────────────
// The Host route is optional evidence; its failure paths must never escape as an
// unhandled rejection (that was a real defect fixed in 1.3.26).
{
  const { refreshRuntime, ensureRuntimeToken, newRuntimeToken, normalizeSettings: norm } = captured.__test;
  // Token shape must satisfy the Host-side validator.
  const token = newRuntimeToken();
  assert.ok(/^[A-Za-z0-9_-]{16,128}$/.test(token), `token must satisfy the Host validator: ${token}`);

  const originalFetch = sandbox.fetch;
  try {
    // 1. A registration failure must not reject out of refreshRuntime.
    sandbox.fetch = async () => {
      throw new Error("network down");
    };
    const emptyCtx = { get: () => undefined };
    await assert.doesNotReject(async () => {
      await refreshRuntime(emptyCtx);
    }, "refreshRuntime must swallow fetch failures");

    // 2. Registration throwing must also be contained.
    sandbox.fetch = async () => ({ ok: false, status: 500, json: async () => ({}) });
    await assert.doesNotReject(async () => {
      await ensureRuntimeToken(true).catch(() => {});
    });
    assert.equal(typeof norm({}).intensity, "number");

    // 3. A successful round trip: register once, then query with the token, and a
    //    403 triggers exactly one re-registration plus one retry.
    const calls = [];
    let runStateCount = 0;
    sandbox.fetch = async (url, init) => {
      const body = JSON.parse(init.body);
      calls.push(body.action);
      if (body.action === "register") {
        return { ok: true, status: 200, json: async () => ({ ok: true }) };
      }
      runStateCount += 1;
      if (runStateCount === 1) {
        return { ok: false, status: 403, json: async () => ({ ok: false }) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, bootAt: 1234, sessions: { s1: { running: true, lastTurn: "open" } } }),
      };
    };
    const sessionsCtx = {
      get: (name) =>
        name === "sessions"
          ? { list: { getSnapshot: () => ({ byId: { s1: { title: "t", updatedAt: 1, blank: false, origin: "main" } } }) } }
          : undefined,
    };
    await refreshRuntime(sessionsCtx);
    assert.equal(runStateCount, 2, "a 403 must be retried exactly once after re-registering");
    assert.deepEqual(calls, ["register", "run-state", "register", "run-state"], `unexpected call sequence: ${calls.join(",")}`);

    // 4. A payload without ok:true is ignored without throwing.
    sandbox.fetch = async (url, init) => {
      const body = JSON.parse(init.body);
      if (body.action === "register") return { ok: true, status: 200, json: async () => ({ ok: true }) };
      return { ok: true, status: 200, json: async () => ({ ok: false }) };
    };
    await assert.doesNotReject(async () => {
      await refreshRuntime(sessionsCtx);
    });
  } finally {
    if (originalFetch === undefined) delete sandbox.fetch;
    else sandbox.fetch = originalFetch;
  }
}

// Selection styling is configurable: one colour for the frame, the tint and the
// row text, plus a border width. Defaults are violet at 3px.
{
  const T3 = captured.__test;
  const d = T3.normalizeSettings({});
  assert.equal(d.selectColor, "#a425f8", "the selection colour defaults to violet");
  assert.equal(d.selectWidth, 3, "the selection border defaults to 3px");
  assert.equal(T3.normalizeSettings({ selectColor: "zzz" }).selectColor, "#a425f8", "an invalid colour falls back");
  assert.equal(T3.normalizeSettings({ selectColor: "ABC" }).selectColor, "#aabbcc", "3-digit input expands");
  assert.equal(T3.normalizeSettings({ selectWidth: "0" }).selectWidth, 1, "width clamps to the minimum");
  assert.equal(T3.normalizeSettings({ selectWidth: "99" }).selectWidth, 6, "width clamps to the maximum");
  assert.equal(T3.normalizeSettings({ selectWidth: "abc" }).selectWidth, 3, "garbage keeps the default");
  assert.equal(T3.normalizeSettings({ selectWidth: "5" }).selectWidth, 5);
  // Values that can realistically come back from storage.
  assert.equal(T3.normalizeSettings({ selectWidth: "3px" }).selectWidth, 3, "an unparsable width keeps the default");
  assert.equal(T3.normalizeSettings({ selectWidth: 3.7 }).selectWidth, 4, "fractional widths round");
  assert.equal(T3.normalizeSettings({ selectWidth: -4 }).selectWidth, 1, "negative widths clamp up");
  assert.equal(T3.normalizeSettings({ selectWidth: null }).selectWidth, 3, "null keeps the default");
  assert.equal(T3.normalizeSettings({ selectColor: null }).selectColor, "#a425f8", "null colour keeps the default");
  assert.equal(T3.normalizeSettings({ selectColor: 123 }).selectColor, "#a425f8", "a number is not a colour");
  assert.equal(T3.normalizeSettings({ selectColor: "#FFF" }).selectColor, "#ffffff", "3-digit shorthand expands");
  assert.equal(T3.normalizeSettings({ selectColor: "#a425f8" }).selectColor, "#a425f8");
  assert.ok(
    JSON.stringify(Object.keys(T3.normalizeSettings({}))) ===
      JSON.stringify(Object.keys(T3.normalizeSettings({ selectColor: "#123456", selectWidth: 4 }))),
    "the two new keys must not disturb the settings key order (dirty detection relies on it)",
  );

  // The default selection colour must be clearly separable from all seven default
  // state colours — otherwise a selected row that carries a state highlight cannot
  // be told apart. Measured with CIEDE2000; #7c5cff failed here against 执行中 blue
  // (ΔE 16.5), which is why the default is now a magenta-leaning purple.
  {
    const toRgb = (hex) => {
      const n = parseInt(hex.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    };
    const lin = (c) => {
      const v = c / 255;
      return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    const toLab = (hex) => {
      const [r, g, b] = toRgb(hex);
      const R = lin(r), G = lin(g), B = lin(b);
      const x = (R * 0.4124564 + G * 0.3575761 + B * 0.1804375) / 0.95047;
      const y = R * 0.2126729 + G * 0.7151522 + B * 0.072175;
      const z = (R * 0.0193339 + G * 0.119192 + B * 0.9503041) / 1.08883;
      const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
      return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
    };
    const de2000 = (h1, h2) => {
      const [L1, a1, b1] = toLab(h1), [L2, a2, b2] = toLab(h2);
      const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cb = (C1 + C2) / 2;
      const G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
      const ap1 = (1 + G) * a1, ap2 = (1 + G) * a2;
      const Cp1 = Math.hypot(ap1, b1), Cp2 = Math.hypot(ap2, b2);
      const hp = (b, ap) => (b === 0 && ap === 0 ? 0 : ((Math.atan2(b, ap) * 180) / Math.PI + 360) % 360);
      const hp1 = hp(b1, ap1), hp2 = hp(b2, ap2);
      let dh = 0;
      if (Cp1 * Cp2 !== 0) {
        dh = hp2 - hp1;
        if (dh > 180) dh -= 360;
        else if (dh < -180) dh += 360;
      }
      const dH = 2 * Math.sqrt(Cp1 * Cp2) * Math.sin((dh * Math.PI) / 360);
      const Lb = (L1 + L2) / 2, Cpb = (Cp1 + Cp2) / 2;
      let hb = hp1 + hp2;
      if (Cp1 * Cp2 !== 0) {
        if (Math.abs(hp1 - hp2) > 180) hb = hb < 360 ? (hb + 360) / 2 : (hb - 360) / 2;
        else hb /= 2;
      }
      const T = 1 - 0.17 * Math.cos(((hb - 30) * Math.PI) / 180) +
        0.24 * Math.cos((2 * hb * Math.PI) / 180) +
        0.32 * Math.cos(((3 * hb + 6) * Math.PI) / 180) -
        0.2 * Math.cos(((4 * hb - 63) * Math.PI) / 180);
      const Rt = -2 * Math.sqrt(Cpb ** 7 / (Cpb ** 7 + 25 ** 7)) *
        Math.sin((60 * Math.exp(-(((hb - 275) / 25) ** 2)) * Math.PI) / 180);
      const Sl = 1 + (0.015 * (Lb - 50) ** 2) / Math.sqrt(20 + (Lb - 50) ** 2);
      const Sc = 1 + 0.045 * Cpb, Sh = 1 + 0.015 * Cpb * T;
      return Math.sqrt((-(L2 - L1) / Sl) ** 2 + ((Cp2 - Cp1) / Sc) ** 2 + (dH / Sh) ** 2 + Rt * ((Cp2 - Cp1) / Sc) * (dH / Sh));
    };

    const selection = T3.normalizeSettings({}).selectColor;
    let min = { de: Infinity, phase: "" };
    for (const [phase, hex] of Object.entries(T3.normalizeSettings({}).stateColors)) {
      const de = de2000(selection, hex);
      assert.ok(de > 5, `selection colour must not equal the ${phase} colour`);
      if (de < min.de) min = { de, phase };
    }
    assert.ok(
      min.de >= 25,
      `selection colour ${selection} is too close to ${min.phase} (ΔE2000 ${min.de.toFixed(1)} < 25)`,
    );
  }

  // 「还原默认配色」sits inside the colour block, which now also holds the
  // selection colour: it must restore both, or the button silently leaves the
  // selection colour untouched. Border width is not a colour and stays.
  {
    const reset = T3.defaultColorPatch();
    assert.deepEqual(reset.stateColors, T3.normalizeSettings({}).stateColors, "all seven colours are restored");
    assert.equal(reset.selectColor, T3.normalizeSettings({}).selectColor, "the selection colour is restored too");
    assert.equal("selectWidth" in reset, false, "the border width is not part of a colour reset");
    // The restored map must be a copy, not the shared defaults object.
    assert.notEqual(reset.stateColors, T3.normalizeSettings({}).stateColors);
  }

  // The padding arithmetic must never go negative: a theme with a smaller row
  // padding than the border width would otherwise produce an invalid declaration
  // that the browser drops, shifting the content.
  // (the stylesheet text is read just below)
  // The stylesheet must drive the frame from the configurable variables and must
  // colour the title, not just the border.
  const css = readFileSync(file, "utf8");
  // The state bar must keep the host's geometry. The host row is 32px tall and its
  // bar uses inset-block: 5px (22px tall). Our coloured border shrinks the padding
  // box that absolutely positioned children resolve against, so deriving the bar
  // from the inset alone made it shrink with the border width (18px at 3px, 6px at
  // 6px). An explicitly sized, centred bar keeps 22px and a 5px gap at any width.
  {
    const hostRow = 32;
    const hostInset = 5;
    const target = hostRow - 2 * hostInset; // 22px, the host's own bar height
    for (let width = 1; width <= 6; width += 1) {
      const paddingBox = hostRow - 2 * width;
      const bar = Math.min(paddingBox + 2 * width - 10, paddingBox); // the shipped calc() + min()
      assert.ok(bar <= paddingBox, `bar must never overflow the padding box at width ${width}`);
      if (width <= 5) {
        assert.equal(bar, target, `bar must stay ${target}px at width ${width}`);
        const offset = width + (paddingBox - bar) / 2;
        assert.equal(offset, hostInset, `bar must sit ${hostInset}px from the edge at width ${width}`);
      } else {
        // At the widest frame the row simply cannot fit a 22px bar; it is clamped
        // instead of painting over the coloured frame.
        assert.equal(bar, paddingBox);
        assert.ok(width + (paddingBox - bar) / 2 >= hostInset, "the clamped bar stays inside the frame");
      }
    }
    assert.ok(
      /\[class\*="_sessionRow"\]\[class\*="_selected"\]::before \{[^}]*height: min\(calc\(100% \+ 2 \* var\(--bw-select-width, 3px\) - 10px\), 100%\)/.test(
        css,
      ),
      "the selected row bar must be sized so the border width cancels out",
    );
    assert.ok(
      /\[class\*="_sessionRow"\]\[class\*="_selected"\]::before \{[^}]*inset-block: auto/.test(css),
      "the inset-derived bar height must be reset",
    );
  }

  // The selected row's state word must be fully opaque: the base rule dims it by
  // --bw-fade (0.82 for 已完结), which would leave it fainter than the title.
  assert.ok(
    /\[class\*="_sessionRow"\]\[class\*="_selected"\]\[data-busy-session\]\[data-busy-label\]::after \{[^}]*opacity: 1/.test(
      css,
    ),
    "the selected row's state word must not inherit the state fade",
  );

  // The stylesheet lives in a JS template literal, so a stray backtick inside it
  // ends the string and breaks the whole plugin. That happened once while editing
  // a CSS comment; this guard keeps it from recurring.
  {
    const lines = css.split("\n");
    const open = lines.findIndex((line) => line.includes("const SIDEBAR_CSS = `"));
    const close = lines.findIndex((line, i) => i > open && line.trim() === "`;");
    assert.ok(open >= 0 && close > open, "the stylesheet literal must be findable");
    const offenders = lines
      .slice(open + 1, close)
      .map((line, i) => [open + i + 2, line])
      .filter(([, line]) => line.includes("`"));
    assert.equal(
      offenders.length,
      0,
      `a backtick inside the CSS literal breaks the bundle: line(s) ${offenders.map(([n]) => n).join(", ")}`,
    );
  }

  // The selected row must keep the host's content position at every width: the
  // host uses padding 0 8px plus a 3px transparent inline border (12px / 11px
  // total), so our border width has to be compensated on both sides.
  assert.ok(
    css.includes("var(--dsh-sidebar-row-padding, 12px) + var(--dsh-workspace-indent, 0px)") &&
      css.includes("var(--dsh-sidebar-paint-inset, 3px) + 8px - var(--bw-select-width, 3px)"),
    "both inline paddings must compensate for the configurable border width",
  );

  assert.ok(
    /padding-inline-start:\s*max\(\s*0px,/.test(css) && /padding-inline-end:\s*max\(\s*0px,/.test(css),
    "the selected row padding must be floored at 0px",
  );
  assert.ok(css.includes("border: var(--bw-select-width, 3px) solid var(--bw-select)"), "the frame uses both variables");
  assert.ok(css.includes("--bw-select: #a425f8;"), "the default selection colour stays in :root");
  // 两个「已完成」状态的默认色互换了：CSS 兜底值必须与 SETTINGS_DEFAULTS 一致，
  // 否则在设置尚未注入的第一帧会闪回旧配色。
  assert.ok(css.includes("--bw-unread: #00c8c8;"), "the :root fallback for 未查看 is the cyan tone");
  assert.ok(css.includes("--bw-seen: #22c55e;"), "the :root fallback for 已查看 is the green tone");
  assert.ok(!css.includes("--bw-settle"), "the old fixed pulse colour must be gone");
  const settleAt = css.indexOf("@keyframes bw-settle");
  const settleBlock = settleAt >= 0 ? css.slice(settleAt, css.indexOf("}", css.indexOf("100%", settleAt)) + 1) : "";
  assert.ok(
    settleAt >= 0 && settleBlock.includes("var(--bw-tone)"),
    "the run-settled pulse must follow the target state tone",
  );
  assert.ok(
    !settleBlock.includes("background: transparent") && !settleBlock.includes("color: inherit"),
    "the pulse must not fade the row background or title to transparent/inherit",
  );
  assert.ok(
    !css.includes("bw-settle-title"),
    "the pulse must not animate the title colour",
  );
  assert.ok(
    /\[class\*="_sessionRow"\]\[data-busy-session\] \[class\*="_title"\] \{[^}]*transition:\s*color 180ms/.test(css),
    "the state title colour must transition along with the row",
  );
  assert.ok(!css.includes("--bw-selection"), "the old hard-coded selection variable is gone");
  assert.ok(
    /\[class\*="_sessionRow"\]\[class\*="_selected"\] \[class\*="_title"\] \{[^}]*color: var\(--bw-select\)/.test(css),
    "the selected row title must take the selection colour",
  );
  // Both title rules have the same specificity, so the selection one must come
  // later in the stylesheet or the state colour would win on a highlighted row.
  const statusTitleAt = css.indexOf('[class*="_sessionRow"][data-busy-session] [class*="_title"]');
  const selectedTitleAt = css.indexOf('[class*="_sessionRow"][class*="_selected"] [class*="_title"]');
  assert.ok(statusTitleAt > 0, "the state title rule must exist");
  assert.ok(
    selectedTitleAt > statusTitleAt,
    "the selection title rule must be declared after the state title rule",
  );
  assert.ok(
    /\[class\*="_sessionRow"\]\[class\*="_selected"\]\[data-busy-session\]\[data-busy-label\]::after \{[^}]*--bw-select/.test(css),
    "the trailing state word must take the selection colour too",
  );
  // The selected row already carries the 12% selection tint; giving the state word
  // its own selection-coloured pill stacked a second layer and produced a visibly
  // darker block at the end of the row.
  assert.ok(
    /\[class\*="_sessionRow"\]\[class\*="_selected"\]\[data-busy-session\]\[data-busy-label\]::after \{[^}]*background: none/.test(
      css,
    ),
    "the selected row's state word must not stack another tinted pill",
  );

  // Both options must be exposed on the plugin page.
  const page = texts(T3.SettingsPage({ view: "page" })).join(" ");
  for (const needle of [
    "选中会话边框粗细",
    "1–6 px，默认 3px",
  ]) {
    assert.ok(page.includes(needle), `config page missing ${needle}`);
  }
  const labels = ariaLabels(T3.SettingsPage({ view: "page" }));
  for (const label of ["选中会话 颜色选择器", "选中会话 RGB[0]", "选中会话 RGB[2]", "选中会话"]) {
    assert.ok(labels.includes(label), `config page missing control ${label}`);
  }
}

// ── 已删除会话：客户端过滤、记录清理与名单持久化 ──────────────────────────
// DSH 的 store 在会话被彻底删除后可能仍持有它。Host 以磁盘为准给出名单，客户端
// 必须据此从模型里剔除该会话（总览/侧栏/折叠头徽标同源），并清掉残留状态。
{
  const api = captured.__test;
  const MISSING_KEY = "dsh-plugin-session-monitor:missing:v1";
  const gone = "session-gone-1";
  const alive = "session-live-y";

  api.setMissingSessions([]);
  assert.equal(api.isMissingSession(gone), false, "nothing is missing by default");

  // 删除前先给它留下各种残留状态，验证被判定删除后会被清理。
  api.rememberSticky(gone, "unread", Date.now());
  api.setOverride(gone, "archived", Date.now());
  assert.notEqual(api.stickyFor(gone), undefined);

  api.setMissingSessions([gone]);
  assert.equal(api.isMissingSession(gone), true);
  assert.equal(api.stickyFor(gone), undefined, "a deleted session's sticky record is cleared");
  assert.equal(api.overrideFor(gone), undefined, "a deleted session's manual mark is cleared");

  // 模型必须剔除它，否则总览与折叠头徽标都会把它算进去。
  const ctx = {
    get: (name) => {
      if (name === "sessions") {
        return {
          list: {
            getSnapshot: () => ({
              phase: "ready",
              byId: {
                [gone]: { title: "已删除", updatedAt: Date.now(), blank: false, origin: "main", running: false, agentAvailable: false },
                [alive]: { title: "仍在", updatedAt: Date.now() - 1000, blank: false, origin: "main", running: false, agentAvailable: false },
              },
            }),
            subscribe: () => () => {},
          },
        };
      }
      if (name === "workspaces") {
        return {
          list: {
            getSnapshot: () => ({ items: [{ workspaceId: "w1", title: "W", sessionIds: [gone, alive] }], archivedSessionIds: [] }),
            subscribe: () => () => {},
          },
        };
      }
      if (name === "uiSession") {
        return { sessionStatus: { getSnapshot: () => new Map(), subscribe: () => () => {} } };
      }
      return undefined;
    },
  };
  const model = api.collectLive(ctx);
  assert.equal(model.error, null);
  assert.deepEqual(model.items.map((item) => item.id), [alive], "a deleted session must not reach the model");

  // 名单落盘，刷新后立刻生效；超过一小时的旧名单不再可信。
  const stored = JSON.parse(store.get(MISSING_KEY));
  assert.ok(stored.ids.includes(gone), "the missing list is persisted");
  api.setMissingSessions([]);
  assert.equal(api.isMissingSession(gone), false);
  store.set(MISSING_KEY, JSON.stringify({ version: 1, at: Date.now(), ids: [gone] }));
  api.loadMissing();
  assert.equal(api.isMissingSession(gone), true, "a fresh persisted list is restored on load");
  store.set(MISSING_KEY, JSON.stringify({ version: 1, at: Date.now() - 2 * 60 * 60 * 1000, ids: [gone] }));
  api.loadMissing();
  assert.equal(api.isMissingSession(gone), false, "a stale list is ignored");
  // 脏数据不得让插件崩掉。
  for (const bad of [null, {}, { ids: "x" }, { ids: [1, null, ""] }]) {
    store.set(MISSING_KEY, JSON.stringify(bad));
    assert.doesNotThrow(() => api.loadMissing());
    assert.equal(api.isMissingSession(gone), false);
  }
  api.setMissingSessions([]);
}

// ── 构建标记：用于确认“运行中的客户端到底是哪一版、用的哪两个颜色” ────────────
{
  const api = captured.__test;
  const BUILD_KEY = "dsh-plugin-session-monitor:build:v1";
  api.updateSettings({ stateColors: { ...api.normalizeSettings({}).stateColors } });
  api.stampBuild();
  const raw = store.get(BUILD_KEY);
  assert.ok(typeof raw === "string", "stamping must write to storage");
  const stamp = JSON.parse(raw);
  assert.equal(stamp.v, api.CLIENT_BUILD, "the stamp records the running client build");
  assert.equal(stamp.unread, "#00c8c8", "the stamp records the effective unread colour");
  assert.equal(stamp.seen, "#22c55e", "the stamp records the effective seen colour");
  assert.ok(typeof stamp.at === "number" && stamp.at > 0);
  // 构建标记必须与 package.json 的版本一致，否则排查时会被误导。
  const pkgVersion = JSON.parse(readFileSync(`${pkgDir}/package.json`, "utf8")).version;
  assert.equal(api.CLIENT_BUILD, pkgVersion, "CLIENT_BUILD must match package.json");
}

// ── 配色一次性迁移：旧版本把旧默认配色随设置落盘，改默认值后必须能纠正 ──────
{
  const api = captured.__test;
  const SETTINGS_KEY = "dsh-plugin-session-monitor:settings:v1";

  // 1) 历史落盘的「旧默认对」→ 迁移时对调一次
  const oldSaved = {
    ...api.normalizeSettings({}),
    colorsEpoch: undefined,
    stateColors: { ...api.normalizeSettings({}).stateColors, unread: "#22c55e", seen: "#00c8c8" },
  };
  delete oldSaved.colorsEpoch;
  const migrated = api.normalizeSettings(oldSaved);
  assert.equal(migrated.stateColors.unread, "#00c8c8", "saved old default must be swapped on migration");
  assert.equal(migrated.stateColors.seen, "#22c55e");
  assert.equal(migrated.colorsEpoch, 2);

  // 2) 幂等：迁移过的设置再次归一化不得换回去
  const again = api.normalizeSettings(migrated);
  assert.equal(again.stateColors.unread, "#00c8c8", "migration must not swap back");
  assert.equal(again.stateColors.seen, "#22c55e");

  // 3) 用户自定义过的颜色一律不动
  const custom = api.normalizeSettings({
    stateColors: { ...api.normalizeSettings({}).stateColors, unread: "#ff0000", seen: "#0000ff" },
  });
  assert.equal(custom.stateColors.unread, "#ff0000", "a custom colour must be preserved");
  assert.equal(custom.stateColors.seen, "#0000ff");

  // 4) 落盘后重新加载：旧设置被纠正并写回
  store.set(
    SETTINGS_KEY,
    JSON.stringify({ ...api.normalizeSettings({}), colorsEpoch: undefined, stateColors: { ...api.normalizeSettings({}).stateColors, unread: "#22c55e", seen: "#00c8c8" } }),
  );
  api.updateSettings(api.normalizeSettings(JSON.parse(store.get(SETTINGS_KEY))));
  const reloaded = JSON.parse(store.get(SETTINGS_KEY));
  assert.equal(reloaded.stateColors.unread, "#00c8c8", "the corrected palette is persisted");
  assert.equal(reloaded.colorsEpoch, 2);
  api.updateSettings(api.normalizeSettings({}));
}

// ── 双版本兼容（0.2.x ↔ 0.3.x）：状态表位置与 Session 事件接口都用特性探测 ──
// 0.3.x 把 uiSession.sessionStatus 拆成独立服务，并把 Session 的 log 数组换成
// snapshotEvents()。这里两个形态都要能用了，且互不干扰。
{
  const api = captured.__test;
  const withStatus = (extra) => ({ get: (name) => extra[name] });

  // 1) 0.2.x 形态：状态表挂在 uiSession 上
  const inlineStatus = { getSnapshot: () => new Map([["a", { running: true }]]), subscribe: () => () => {} };
  const ctxOld = withStatus({ uiSession: { sessionStatus: inlineStatus } });
  assert.equal(api.sessionStatusOf(ctxOld, { sessionStatus: inlineStatus }), inlineStatus, "0.2.x inline status wins");
  // uiSession 拿不到时退回独立服务（0.3.x 形态），这是探测的第二条腿
  assert.equal(
    api.sessionStatusOf(withStatus({ "uiSession.sessionStatus": inlineStatus }), undefined),
    inlineStatus,
    "the standalone service is used when uiSession is unavailable",
  );

  // 2) 0.3.x 形态：uiSession 上没有 sessionStatus，独立服务提供
  const standaloneStatus = { getSnapshot: () => new Map(), subscribe: () => () => {} };
  const ctxNew = withStatus({ uiSession: {}, "uiSession.sessionStatus": standaloneStatus });
  assert.equal(api.sessionStatusOf(ctxNew, {}), standaloneStatus, "0.3.x standalone service is found");

  // 3) 0.3.x 的访问代理在未 inject 时读属性会抛错：必须被兜住并继续走独立服务
  const throwingUiSession = {
    get sessionStatus() {
      throw new Error("cannot get property 'sessionStatus' without inject");
    },
  };
  assert.doesNotThrow(() => api.sessionStatusOf(ctxNew, throwingUiSession));
  assert.equal(api.sessionStatusOf(ctxNew, throwingUiSession), standaloneStatus, "a throwing accessor must not break the probe");

  // 4) 两版都取不到时返回 null，调用方按空状态处理
  assert.equal(api.sessionStatusOf(withStatus({}), {}), null, "no status source yields null");
  assert.equal(api.sessionStatusOf(withStatus({}), undefined), null);

  // 5) 脏值（非对象/无方法）一律不认
  assert.equal(api.sessionStatusOf(withStatus({ "uiSession.sessionStatus": {} }), {}), null, "a plain object is not a store");
  assert.equal(api.sessionStatusOf(withStatus({ "uiSession.sessionStatus": 42 }), {}), null);

  // 6) ctx.get 抛错时也不崩
  const explodingCtx = {
    get() {
      throw new Error("boom");
    },
  };
  assert.doesNotThrow(() => api.sessionStatusOf(explodingCtx, {}));
  assert.equal(api.sessionStatusOf(explodingCtx, {}), null);
}

// ── Host 侧：Session 事件序列跨版本读取 ──────────────────────────────
{
  const { pathToFileURL: toUrl } = await import("node:url");
  const host = await import(toUrl(`${pkgDir}/lib/index.js`).href);
  const { sessionEvents, turnStateOf } = host.__test;

  const events = [
    { type: "turn/start", seq: 1, time: 1000 },
    { type: "turn/end", seq: 2, time: 2000, data: { reason: { kind: "completed" } } },
  ];

  // 0.2.x：log 数组
  assert.deepEqual(sessionEvents({ log: events }), events, "0.2.x log array is read");
  // 0.3.x：snapshotEvents()
  assert.deepEqual(sessionEvents({ snapshotEvents: () => events }), events, "0.3.x snapshotEvents is read");
  // 两者都在时以事件流为准（0.3.x 的真实形态）
  assert.deepEqual(sessionEvents({ snapshotEvents: () => events, log: [] }), events, "snapshotEvents wins when both exist");

  // 异常与缺字段都必须退化为空序列，不能抛
  assert.deepEqual(sessionEvents(undefined), []);
  assert.deepEqual(sessionEvents(null), []);
  assert.deepEqual(sessionEvents({}), []);
  assert.doesNotThrow(() => sessionEvents({ snapshotEvents: () => { throw new Error("x"); } }));
  assert.deepEqual(sessionEvents({ snapshotEvents: () => { throw new Error("x"); } }), [], "a throwing event stream degrades");
  assert.deepEqual(sessionEvents({ snapshotEvents: () => "not-array", log: events }), events, "a non-array result falls back to log");
  assert.doesNotThrow(() => sessionEvents({ get log() { throw new Error("x"); } }));

  // 解析结果必须与版本无关：同样的 turn/end 在两版下得出同一个状态
  const oldShape = turnStateOf({ log: events });
  const newShape = turnStateOf({ snapshotEvents: () => events });
  assert.deepEqual(newShape, oldShape, "both session shapes resolve to the same turn state");
  assert.equal(newShape.lastTurn, "completed");
  assert.equal(newShape.lastTurnEndAt, 2000);
  assert.equal(newShape.lastEventAt, 2000);

  // Host 侧 runState：sessions 服务取不到 session 时，从 agent.session 反查。
  const { runState } = host.__test;
  const sessionWithLog = { log: events };
  const viaSessions = runState({ get: (n) => (n === "sessions" ? { get: () => sessionWithLog } : undefined) }, ["s1"]);
  const viaAgent = runState(
    {
      get: (n) =>
        n === "sessions"
          ? { get: () => undefined }
          : n === "agents"
            ? { get: () => ({ status: "running", session: sessionWithLog }) }
            : undefined,
    },
    ["s1"],
  );
  assert.equal(viaSessions["s1"].lastTurn, "completed", "0.2.x path still works");
  assert.equal(viaAgent["s1"].lastTurn, "completed", "the agent.session fallback resolves the same turn state");
  assert.equal(viaAgent["s1"].running, true);
  // 两处都取不到时跳过该会话，而不是写入半截数据
  const neither = runState({ get: () => undefined }, ["s1"]);
  assert.deepEqual(Object.keys(neither), [], "an unknown session is skipped");
}

// ── 端到端：用 0.3.x 的宿主形态跑一遍 collectLive ─────────────────────
// 0.3.x 的 uiSession 上没有 sessionStatus（读它会抛），状态表是独立服务。
// 这里断言两条链路都能取到 running / pending / unread，而不只是"探测函数返回非空"。
{
  const api = captured.__test;
  const now = Date.now();
  const sessionsSnapshot = {
    phase: "ready",
    ids: ["s-run"],
    byId: {
      "s-run": { id: "s-run", title: "执行中的会话", updatedAt: now, blank: false, origin: "main", running: true, cwd: "C:/w" },
    },
  };
  const workspacesSnapshot = {
    items: [{ workspaceId: "w1", title: "工作区", sessionIds: ["s-run"] }],
    archivedSessionIds: [],
  };

  // 0.3.x：uiSession 上读 sessionStatus 会抛错，状态在独立服务里
  const ctxNew = {
    get: (name) => {
      if (name === "sessions") return { list: { getSnapshot: () => sessionsSnapshot, subscribe: () => () => {} } };
      if (name === "workspaces") return { list: { getSnapshot: () => workspacesSnapshot, subscribe: () => () => {} } };
      if (name === "uiSession") {
        return {
          get sessionStatus() {
            throw new Error("cannot get property 'sessionStatus' without inject");
          },
        };
      }
      if (name === "uiSession.sessionStatus") {
        return {
          getSnapshot: () =>
            new Map([["s-run", { running: true, pendingInteraction: { kind: "approval" }, completionUnread: true }]]),
          subscribe: () => () => {},
        };
      }
      return undefined;
    },
  };
  const modelNew = api.collectLive(ctxNew);
  assert.equal(modelNew.error, null, "0.3.x shape must not error");
  assert.equal(modelNew.items.length, 1);
  const liveNew = modelNew.items[0];
  assert.equal(liveNew.running, true, "running comes from the standalone status service");
  assert.equal(liveNew.pending, "approval", "pendingInteraction comes from the standalone status service");
  assert.equal(liveNew.unread, true, "completionUnread comes from the standalone status service");

  // 0.2.x：状态表仍挂在 uiSession 上，结果必须一致
  const statusStore = {
    getSnapshot: () => new Map([["s-run", { running: true, pendingInteraction: { kind: "approval" }, completionUnread: true }]]),
    subscribe: () => () => {},
  };
  const ctxOld = {
    get: (name) => {
      if (name === "sessions") return { list: { getSnapshot: () => sessionsSnapshot, subscribe: () => () => {} } };
      if (name === "workspaces") return { list: { getSnapshot: () => workspacesSnapshot, subscribe: () => () => {} } };
      if (name === "uiSession") return { sessionStatus: statusStore };
      return undefined;
    },
  };
  const modelOld = api.collectLive(ctxOld);
  assert.deepEqual(
    { running: modelOld.items[0].running, pending: modelOld.items[0].pending, unread: modelOld.items[0].unread },
    { running: liveNew.running, pending: liveNew.pending, unread: liveNew.unread },
    "both host shapes must produce identical live rows",
  );

  // 状态表完全缺失时：仍要返回会话，只是没有运行时状态，不能抛
  const ctxNone = {
    get: (name) => {
      if (name === "sessions") return { list: { getSnapshot: () => sessionsSnapshot, subscribe: () => () => {} } };
      if (name === "workspaces") return { list: { getSnapshot: () => workspacesSnapshot, subscribe: () => () => {} } };
      if (name === "uiSession") return {};
      return undefined;
    },
  };
  const modelNone = api.collectLive(ctxNone);
  assert.equal(modelNone.items.length, 1, "a missing status table must not drop the Session");
  assert.equal(modelNone.items[0].running, false, "without status evidence the row is not running");
  assert.equal(modelNone.items[0].pending, null);
  assert.equal(modelNone.items[0].unread, false);
}

console.log("session monitor checks passed");
