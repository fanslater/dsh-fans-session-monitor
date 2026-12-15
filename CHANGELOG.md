# Changelog

## [1.4.14] — 2026-12-15

Dual-version compatibility patch for DSH `0.3.x`, written with feature detection so
`0.2.x` behaviour is unchanged.

Measured against the published `0.3.0-rc.2` packages (compared with the `0.2.2-rc.5`
build installed here), three host contracts moved:

- `uiSession.sessionStatus` is no longer a property of `uiSession`; `0.3.x` provides it
  as a standalone service under that same dotted name, from
  `@deepseek-ai/dsh-client-ui-session-status`. The plugin now probes both locations via
  `sessionStatusOf()` and takes the first usable store; the `0.3.x` context is an
  access proxy that **throws** when reading a property that was not injected, so that
  read is guarded in place. The probe requires `getSnapshot` or `subscribe`, and a
  missing source degrades to an empty status map instead of failing.
- The Host `Session` exposes `snapshotEvents()` rather than a `log` array. New
  `sessionEvents()` prefers the event stream and falls back to `log`; both shapes carry
  `{type, seq, time, data}`, so the turn-state parser is shared and yields identical
  results for identical events.
- The Host-side `sessions` service may not yield a Session in `0.3.x`; `runState()` now
  falls back to `agents.get(id).session`, only after the first path fails.

Nothing else needed changing: the sidebar DOM hooks (`_sessionRow`, `_projectRow`,
`_groupSection`, `_title`, `_selected`, `data-row-key`, `aria-expanded`,
`aria-selected`), the `sessions.list` snapshot (`{ids, byId, phase, projectionsBySession}`
with `blank`/`origin`/`updatedAt`/`running`), `workspaces.list` plus
`archivedSessionIds`, `contextMenus.register({id,target,order,observe,resolve})` with
`children`/`disabled`/`icon`, the `sidebar.panellist` / `main` / `plugins.bundle.config`
slots and `webServer.register({kind:"exact"})` are all byte-identical between the two
releases.

Tests grew from 416 to 453 assertions: both status-table locations, a throwing
accessor, `ctx.get` throwing, non-store values, both event shapes, a throwing event
stream, a non-array stream result, the `agent.session` fallback and the
"unknown session is skipped" case.

## [1.4.13] — 2026-12-14

运行停止脉冲改为只闪描边，并跟随目标状态色：

- 原脉冲会把整行底色动画到 `transparent`、标题动画到 `inherit`（纸色主题下近黑），导致七态切换时出现黑帧，并会覆盖选中行的紫色底色和标题。
- 现在脉冲只作用于 inset ring：起点略强于常态，结束回到目标状态常态描边；颜色取当前目标状态的 `--bw-tone`，不再固定使用「已完成 · 未查看」的青色。
- 触发条件收紧：仅在自动「执行中」转为七种明确状态之一时播放；已中断、手动标记、无状态（含隐藏已查看）以及未开启「高亮会话行」时不播放。
- 标题、行尾状态词、左侧状态条补上 180ms 颜色过渡（工作区头 160ms），侧栏中七态自动/手动切换统一平滑过渡。
- 测试更新：脉冲判定与 CSS 断言覆盖新行为。

## [1.4.12] — 2026-12-13

文档对等性修复（无功能改动）：

- 中文 README 末尾有「状态与视觉效果详解」小节，指向状态指南与四张示意图；英文
  README 缺少对应小节，导致中英文档 10 / 9 节不对称。现补上 `States and visuals`，
  并如实说明状态指南正文为中文、四张示意图与色表语言中立。
- 中英 README 现均为 10 个一级小节、30 行表格，配置项与色值逐行对齐。

## [1.4.11] — 2026-12-13

The colour swap in 1.4.9 could not take effect on a machine that already had settings
persisted: `readSettings()` prefers the stored object, and older builds wrote the then
default palette into it, so changing `SETTINGS_DEFAULTS` alone never reached the UI.

- One-time colour migration: `normalizeSettings()` now carries `colorsEpoch`. When a
  stored object predates epoch 2 **and** its `unread`/`seen` pair is exactly the old
  default pair (`#22c55e` / `#00c8c8`), the two values are swapped once and the epoch
  is stamped. Any other (customised) palette is left untouched, and the migration is
  idempotent — a migrated object is never swapped back.
- `readSettings()` writes the migrated object back, so this happens once rather than
  on every start.
- Purely a display/settings change: a byte-level comparison against the previous
  release shows `resolveStatus`, `collectLive`, `aggregateWorkspaces`, `entryFor`,
  `flushScene`, `shouldSettlePulse`, `isRunningForPulse`, `isWorkspaceCollapsed` and
  `countOwnSessionRows` are unchanged — the seven-state rules are not touched.

## [1.4.10] — 2026-12-13

诊断用构建标记（无界面也能确认运行时真身）：

- 客户端在 `apply()` 时把 `{ v, unread, seen, at }` 写入
  `dsh-plugin-session-monitor:build:v1`。它的用途是回答一个此前只能靠猜的问题：
  **界面上跑的到底是哪一版客户端、生效的是哪两个「已完成」颜色**。不需要打开配置页，
  直接从 localStorage 就能读到。
- `CLIENT_BUILD` 与 `package.json` 的版本由测试强制一致，避免标记与实际版本漂移。

## [1.4.9] — 2026-12-13

Swapped the two 「已完成」 colours everywhere: **未查看 is now cyan `#00c8c8`** and
**已查看 is now green `#22c55e`** (previously the other way round).

- Defaults: `SETTINGS_DEFAULTS.stateColors.unread` / `.seen` swapped, and the
  `:root` fallbacks (`--bw-unread` / `--bw-seen`) swapped with them so the first
  frame before settings are injected cannot flash the old palette.
- Overview and sidebar follow automatically: both paint from the same settings and
  the same `--bw-<state>` variables, and the panel's `BUCKETS` colour fallback was
  swapped as well.
- The run-settled pulse now derives from the unread tone
  (`--bw-settle: var(--bw-unread)`) instead of a hard-coded green, so the flash
  matches the state the Session lands in — and keeps matching if you recolour it.
- Docs: both READMEs and the state guide swap the hex values and the colour words
  (未查看 青 / 已查看 绿), and the four illustrative PNGs were regenerated with the
  new palette. The stale 「选中边框 2px 紫色」 caption in the anatomy image is now
  「选中边框 3px（默认紫 #a425f8）」.
