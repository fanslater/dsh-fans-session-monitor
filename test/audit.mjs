/**
 * 固定门禁：把「配色互换 + 文档一致性 + 字符集 + 版本一致性 + 健壮性 + 示意图配色」
 * 做成一次可执行检查，避免每次靠人工回忆检查范围。
 *
 * 运行：node test/audit.mjs
 * 退出码：0 全通过；1 有失败项（逐项打印原因）。
 */

import { readFileSync, readdirSync, existsSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, "..");

const client = readFileSync(join(dir, "lib/client.js"), "utf8");
const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
const readmeZh = readFileSync(join(dir, "README.md"), "utf8");
const readmeEn = readFileSync(join(dir, "README.en.md"), "utf8");
const guide = readFileSync(join(dir, "docs/state-guide/README.zh.md"), "utf8");
const changelog = readFileSync(join(dir, "CHANGELOG.md"), "utf8");
const zhLocale = JSON.parse(readFileSync(join(dir, "locale/zh.json"), "utf8"));
const enLocale = JSON.parse(readFileSync(join(dir, "locale/en.json"), "utf8"));

/** 「已完成 · 未查看」与「已完成 · 已查看」的当前默认色。 */
const UNREAD = "#00c8c8";
const SEEN = "#22c55e";
/** 这两个状态互换前的默认色；只允许出现在一次性迁移常量里。 */
const OLD_UNREAD = "#22c55e";
const OLD_SEEN = "#00c8c8";

const results = [];
function check(name, fn) {
  try {
    fn();
    results.push([true, name, ""]);
  } catch (error) {
    results.push([false, name, String((error && error.message) || error)]);
  }
}
function must(cond, message) {
  if (!cond) throw new Error(message);
}

// ── A. 需求：两个状态配色在所有位置互换 ─────────────────────────────
check("A1 默认值 unread=青 / seen=绿", () => {
  must(new RegExp(`unread: "${UNREAD}"`).test(client), "unread 默认值不对");
  must(new RegExp(`seen: "${SEEN}"`).test(client), "seen 默认值不对");
});

check("A2 CSS :root 兜底与默认值一致", () => {
  must(client.includes(`--bw-unread: ${UNREAD};`), "--bw-unread 不对");
  must(client.includes(`--bw-seen: ${SEEN};`), "--bw-seen 不对");
});

check("A3 面板 BUCKETS 兜底色一致", () => {
  const u = /key: "unread"[\s\S]{0,160}?color: "(#[0-9a-f]{6})"/.exec(client);
  const s = /key: "seen"[\s\S]{0,160}?color: "(#[0-9a-f]{6})"/.exec(client);
  must(u && u[1] === UNREAD, `unread 兜底色 ${u && u[1]}`);
  must(s && s[1] === SEEN, `seen 兜底色 ${s && s[1]}`);
});

