# Changelog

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