- Tests: assertions cover the swapped defaults, the `:root` fallbacks, and that the
  settle pulse follows the unread tone.
- A colour you saved on this machine is untouched; only the defaults changed, so
  restore one of them with 「还原默认配色」 if you want the new pair.

## [1.4.8] — 2026-12-11

Follow-up hardening of the 1.4.7 disk check, found by auditing the change itself:

- **The directory-scan cache is gone.** A 5 s cache let a Session created *after* the
  previous scan be reported as deleted, so a brand-new Session could vanish from the
  overview until the next refresh. Measured cost of scanning all 85 Sessions is ~2 ms,
  so correctness wins: every request rescans.
- **An empty `sessions` root no longer condemns anything.** If `$DSH_HOME` points at a
  wrong directory that exists but holds no Sessions, the previous logic would mark
  every Session as deleted and wipe its records. That case now returns an empty list
  (fail open); a genuinely empty root with an empty client list is unaffected.
- Tests: 397 assertions, adding the "created after the previous scan" case and the
  empty-root guard, plus a 21-check audit covering the requirement, Host robustness,
  client robustness, cross-plugin isolation and scan cost.

## [1.4.7] — 2026-12-11

Deleted Sessions could still be counted and listed. DSH's client store may keep a
Session after its files are gone, and the plugin took that store at face value, so a
purged Session still showed up in 会话总览 and still contributed to a collapsed
workspace header badge (e.g. 「已完成 · 未查看 ×1」 on a group whose visible rows had
no state at all).

- The Host half now reports `missing`: the ids whose session directory no longer
  exists under `$DSH_HOME/sessions/<bucket>/`. It is a plain directory scan with a
  5 s cache, and it **fails open** — any read error returns an empty list, so a
  healthy Session can never be hidden by a permissions problem.
- The client skips those ids in `collectLive()`, which is the single source for the
  overview, the sidebar row marks and the collapsed-header aggregation, so the
  phantom row and the phantom badge disappear together.
- When an id first turns up missing, its leftover `sticky` / manual-mark / scene
  records are cleared, so an old 「已完成 · 未查看」 cannot come back later.
- The missing list is persisted with a one-hour freshness window: it applies
  immediately after a reload, and a stale list (plugin disabled for a while, or a
  Session restored) is ignored rather than trusted.
- Tests: 395 assertions. New coverage for the directory scan (prefix and bare-uuid
  spellings, fail-open root), for the response field, and for the client filter,
  record cleanup, persistence, freshness window and malformed payloads.

## [1.4.6] — 2026-12-02

Fixed the phantom 「已完成 · 已查看」 rows: every idle Session was being reported as
grey/teal "seen" and that fake evidence was persisted, so the overview kept an
ever-growing list of Sessions that were not in any of the seven states — including
Sessions whose files had already been purged, which then failed with
`session "…" not found` when clicked.

- `resolveStatus` no longer fabricates a state at the end of its funnel. When a
  Session is not running, has no pending interaction, is not unread, is not
  interrupted and has no read evidence, it now resolves to **no state** — it simply
  does not belong to the seven states and is therefore not listed. The bogus
  `rememberSticky(id, "seen")` write on that path is gone with it.
- `SEEN_EPOCH` 2 → 3 so the already-accumulated fabricated `seen` records are dropped
  once on the next load. Genuine `unread` / `interrupted` / `settled` records are
  untouched, and real read evidence (currently open, or a scene `seenAt` at/after the
  completion) still resolves to 「已完成 · 已查看」.
- Docs: the state guide now states that being idle is not read evidence.

## [1.4.5] — 2026-12-01

Two more findings from executing the selection stylesheet against the host's real
box model instead of reading it:

- The state bar on a selected row was being squeezed by the coloured border. The
  host row is 32px tall and its bar uses `inset-block: 5px` (22px tall), but
  absolutely positioned children resolve against the **padding box**, which our
  border shrinks — so the bar measured 22px at a 2px frame, only 18px at the new
  3px default, and 6px at 6px. It is now explicitly sized and centred:
  `min(calc(100% + 2 * border - 10px), 100%)`, which keeps exactly 22px and a 5px
  gap at every width from 1 to 5px, and clamps to the padding box at 6px rather than
  painting over the frame.
- The trailing state word inherited `--bw-fade` from the state rule (0.82 for
  「已完结」), so on a selected row it was fainter than the title itself. It is now
  fully opaque while the row is selected.

## [1.4.4] — 2026-12-01

Verification pass over the selection feature; three real gaps closed:

- 「还原默认配色」 lived inside the colour block but only reset the seven state
  colours, so the new 「选中会话」 colour stayed at whatever was set — the button
  silently did half its job. It now restores the seven colours **and** the selection
  colour (the border width is not a colour and is left alone). The reset scope is
  factored into `defaultColorPatch()` so it is unit-tested.
- The selected row's end padding was computed from
  `--dsh-sidebar-row-padding` (12px), but the host's own row uses `padding: 0 8px`
  plus a 3px transparent inline border — 11px total, not 12px — so the trailing text
  sat 1px out of place at every width. Both sides are now derived from the host's
  real values (12px start with the workspace indent, 11px end) and stay exact for
  any border width from 1 to 6px.
- Documented that the sidebar master switch does not touch the selection frame,
  which has always been independent of state colouring; the old wording
  (「不再着色」) implied otherwise.
- Guards added: the CSS template literal must not contain a stray backtick (that
  broke the bundle once during this work), both padding compensations must be
  present, and the colour reset must cover the selection colour while leaving the
  border width untouched.

## [1.4.3] — 2026-12-01

Refined the default selection colour again, this time keeping the "deep violet"
look the user actually likes instead of drifting into magenta.

- 1.4.2's `#c026d3` measured well (ΔE 29.4) but sits at hue 293°, i.e. visibly
  magenta. The default is now **`#a425f8`**: hue 276°, still a deep violet, with a
  **minimum ΔE2000 of 27.2** to the seven state colours (closest: 「执行中」 blue) and
  the best text-on-tint contrast of the shortlist on both themes (4.16 light /
  3.16 dark, versus 3.72 / 3.48 for the original `#7c5cff`).