check("A4 运行结束脉冲只闪目标状态描边", () => {
  must(!client.includes("--bw-settle"), "仍在使用固定脉冲色");
  must(/@keyframes bw-settle \{[\s\S]{0,500}?var\(--bw-tone\)/.test(client), "脉冲没有跟随目标状态色");
  must(!client.includes("bw-settle-title"), "脉冲仍在改标题颜色");
});

check("A5 旧配色只出现在迁移常量里", () => {
  const oldUnread = [...client.matchAll(new RegExp(`unread: "${OLD_UNREAD}"`, "g"))].length;
  const oldSeen = [...client.matchAll(new RegExp(`seen: "${OLD_SEEN}"`, "g"))].length;
  must(oldUnread === 1, `旧未查看色出现 ${oldUnread} 次（应只有迁移常量 1 处）`);
  must(oldSeen === 1, `旧已查看色出现 ${oldSeen} 次（应只有迁移常量 1 处）`);
});

// ── B. 文档与功能一致性 ────────────────────────────────────────────
check("B1 中英文 README 都存在且非空", () => {
  must(readmeZh.length > 1000, "README.md 过小");
  must(readmeEn.length > 1000, "README.en.md 过小");
});

check("B2 七态色值在中英 README 与代码一致", () => {
  const palette = {
    review: "#f97316",
    waiting: "#eab308",
    running: "#3b82f6",
    interrupted: "#ef4444",
    unread: UNREAD,
    seen: SEEN,
    archived: "#94a3b8",
  };
  for (const [key, hex] of Object.entries(palette)) {
    must(readmeZh.includes(`\`${hex}\``), `README.md 缺 ${key} ${hex}`);
    must(readmeEn.includes(`\`${hex}\``), `README.en.md 缺 ${key} ${hex}`);
  }
});

check("B3 状态指南两个「已完成」小节标题色与代码一致", () => {
  must(new RegExp(`### 1\\.5 已完成 · 未查看（青 \`${UNREAD}\`）`).test(guide), "指南 1.5 标题色不对");
  must(new RegExp(`### 1\\.6 已完成 · 已查看（绿 \`${SEEN}\`）`).test(guide), "指南 1.6 标题色不对");
});

check("B4 配置页暴露 SETTINGS_DEFAULTS 的每个键", () => {
  const defaults = /const SETTINGS_DEFAULTS = \{([\s\S]*?)\n\t\t\};/.exec(client);
  must(defaults, "找不到 SETTINGS_DEFAULTS");
  const keys = [...defaults[1].matchAll(/^\t\t\t([A-Za-z]+):/gm)].map((m) => m[1]);
  must(keys.length >= 16, `只解析到 ${keys.length} 个键`);
  const start = client.indexOf("function SettingsPage");
  must(start > 0, "找不到 SettingsPage");
  const page = client.slice(start, client.indexOf("\n\t\tfunction ", start + 10) + 1);
  for (const key of keys) {
    if (key === "stateColors") continue; // 七态配色由网格单独渲染
    must(page.includes(`"${key}"`), `配置页没有暴露 ${key}`);
  }
});

check("B5 中英 README 段落与表格结构对齐", () => {
  const sections = (text) => (text.match(/^## /gm) || []).length;
  const rows = (text) => (text.match(/^\| /gm) || []).length;
  must(sections(readmeZh) === sections(readmeEn), `小节数 ${sections(readmeZh)} / ${sections(readmeEn)} 不一致`);
  must(rows(readmeZh) === rows(readmeEn), `表格行数 ${rows(readmeZh)} / ${rows(readmeEn)} 不一致`);
});

check("B6 locale 详情指针有效且随包发布", () => {
  for (const [name, meta] of [
    ["zh", zhLocale.meta],
    ["en", enLocale.meta],
  ]) {
    must(typeof meta.detail === "string" && meta.detail.length > 0, `${name} 缺 meta.detail`);
    must(existsSync(join(dir, meta.detail)), `${name} 详情文件不存在: ${meta.detail}`);
    must(pkg.files.includes(meta.detail), `${name} 详情文件未随包发布: ${meta.detail}`);
  }
});

check("B7 locale 描述覆盖当前能力", () => {
  must(/七种状态/.test(zhLocale.meta.description), "中文描述缺「七种状态」");
  must(/seven/i.test(enLocale.meta.description), "英文描述缺 seven");
  must(zhLocale.meta.description.includes("选中"), "中文描述缺选中会话");
  must(/select|frame/i.test(enLocale.meta.description), "英文描述缺选中会话");
});

check("B8 文档无过期表述", () => {
  must(!/2px/.test(readmeZh) && !/2px/.test(readmeEn), "仍有 2px 表述");
  must(!/紫框/.test(readmeZh), "仍有「紫框」表述");
  must(!/绿色脉冲/.test(readmeZh) && !/green pulse/.test(readmeEn), "脉冲颜色表述过期");
});

// ── C. 字符集 ─────────────────────────────────────────────────────
function textFiles(root) {
  const out = [];
  (function walk(d) {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, entry.name);
      if (entry.isDirectory()) walk(p);
      else if (/\.(md|json|js|mjs|yml|yaml)$/.test(entry.name)) out.push(p);
    }
  })(root);
  return out;
}

check("C1 所有文本文件 UTF-8 无 BOM", () => {
  for (const file of textFiles(dir)) {
    const buf = readFileSync(file);
    must(!(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf), `BOM: ${file.slice(dir.length + 1)}`);
  }
});

check("C2 中文文档无乱码替换符", () => {
  for (const [name, text] of [
    ["README.md", readmeZh],
    ["README.en.md", readmeEn],
    ["docs/state-guide/README.zh.md", guide],
  ]) {
    must(!text.includes("\ufffd"), `${name} 含替换字符`);
  }
});

// ── D. 版本一致性 ─────────────────────────────────────────────────
check("D1 package / CHANGELOG / 指南指针版本一致", () => {
  const top = /## \[([0-9.]+)\]/.exec(changelog);
  must(top && top[1] === pkg.version, `CHANGELOG 顶部 ${top && top[1]} != ${pkg.version}`);
  must(guide.includes(`**v${pkg.version}**`), "状态指南版本指针过期");
});

check("D2 CLIENT_BUILD 与 package 版本一致", () => {
  const build = /const CLIENT_BUILD = "([0-9.]+)"/.exec(client);
  must(build && build[1] === pkg.version, `CLIENT_BUILD ${build && build[1]} != ${pkg.version}`);
});

// ── E. 健壮性与耦合 ───────────────────────────────────────────────
check("E1 迁移逻辑有守卫且幂等", () => {
  must(/if \(!raw \|\| typeof raw !== "object"\)/.test(client), "缺少畸形入参守卫");
  must(client.includes("colorsEpoch: raw.colorsEpoch === COLORS_EPOCH ? COLORS_EPOCH : 0"), "缺少轮次归一化");
  must(
    /colors\.unread === PRE_SWAP_COLORS\.unread && colors\.seen === PRE_SWAP_COLORS\.seen/.test(client),
    "迁移条件缺失（会误改自定义配色）",
  );
});

check("E2 存储写入都有 try/catch 兜底", () => {
  must(/if \(current\.colorsEpoch !== COLORS_EPOCH\) \{[\s\S]{0,260}?catch \(error\)/.test(client), "迁移写回未兜底");
  must(/function stampBuild\(\)[\s\S]{0,460}?catch \(error\)/.test(client), "构建标记写入未兜底");
});

check("E3 不与兄弟插件共用存储键", () => {
  const mine = [
    "dsh-plugin-session-monitor:state:v1",
    "dsh-plugin-session-monitor:overrides:v1",
    "dsh-plugin-session-monitor:settings:v1",
    "dsh-plugin-session-monitor:missing:v1",
    "dsh-plugin-session-monitor:build:v1",
  ];
  const siblings = join(dir, "..");
  if (!existsSync(siblings)) return;
  for (const name of readdirSync(siblings)) {
    if (name === "pack" || name === "dsh-fans-session-monitor") continue;
    const file = join(siblings, name, "lib/client.js");
    if (!existsSync(file)) continue;
    const text = readFileSync(file, "utf8");
    for (const key of mine) must(!text.includes(key), `${name} 引用了 ${key}`);
  }
});

// ── F. 示意图配色（自带 PNG 解码，不依赖第三方库）────────────────────
function decodePng(file) {
  const buf = readFileSync(file);
  must(buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "不是 PNG");
  let offset = 8;
  let width = 0;
  let height = 0;
  let colorType = 0;
  const idat = [];
  while (offset < buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString("ascii", offset + 4, offset + 8);
    const data = buf.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      must(data[8] === 8, `位深 ${data[8]} 不支持`);
      colorType = data[9];
      must(colorType === 2 || colorType === 6, `颜色类型 ${colorType} 不支持`);
      must(data[12] === 0, "不支持隔行扫描");
    } else if (type === "IDAT") {
      idat.push(data);
    } else if (type === "IEND") {
      break;
    }
    offset += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const channels = colorType === 6 ? 4 : 3;
  const stride = width * channels;
  const pixels = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const out = pixels.subarray(y * stride, (y + 1) * stride);
    const prev = y === 0 ? null : pixels.subarray((y - 1) * stride, y * stride);
    for (let x = 0; x < stride; x += 1) {
      const a = x >= channels ? out[x - channels] : 0;
      const b = prev === null ? 0 : prev[x];
      const c = prev !== null && x >= channels ? prev[x - channels] : 0;
      let value = line[x];
      if (filter === 1) value += a;
      else if (filter === 2) value += b;
      else if (filter === 3) value += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        value += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else must(filter === 0, `未知行过滤 ${filter}`);
      out[x] = value & 0xff;
    }
  }
  return {
    width,
    height,
    pixel(x, y) {
      const i = y * stride + x * channels;
      return [pixels[i], pixels[i + 1], pixels[i + 2]];
    },
  };
}

function near(px, target, tolerance = 20) {
  return px.every((v, i) => Math.abs(v - target[i]) <= tolerance);
}

check("F1 01 图：未查看=青 / 已查看=绿", () => {
  const img = decodePng(join(dir, "docs/state-guide/01-seven-states.png"));
  must(near(img.pixel(82, 118 + 4 * 86 + 36), [0, 200, 200]), "未查看色块不是青色");
  must(near(img.pixel(82, 118 + 5 * 86 + 36), [34, 197, 94]), "已查看色块不是绿色");
});

check("F2 02 图：图例与未查看行底色", () => {
  const img = decodePng(join(dir, "docs/state-guide/02-anatomy.png"));
  must(near(img.pixel(731, 150 + 96 + 11), [0, 200, 200]), "图例未查看不是青色");
  must(near(img.pixel(300, 300), [224, 248, 248]), "未查看行底色不对");
});

check("F3 03 图：两个状态框描边", () => {
  const img = decodePng(join(dir, "docs/state-guide/03-lifecycle.png"));
  must(near(img.pixel(700, 306), [0, 200, 200]), "未查看框描边不是青色");
  must(near(img.pixel(950, 306), [34, 197, 94]), "已查看框描边不是绿色");
});

check("F4 04 图：两个状态行底色", () => {
  const img = decodePng(join(dir, "docs/state-guide/04-overview-diff.png"));
  must(near(img.pixel(300, 320), [229, 249, 249]), "未查看行底色不对");
  must(near(img.pixel(300, 404), [232, 249, 238]), "已查看行底色不对");
});

// ── G. 宿主版本兼容（0.2.x ↔ 0.3.x 特性探测）────────────────────────
check("G1 状态表两处都探测，且读取被兜住", () => {
  must(/function sessionStatusOf\(/.test(client), "缺少 sessionStatusOf 探测函数");
  const body = /function sessionStatusOf\([\s\S]*?\n\t\t\}/.exec(client);
  must(body !== null, "sessionStatusOf 函数体不可解析");
  must(body[0].includes("uiSession.sessionStatus"), "必须探测独立服务名");
  must(body[0].includes("sessionStatus"), "必须探测 uiSession 上的内联属性");
  must(/try \{/.test(body[0]), "0.3.x 访问代理会抛错，读取必须兜住");
});

check("G2 状态表探测要求可用方法，不接受任意对象", () => {
  must(/typeof candidate\.getSnapshot === "function" \|\| typeof candidate\.subscribe === "function"/.test(client), "缺少可用性判断");
});

check("G3 Host 事件序列两版都能读", () => {
  const host = readFileSync(join(dir, "lib/index.js"), "utf8");
  must(/function sessionEvents\(/.test(host), "缺少 sessionEvents");
  must(host.includes("snapshotEvents"), "0.3.x 的 snapshotEvents 未被使用");
  must(/Array\.isArray\(session\.log\)/.test(host), "0.2.x 的 log 数组回退缺失");
  must(/function turnStateOf/.test(host) && /sessionEvents\(session\)/.test(host), "turnStateOf 必须走 sessionEvents");
});

check("G4 Host 侧保留 agents.get(id).session 回退", () => {
  const host = readFileSync(join(dir, "lib/index.js"), "utf8");
  must(/agents\?\.get\?\.\(id\)\?\.session/.test(host), "缺少 agent.session 回退");
});

check("G5 测试覆盖了两个版本形态", () => {
  const run = readFileSync(join(dir, "test/run.mjs"), "utf8");
  for (const needle of ["sessionStatusOf", "sessionEvents", "snapshotEvents", "uiSession.sessionStatus"]) {
    must(run.includes(needle), `测试缺少 ${needle} 的覆盖`);
  }
});

// ── 汇总 ─────────────────────────────────────────────────────────
const failed = results.filter(([pass]) => !pass);
for (const [pass, name, message] of results) {
  console.log(`  ${pass ? "OK  " : "FAIL"} ${name}${pass ? "" : ` -> ${message}`}`);
}
console.log(`\n  合计 ${results.length} 项，失败 ${failed.length} 项`);
process.exit(failed.length === 0 ? 0 : 1);