- Calibration note for the record: after 1.4.0 the selected row carries four violet
  cues (frame, 12% tint, title, state word) and only the 3px bar keeps the state
  tone, so the earlier mis-clicks came from the title staying state-coloured — not
  from violet being too close to blue. That is why the original `#7c5cff` (ΔE 16.5)
  is now viable; it remains selectable from the config page.
- The ΔE ≥ 25 guard still passes (16.5 for the old default, 27.2 for the new one).

## [1.4.2] — 2026-12-01

The default selection colour was measured against the seven default state colours
instead of being eyeballed, and it did not hold up: `#7c5cff` sat only **ΔE2000 16.5**
(35° of hue) away from the 「执行中」 blue `#3b82f6`, and 20.8 from the archived grey —
the two cases where you most need to spot the open row.

- New default selection colour **`#c026d3`** (magenta-leaning purple). Minimum
  separation to all seven state colours is now **29.4** (vs the archived grey);
  against 「执行中」 blue it rises from 16.5 to **31.6**. Text-on-tint contrast stays
  usable: 3.93:1 on a light surface, 3.33:1 on a dark one (the previous value was
  3.72 / 3.48).
- The value is only a default — the colour stays fully configurable, and a colour
  already saved on this machine is untouched.
- Guard test: the default selection colour must stay at least **ΔE2000 25** away from
  every default state colour, computed with a CIEDE2000 implementation embedded in
  the test. The previous default fails this guard (16.5), so this cannot regress
  silently.

## [1.4.1] — 2026-12-01

- Fixed the darker block at the end of a selected row. The trailing state word
  already draws a tinted pill from the state colour, and 1.4.0 also gave it a
  selection-coloured pill; on a selected row that stacked a second layer on top of
  the row's own 12% selection tint (~28% in total), so the state word sat on a
  visibly deeper patch. The selected row now leaves that pill unpainted
  (`background: none`) and only recolours the text — one uniform tint for the whole
  row, purple text on top.
- Guard test: the selected-row state-word rule must recolour the text and must not
  paint a background.

## [1.4.0] — 2026-12-01

Selection was too easy to lose once rows carry their own state colour: only the
frame and the fill were violet, while the title kept the state tint, so a
highlighted Session did not stand out while you were open in another one.

- The selected row now takes the selection colour for its **title and its trailing
  state word** as well as the frame and fill, so the whole row reads as selected.
  The left status bar deliberately keeps the state tone — you can still tell which
  of the seven states the open Session is in.
- Two new options on the plugin page, in the colour block:
  - 「选中会话颜色」 — one colour for frame, fill, title and state word (picker / HEX /
    decimal RGB), default violet `#7c5cff`;
  - 「选中会话边框粗细」 — `1–6` px, default `3` (was a hard-coded 2px).
- The row padding now compensates for the border width instead of a fixed 1px
  fudge, so a thicker frame never shifts or squeezes the text. The status bar keeps
  a 1px gap inside the frame at any width.
- Both settings are published to the DOM as `--bw-select` / `--bw-select-width`,
  applied on save, and removed on teardown like the other variables.
- Tests: colour normalisation and width clamping (including `1`/`6` bounds and
  garbage input), the settings key order staying stable (the page's dirty check
  depends on it), a stylesheet guard requiring the frame/title/state-word rules to
  use the new variables and forbidding the old `--bw-selection`, config-page
  rendering of both options, and the DOM test asserting the variables are published
  and cleaned up.

## [1.3.31] — 2026-11-26

No behaviour change — this release closes the remaining verification gaps.

- `paint()` is now executed by the test suite against a controllable DOM instead of
  only running inside the real client. Asserted end to end: the collapsed header
  carries the badge (`data-busy-state` / `data-busy-count` / `data-busy-label`), an
  expanded header stays untouched, groups are ordered by newest activity, the flex
  list marker is applied, rows get their own markers, and teardown removes every
  attribute/order it added.
- The runtime evidence chain is now executed: token shape satisfies the Host
  validator, a failed registration or network error never escapes `refreshRuntime`,
  a 403 triggers exactly one re-registration plus one retry (call sequence asserted),
  and a payload without `ok: true` is ignored quietly.
- Exported these two helpers through the inert test-only surface.
- Coverage after this release: 322 assertions; the sidebar paint, entry point,
  teardown, Host routes, aggregation, resolver, override/scene/sticky stores and the
  settings/panel render paths are all executed, not merely reviewed.

## [1.3.30] — 2026-11-26

- Made sidebar teardown exception-safe. The cleanup ran as a bare sequence, so the
  first failure aborted everything after it — for example a `documentElement`
  without `style` (or any host DOM change) left the sorting `order`, the list marker
  and the intensity variables behind on the host DOM. Each step is now isolated, so
  cleanup always gets as far as it can.
- Turned the entry point into a tested surface: `apply()` with full services, with no
  services at all, with a slot layer that throws, a context menu that throws, a
  `ctx.get` that throws, and a `documentElement` missing `style` — every case must
  register without throwing and tear down without throwing.
- Made the test DOM realistic (`documentElement.style` exists), which is what exposed
  the aborted-teardown path above.

## [1.3.29] — 2026-11-26

- Fixed stale user-visible metadata: `package.json` `description` still said
  「六种状态高亮」 although the shipped model has been seven states since 「已完结」
  was added. The locale strings and both READMEs were already updated, so the plugin
  list and detail page disagreed with the actual behaviour.
- Added a guard test: the description must not claim the six-state model and must
  state the seven-state one, and `BUCKETS` must really contain seven entries — so the
  manifest cannot drift from the implementation again.
- Widened direct test coverage from 24 to 57 of the 85 client functions: the pure
  helpers and store accessors (`parseHours` / `parseCount` / `parseBoolean` /
  `parseHexColor` / `normalizeColors` / `normalizePendingKind` / `normalizeSticky` /
  `emptySticky` / `toMillis` / `ago` / `stamp` / `baseName` / `sessionIdOf` /
  `workspaceIdOf` / `isSelectedRow` / `statusStateOf` / `quietNote` /
  `overrideFor` / `stickyFor` / `notifyStatus` / `subscribeStatus` /
  `subscribeSettings` / `currentSettings` / `service`) are now exported through the
  test-only surface and asserted, instead of being verified by reading the code.
  They are inert at runtime.

## [1.3.28] — 2026-11-26

Resource-leak and lifetime fixes in the shutdown-scene tracker, found while auditing
every function instead of just the diff:

- `startSceneTracker` discarded the `store.subscribe()` return values, so
  `scene.stop` released the interval and DOM listeners but **left the three store
  subscriptions alive**. After an unload/re-apply cycle the old closures still held a
  dead `ctx`, kept scheduling scene writes, and the subscription count grew on every
  cycle. Handles are now collected and released on teardown.
- A pending scene-write timer was not cancelled on teardown either. It could fire
  after disposal and write the scene from a dead context; it is now cleared together
  with the interval.
- `flushScene` runs from timers and page events, where a throw becomes an uncaught
  error. It now swallows failures and keeps the previous snapshot.
- The DOM listener guards checked only `typeof window !== "undefined"`; they now also
  require `addEventListener`/`removeEventListener` to be functions, so the tracker is
  usable (and testable) where those APIs are absent.
- Added a regression test: teardown releases all three subscriptions, and a re-apply
  subscribes and releases again (would have failed before this change).

## [1.3.27] — 2026-11-26

- Graceful degradation on both halves, so one broken capability can no longer take
  the whole plugin down:
  - Client `apply()` registered the sidebar, menu, scene tracker and the three slot
    pages as bare sequential calls — a throw in any of them aborted the rest, so a
    broken sidebar style could also remove the overview and the settings page. Each
    step now goes through `safeApply()`, which logs a warning and continues.
  - Host `apply()` let `webServer.register()` throw (e.g. a path conflict) and fail
    plugin load. It now logs and continues; the client already degrades when that
    evidence source is missing.
- Added tests: a failing capability still lets the next one register, logging itself
  cannot throw, and `apply()` survives a route conflict / a missing `webServer` /
  a normal registration (path stays `/session-monitor/runtime`).

## [1.3.26] — 2026-11-26

Exception-safety pass over the whole plugin, found by the self-audit:

- Client: `refreshRuntime` awaited `ensureRuntimeToken()` outside any try/catch.
  It is called fire-and-forget (`void refreshRuntime(...)` and from a 30s
  interval), so a failed token registration became an **unhandled promise
  rejection**. It now swallows that failure and keeps the previous sample,
  retrying on the next refresh.
- Host: the `req.on("end")` body ran unguarded. Any throw there escapes into
  `uncaughtException` in the main process. The body is now extracted into
  `respondToRequest()` and invoked inside a try/catch that answers 500.
- Host: `sendJson()` writes only while the response is still open, and wraps
  `writeHead`/`end` so a client that disconnects mid-request cannot turn into a
  throw.
- Host: an oversized body now answers 413 before destroying the request (it used
  to abort silently, leaving the caller to time out), and the same request is never
  processed afterwards.
- Host: `[]` was accepted as a request object and only rejected later at auth with
  403; arrays are now rejected up front as 400.
- Added the first Host-half tests: `turnStateOf` for open/completed/interrupted
  (+ each interruption reason)/none, method guard, malformed bodies, token
  registration rules, wrong/missing token, the 200-id cap, id de-duplication and
  sanitising, `sendJson` after end/destroy, and the oversized-body path.

## [1.3.25] — 2026-11-26

- Fixed a false “run stopped” pulse: a manual 「执行中」 mark is an annotation, not a
  run, but the pulse decision used the resolved phase, so marking 执行中 and then
  clearing the correction played one green settle pulse as if a run had finished.
  The pulse now only counts a run that the plugin resolved automatically.
- Extracted the pulse rules into pure `isRunningForPulse()` / `shouldSettlePulse()`
  so they are unit-testable instead of only observable on screen, and covered:
  manual marks are not runs, interruptions never pulse, still-running never pulses,
  and the option being off (or missing) never pulses.
- Found during the self-audit requested for this task; no user-facing rule change
  beyond removing that spurious animation.

## [1.3.24] — 2026-11-26

Robustness hardening of the mutual-override work, no user-visible rule change:

- Both sides of the comparison are now normalised before diffing. `live.running`
  is coerced to a boolean and `live.pending` through a kind whitelist, so a field
  that is missing (`undefined`) can no longer be mistaken for “the automatic state
  changed” and silently wipe a mark on every paint.
- `basisPending` is validated against the only legal kinds
  (`approval` / `plan-review` / `question`) on both write and load. A corrupt or
  legacy value used to survive normalisation and make `pendingChanged` permanently
  true — i.e. every fresh mark would be discarded immediately.
- The context-menu action now falls back to the snapshot taken when the menu opened
  if re-collecting live state throws, so a service hiccup cannot drop the mark.
- Added tests for the basis round trip, sanitising corrupt `basisPending`, legacy
  records defaulting to “nothing active at mark time”, and missing live fields not
  counting as a change.

## [1.3.23] — 2026-11-26

- Made manual and automatic state **mutually overriding — whoever happened later
  wins**. Previously the invalidation test asked “is the Session running / waiting /
  unread right now”, so a mark applied while any of those held was erased inside the
  same resolve (marking a running Session was impossible; marking an auto-unread one
  was the bug fixed in 1.3.22).
- A mark now stores a snapshot of the automatic state at mark time
  (`basisRunning`, `basisPending`, `basisUnread`, plus the existing
  `basisUpdatedAt`). The automatic side takes over again only when that snapshot
  actually changes: new activity, a run starting or ending, a pending interaction
  appearing / changing kind / resolving, or a newly appeared completion-unread.
- Asymmetric on purpose: an unread that merely *disappears* because you opened the
  Session does not wipe other marks — otherwise “mark, then glance at it” would
  silently undo the mark. Clicking therefore behaves per state: a manual
  「已完成 · 未查看」 pin flips to 「已完成 · 已查看」 (viewing contradicts unread, the
  long-standing rule), while the other six phases keep their mark. This matches how
  「已查看」 is produced at all: it needs selection or read evidence newer than that
  turn's completion, so a Session displayed as some other manual state has no
  automatic 「已查看」 to fall back to. Covered by a per-phase test using the real
  shape (`selected: true`, unread flipped to false).
- The context-menu action now re-reads the live state at click time instead of the
  snapshot taken when the menu opened, so an automatic event between opening and
  clicking can no longer make the fresh mark look ignored.
- Legacy records (no basis fields) normalise to running=false / pending=null /
  unread=false, which preserves the old semantics for them rather than granting
  them new power.
- Added an invariant test covering all 112 combinations of
  running × pending × unread × seven phases: a fresh mark must always take effect
  immediately. Plus tests that a run ending, a changed pending interaction, a newly
  appeared unread and new activity each let the automatic state take over, and that
  opening a Session does not.

## [1.3.22] — 2026-11-26

- Fixed manual marks being ignored while a Session sat in the automatic
  「已完成 · 未查看」 state. The invalidation test used “is unread now” instead of
  “did unread appear”, so `setOverride` was undone inside the very same
  `resolveStatus` call — right-click → 「标记状态为」 appeared to do nothing until
  you opened the Session (which clears unread) and only then marked it.
  Reproduced against the previous code: all four marks were dropped immediately.
- The override record now stores `basisUnread` (the unread flag at mark time) and
  only a newly appeared unread invalidates the mark. This matches the documented
  rule 「出现未读时自动失效」 — “appears”, not “is”.
- Legacy records without `basisUnread` normalise to `false`, which preserves the
  previous semantics for them instead of silently granting them new power.
- Regression test: every phase marked while already unread must survive and
  resolve to that phase, while a newly appeared unread and new activity still
  clear the mark.

## [1.3.21] — 2026-11-23

- Fixed the badge undercounting sessions that share the winning state: six
  sessions all marked 「已完结」 could read `已完结 ×5`. The tie-break
  `rank === best.rank && at > best.at` reset `count` to 1 whenever a later
  session had newer activity, so already-counted sessions were dropped and the
  result depended on the `sessions.byId` iteration order. Reproduced with the
  real function: the same six sessions gave 6, 5, or 1 depending on order.
- Same state now always increments the count and only refreshes the remembered
  newest activity time; a strictly stronger state still wins with its own count.
  Applied to both the model aggregation and the DOM fallback loop.
- Added a regression test asserting the all-archived count is 6 for four
  different iteration orders, plus that a stronger state wins with its own count
  while `total` keeps the full session count.
- Removed the temporary aggregation diagnostic used to trace this.

## [1.3.19] — 2026-11-23

> 1.3.15–1.3.18 仅为就地排障的诊断构建，未提交、不单独记录。

- Removed the temporary diagnostics added while tracking the “展开其余 N 个会话 /
  收起 button with no visible sessions” report. Verified by diff: 108 deletions,
  0 insertions vs the diagnostic build, so no behaviour drift.
- Diagnosis result (documented here for the record, not a defect of this plugin):
  on an all-archived workspace the sidebar rows are mounted but hidden by
  `[class*="_sessionRow"][data-session-recycle="true"] { display: none !important }`
  from the recycle-bin plugin's `dsh-session-recycle-style` sheet, while DSH's
  watermark math still counts those rows — so DSH renders a “show N more” button
  over zero visible rows. This plugin never sets `display` on sidebar rows.

## [1.3.14] — 2026-11-23

- Fixed a narrow repaint gap: the sidebar `MutationObserver` did not watch
  `aria-expanded`, which is now the collapse signal. For a workspace whose
  sessions are all hidden by the archive filter, toggling collapse changes ONLY
  that attribute (no child nodes), so the badge could lag up to 30s. Added it to
  the filter; our own `data-busy-*` attributes stay out of the filter so a paint
  cannot retrigger itself. Both facts are covered by tests.
- Removed the dead `SIDEBAR_SELECTOR.time` and `.overflow` entries (the collapse
  test no longer probes the watermark button) and marked `data-busy-intensity` as
  a DOM-inspection marker, since `--bw-intensity` is what actually applies.

## [1.3.13] — 2026-11-23

- Changed the collapsed-workspace badge format from 「N 个 状态」 to 「状态 ×N」
  (`待处理 ×2`, `待审核 ×1`), picked by the user: the state now leads and the
  count trails, which reads as a statistic at a glance and keeps the state name
  in the position the eye scans first.
- Both READMEs, the state guide and the option description follow the new format;
  tests assert the state name comes before the count in the badge rule.

## [1.3.12] — 2026-11-23

- Fixed the 「个」 in the header badge sitting off the baseline of the state name.
  The badge used `display: inline-flex` + `line-height: 1`, which turns the
  count / unit / label into separate anonymous flex items, each centred by its own
  line box; with `line-height: 1` the CJK and digit glyphs overflow that box by
  different amounts, so they landed at different visual heights.
- The badge is now a single line box (`inline-block`, `line-height` equal to its
  height, `text-align: center`), so every glyph shares one baseline.
- Added a guard test: the badge rule must not use `inline-flex`, must not use
  `line-height: 1`, and its `line-height` must equal its height.

## [1.3.11] — 2026-11-23

- The collapsed-workspace badge always renders the session count `N 个 <状态>`,
  including the single-session case (`1 个 待审核`). A bare state name on a
  workspace row read as if the workspace itself had that state; the count makes
  it unambiguous that this is a statistic about the sessions inside.
- Removed the now-dead `data-busy-multi` attribute and its conditional rule; the
  count is inline in the badge content.
- Documented the counting semantics: `N` covers only the winning (strongest)
  state, so a higher-priority session hides lower-priority ones from the badge.
- Kept the existing priority order (review > waiting > running > interrupted >
  unread > seen > archived) after review; only the badge wording changed.

## [1.3.10] — 2026-11-23

- Corrected a stale code comment in `resolveStatus`: it still claimed automatic
  final states expire by activity time, which no longer exists. `stickyHours` is
  read in exactly one place — the 「已完结」 mark expiry — so the highlight system
  really is single-exit. No behaviour change.
- Confirmed the all-seven-states rule (option A) as intended: 「已完结」 counts as
  active because it only exists within `stickyHours` of being marked.

## [1.3.9] — 2026-11-23

- Fixed a false positive in the collapsed-header test: a workspace whose sessions
  are all archived and currently hidden by the archive filter renders zero rows
  without being collapsed, and was painted as folded. The test now consults the
  header's `aria-expanded` (DSH renders `aria-expanded={row.expanded}`, a real
  collapse boolean) and only falls back to "no rendered rows + model sessions"
  when the attribute is absent.
- Fixed a latent crash: the dispose path still dropped the removed
  `data-busy-held` attribute, so disabling or unloading the plugin threw a
  `ReferenceError` mid-cleanup. The cleanup now also drops the header attributes
  it added.
- Removed `data-busy-workspace` and `data-busy-held`; the header styling moved to
  `data-busy-header` in 1.3.7, so both were no longer read by any rule.

## [1.3.8] — 2026-11-23

- Fixed the header highlight appearing on EXPANDED workspaces too. The collapse
  test had accepted the 「展开其余 N 个会话」 watermark button's
  `aria-expanded="false"`, which means "sessions truncated", not "workspace
  collapsed" — so partially expanded groups were painted as folded.
- Collapse is now decided by one unambiguous fact: this group renders no Session
  row of its own while the model still lists sessions for it. Nested child
  groups' rows are excluded from that count. Regression test covers
  collapsed / partially expanded / fully expanded / empty workspace.

## [1.3.7] — 2026-11-23

- Restored the workspace header highlight and made it mean what it is for. A live
  DOM dump showed two root causes: the header rules used
  `_groupSection > _projectRow` while the host now nests the row deeper
  (`direct: false` for every workspace), so background, bar and badge silently
  never applied; and the highlight was gated on “has any active session”, which
  most workspaces no longer satisfy once their sessions settle.
- The rules now live on the header row itself (`[data-busy-header]`, set only
  while that workspace is collapsed), so host nesting cannot break them.
- Behaviour change requested by the user: the header is highlighted ONLY while
  the workspace is collapsed and still contains an active-state session, as a
  “there is something waiting inside” marker; expanding it returns the header to
  DSH's original look.
- Collapse is detected from the header's `aria-expanded="false"` or the
  “show more sessions” toggle in the collapsed state.
- The option's description now states that rule; the temporary diagnostic build
  was removed.

## [1.3.5] — 2026-11-23

- Exposed the previously hidden sidebar master switch as 「启用侧栏状态高亮」 on the
  plugin page. Turning it off now also drops the `order` styles and the flex
  list marker, so the sidebar really returns to DSH's own order and look instead
  of staying half-styled; a stored `false` can be switched back on from the page.
- Redrew all four state-guide figures for the seven-state model: the state
  palette, the row anatomy, the transition/funnel diagram, and the sidebar vs
  overview comparison. The six-state figure was replaced by
  `01-seven-states.png`.
- Config tables in both READMEs and the state guide document the new switch;
  tests assert it renders on the page and that the default is on.

## [1.3.4] — 2026-11-23

- Documentation audit, no behaviour change: the English README and the state
  guide still described the removed activity-based expiry (final states losing
  highlighting after `stickyHours`, sessions excluded from the buckets by age),
  the six-state wording, and the old menu items. They now document the
  seven-state model, the archived funnel, the settled plain style, the current
  menu (mark/clear correction/clear mark), the renamed 「已完结保留时长」 and the
  colour settings. The state guide's version pointer was three releases behind.
- Added a docs guard test: the three shipped documents must not reintroduce the
  removed expiry wording, six-state wording, or the old option name.

## [1.3.3] — 2026-11-23

- Fixed the plugin detail page error “插件声明的详细介绍文件无效”: `locale/zh.json`
  still pointed `meta.detail` at `README.zh.md`, which no longer exists after the
  documentation was renamed, and `locale/en.json` pointed at the Chinese
  `README.md`. Chinese now resolves to `README.md`, English to `README.en.md`.
- Refreshed both locale descriptions, which still described six states, six
  buckets, and a grey 已查看 — they now describe the seven-state model, the
  archived funnel, and the manual-only 已完结.
- Added a packaging guard test: every locale `meta.detail` must exist, be listed
  in `package.json` `files`, and point at the right language document.

## [1.3.2] — 2026-11-23

- Made “save → effective” structural: `persistSettings` now also publishes a
  status tick, so the sidebar and the overview always recompute right after
  「保存配置」 instead of relying on every surface remembering to subscribe.
- Added immediate-effect regression tests for the resolver-driven options: the
  quiet-run hint (`0` must disable, `30` must hint), `stickyColors`, `showSeen`,
  and `stickyHours` (a 2h-old 「已完结」 expires at 1h but holds at 24h), plus the
  save path persisting and being readable at once.

## [1.3.1] — 2026-11-23

- Configuration audit. Every item on the plugin page was traced to its runtime
  consumer; three were not actually effective:
  - 「恢复上次关闭时的现场」and 「现场有效期」were only read once at startup, so
    switching them off (or changing the window) left the old scene overlaying the
    sidebar and overview until a restart. A settings watcher now reloads or clears
    the scene immediately, and `loadBootScene` resets the banner summary too.
  - 「运行停止时播放脉冲」was coupled to 「高亮会话行」: with row highlighting off
    the mark was always null, so no running→stopped transition was ever seen.
    The pulse now tracks the real phase.
  - dead `overviewEnabled` key removed (it was normalised but never read; it was
    never exposed on the page).
- Regression tests for the scene setting: enable/disable, expired scene, and
  raising `sceneHours` must all take effect without a restart.

## [1.3.0] — 2026-11-23

- Fixed the 「未分组」 section still reordering on collapse/expand. A live DOM
  dump showed its header carries `data-row-key="workspace:"` (an EMPTY id), so
  the “has a workspace header” test passed while the id parse failed and the
  group fell back to counting rendered rows — `at` dropped to 0 when collapsed.
  Ungrouped headers (`workspace:`, `workspace:null`, missing) are now detected
  by `isUngroupedHeaderKey` and use the `null` aggregation.
- Added a last-known-activity memo per group: when a repaint cannot compute the
  key (collapsed rows, filtered model, model not ready) the previous value is
  reused instead of 0, so a workspace can never sink/jump on its own.
- Removed the temporary `debug:v1` diagnostic build.

## [1.2.8] — 2026-11-23

- Fixed the same collapse/expand reorder for the 「未分组」 section: it has no
  `workspace:` header, so its id was null and the aggregation lookup missed,
  falling back to the rendered rows again. Ungrouped Sessions now aggregate
  under a `null` key, and a layout that reports an id outside the workspace
  list is treated as ungrouped too.

## [1.2.7] — 2026-11-23

- Fixed workspace ordering flipping on collapse/expand: the per-workspace
  activity sort key, strongest state, and count were derived from the rendered
  Session rows, which unmount when a workspace is collapsed — the key fell to 0
  and the sidebar reordered (and the header badge disappeared). They are now
  aggregated from the model (`aggregateWorkspaces`) and never touch the DOM, so
  toggling a workspace only folds its rows. A DOM fallback remains for layouts
  whose workspace id cannot be read.
- Added an aggregation regression test (newest activity wins, strongest phase
  wins, unassigned Sessions excluded, same input → same order).

## [1.2.6] — 2026-11-14

- Fixed the two clear actions being conflated: clearing 「已完结」 via
  「清除状态修正」 now restores the plugin's automatic state (e.g. the previous
  cyan 已查看), while only 「清除状态标记」 performs the early-timeout backdoor
  and writes the settled plain style. Regression test distinguishes both.

## [1.2.5] — 2026-11-13

- HEX colour cells are now editable: a local draft keeps partial input, and the
  value commits on blur or Enter (invalid input reverts). Previously the
  controlled field was reset before six valid digits could be typed.
- 「已完成 · 已查看」 final colour set to `#00c8c8` (RGB 0,200,200), the
  user-confirmed cyan; default value, CSS token, overview bucket, docs and
  regression assertion updated together.
- Fixed: a settled (plain, no-highlight) Session marked 「已完成 · 未查看」 and
  then opened fell back to plain instead of 已查看. Viewing now clears the
  settled memory and records seen, with a regression test.

## [1.2.4] — 2026-11-13

- 「已完成 · 已查看」 final cyan set to `#23c5c5` (RGB 35,197,197), the exact
  midpoint between preview steps 4 (`#21baba`) and 5 (`#25d0d0`); G=B keeps the
  hue balanced blue/green. Default colour, CSS token, overview bucket, docs and
  default-colour regression test updated together.

## [1.2.3] — 2026-11-13

- 「已完成 · 已查看」 brightened two cyan scale steps: `#06b6d4` → `#22d3ee`
  → `#67e8f9` (cyan-300). The 状态配色 default value, CSS token, overview
  bucket, docs, and the default-colour regression test all move together.

## [1.2.2] — 2026-11-13

- 「已完成 · 已查看」 brightened one more step from `#0aa4c4` to cyan-500
  `#06b6d4`; the 状态配色 default value, CSS token, overview bucket, docs and
  the default-colour regression test all move together.

## [1.2.1] — 2026-11-13

- Fixed the mass loss of manual marks after a DSH restart: the override loader
  still whitelisted only `running`/`interrupted`, so `archived`/`review`/
  `waiting`/`unread`/`seen` marks looked applied in memory but were silently
  dropped on reload (a restart from the abnormal shutdown surfaced it). All
  seven phases now survive normalization; regression test added.
- 「已完成 · 已查看」 brightened from `#0891b2` to `#0aa4c4`.

## [1.2.0] — 2026-11-12

- Highlight-exit funnel finalised (user decision): AUTOMATIC final states
  (unread/seen/interrupted sticky, scene running/unread, idle seen backfill)
  no longer expire by last-activity time. The ONLY way a Session leaves the
  highlight system is the 「已完结」 funnel — mark it, then either let it
  expire `stickyHours` after the MARK moment or press 「清除状态标记」; both
  fall back to the plain style (settled memory). Automatic states still yield
  to contradictions (new activity, running, pending, unread, viewing).
- 「最终颜色保留时长」 config renamed to 「已完结保留时长」: it now measures
  from the mark moment. Tests updated to the funnel model.

## [1.1.2] — 2026-11-12

- Fixed the 清除标记状态 bounce-back: clearing (or timing out) an 「已完结」
  mark now writes a `settled` sticky, so the Session falls to the PLAIN style
  and STAYS plain instead of bouncing back to the emerald 已查看. A completion
  newer than the settled moment breaks the plain state (unread again) —
  matching the unified funnel: the only ways out of highlighting are marking
  已完结 and letting it time out, or pressing 清除状态标记.
- Renamed the menu item to 「清除状态标记」.
- 「待处理」 recolored back to `#eab308`; 「已完成 · 已查看」 deepened to
  `#0891b2` (swatch round A); English README colour table corrected.

## [1.1.1] — 2026-11-12

- Manual-mark expiry semantics finalised (方案③ + backdoor):
  - 「已完结」 expires `stickyHours` after it was MARKED (independent of
    activity), falling back to the automatic judgment;
  - the other six manual marks never time-expire;
  - AUTOMATIC final states (unread/seen/interrupted sticky) keep expiring
    `stickyHours` after last activity;
  - new right-click item 「清除标记状态」 = the early-timeout-clear backdoor,
    enabled only while the Session is marked 「已完结」 (greyed otherwise).
- 配色 config UI rebuilt as an aligned grid (选择器/状态/HEX/R/G/B columns)
  with a dedicated 「还原默认配色」 button; native colour popup kept.

## [1.1.0] — 2026-11-12

- New 「状态配色」 section on the plugin page: all seven state colours are
  configurable with a native colour picker, a HEX text field, and decimal
  R/G/B fields; defaults are the settled palette. Custom colours apply to the
  sidebar rows, workspace headers, and the overview (chips, group dots, row
  colours) through the shared `--bw-*` CSS variables.
- Fixed a v1.0.11 regression that made 「标记状态为」 silently useless on
  Sessions idle longer than `stickyHours`: the retention expiry had been
  applied to manual overrides too, instantly wiping any mark on an old
  Session. Manual pins are explicit human decisions — they are NOT
  time-expired; they only yield to contradictions (new activity, running,
  pending, unread, viewing for unread) or 「清除状态修正」. The automatic
  final states (unread/seen/interrupted) keep the `stickyHours` expiry.

## [1.0.11] — 2026-11-12

- 「待处理」 reverted to the original yellow `#eab308` (lemon `#facc15` was too
  light); 「待审核」 keeps the orange `#f97316`.
- 「已完成 · 已查看」 recolored to a deeper cyan `#0891b2` (user picked A from
  the swatch sheet); English README colour table fixed (it still showed
  `#10b981` from an earlier miss).
- 「已完结」 manual pins now expire after `stickyHours` like every other final
  state, falling back to the plain Session style; regression test added.

## [1.0.10] — 2026-11-12

- 「待审核」 recolored from amber `#f59e0b` to orange `#f97316` and 「待处理」
  from yellow `#eab308` to lemon `#facc15` (scheme A), pulling the two
  need-action states apart in hue and lightness while keeping the warm
  attention family. Sidebar CSS vars, overview buckets, and docs updated
  together.

## [1.0.9] — 2026-11-12

- 「已完成 · 已查看」 recolored to cyan-500 `#06b6d4` (user picked the
  recommended shade after trying `#00c8c8`), keeping the completion family on
  the same 500-weight palette as the other six states.

## [1.0.8] — 2026-11-12

- 「已完成 · 已查看」 recolored to cyan `#00c8c8` (user-selected from the
  #00ffff family) to stand apart from the bright-green unread state.
- Added an invalidation-matrix regression test: every manual phase (all seven)
  must yield to new activity, running, pending interactions, and unread —
  locking the 举一反三 audit into the suite.

## [1.0.7] — 2026-11-12

- Opening a Session now clears a manual 「已完成 · 未查看」 pin: viewing directly
  contradicts unread, so the row flips to the automatic 已查看 instead of the
  mark persisting forever. Other manual marks (执行中/已中断/已完结/…) still hold
  until new activity, running, pending, unread, or 清除状态修正.

## [1.0.6] — 2026-11-12

- Manual corrections became a unified ops feature: right-click any live
  Session → 「标记状态为」 submenu covering all seven states (待审核 / 待处理 /
  执行中 / 已中断 / 已完成·未查看 / 已完成·已查看 / 已完结), plus an always-visible
  「清除状态修正」 (disabled when no correction exists) that restores the plugin's
  own automatic judgment. Every menu entry carries a matching inline icon via
  the `contextMenu.icon` keyed slot.
- 「已完成 · 已查看」 toned down from emerald `#10b981` to a darker blue-green
  `#0d9488` to stay clearly distinct from the bright-green unread state.
- Fixed the trailing state word rendering the literal `undefined` for the
  archived state (`PHASE_LABELS` lacked the entry); a guard test now asserts
  every bucket has a label and every menu icon key exists.

## [1.0.5] — 2026-11-12

- Fixed the grey→green flip-back: the seen sticky is now recorded at the Host
  completion time (`max(updatedAt, lastTurnEndAt)`), so moving the selection to
  another Session no longer makes a just-viewed Session flip back to green
  unread when the client snapshot's updatedAt lags the Host turn-end.
- New state model for completions:
  - 「已完成 · 未查看」 stays bright green `#22c55e`;
  - 「已完成 · 已查看」 is now a near-green emerald `#10b981` instead of grey,
    keeping the completion family visually together;
  - new manual-only state 「已完结」 (grey `#94a3b8`, same muted look as the
    old grey seen): right-click a Session → 「标记会话为已完结」. New activity,
    running, pending, or unread auto-clears it like other manual corrections.
- Overview buckets, priority order, and workspace-header aggregation include
  「已完结」 at the lowest priority.

## [1.0.4] — 2026-11-11

- Fixed a false grey “已完成 · 已查看” on a freshly completed Session: seen
  evidence (a sticky `seen` or a scene `seenAt`) recorded for a PREVIOUS turn
  no longer swallows a NEW completion. The resolver now compares read evidence
  against the Host `lastTurnEndAt`; a completion newer than every read record
  shows green “已完成 · 未查看” until the row is selected or re-read.
- One-time sticky rebuild (`seenEpoch`): `seen` records written before this fix
  are dropped on first load, so Sessions already mislabelled grey turn green;
  genuinely viewed Sessions recover grey via the idle backfill or the next
  selection.

## [1.0.3] — 2026-11-10

- Renamed the package to `dsh-fans-session-monitor`; the display name is now
  **fans会话状态监测总览**. The client bundle registration id and the
  config-page key follow the new name, while the `localStorage` keys, slot ids
  and DOM attributes are unchanged — saved settings, sticky colours and manual
  overrides carry over.
- Installed from a packed tarball (`file:`) instead of a link to the source
  directory.

---

## [1.0.2] — 2026-11-08

- Fixed the stale `session.running` false positive: an idle Session that still
  had its list-level `running` flag set no longer showed blue “执行中”.
  Running now requires Host Agent `running`, explicit live
  `sessionStatus.running` with an available Agent, or the selected row's own
  `data-state="ongoing"`.
- Host `turnStateOf` now distinguishes settled turns from failures:
  `interrupted`, `aborted` (including a user stop), `blocked`, `error`, and
  `max-tokens` are interrupted; `completed` and `forked` are settled
  completions.
- A completed turn wins over a stale shutdown-scene `running`, so it shows
  green unread instead of red; selecting it promotes it to grey seen.
- Unread sticky state is no longer silently promoted to seen on the next paint;
  only selecting the row or a recorded `seenAt` does that.
- Host interrupted evidence now wins even when the live status also reports
  completion-unread.
- A selected row's stale scene `running` no longer paints the open conversation
  red.

## [1.0.1] — 2026-11-08

- Fixed a false “已中断” on a Session that was actually running: the client now
  prefers `session.running` (and Host runtime `running`) before the shutdown
  scene, and a scene `running` entry no longer paints red without positive
  current-turn evidence.
- Restored the `stickyHours` expiry for idle final states: old “已完成 ·
  已查看” rows lose the grey frame/bold title and are excluded from the
  six-state bucket/count after the retention window.
- Added regression tests for old idle/unread Sessions and the running-vs-scene
  precedence.

## [1.0.0] — 2026-11-07

- Merged `dsh-plugin-busy-workspace` (sidebar ordering/highlight/selection) and
  `dsh-session-overview` (six-bucket overview) into one plugin:
  **fans工作区会话状态监测** / `dsh-plugin-session-monitor`.
- One shared status resolver, sticky final-state store, and manual-correction
  store for both the sidebar and overview.
- Removed the elapsed-time “interrupted” heuristic. A running Session remains
  running regardless of how long it has been quiet.
- Added a token-gated Host runtime route for boot time and last-turn metadata;
  an open turn across a Host restart can be classified as interrupted from
  positive evidence.
- Added a neutral “长时间无输出” hint that never changes the running state.
- Added manual correction actions (`标记为已中断`, `恢复为执行中`,
  `清除状态修正`) backed by one shared override store.
- Migrated A/C settings, sticky state, and scene into the new keys.
- Restored the final-state expiry for idle “seen” Sessions: after
  `stickyHours`, old Sessions no longer receive a grey frame, bold title, or
  six-state bucket; only Sessions inside the retention window are highlighted.
- Configuration page merged; only `保存配置` and `恢复默认` actions.
- The recycle-bin plugin `dsh-plugin-session-recycle` remains independent and
  unchanged.
