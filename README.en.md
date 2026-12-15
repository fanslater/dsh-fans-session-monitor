**English** | [简体中文](./README.md)

# fans Session Monitor Overview

Merges the previous two fans plugins into one:

- **fans Workspace Session Order & Highlight** — sidebar ordering, seven-state highlighting, selection frame;
- **fans Session Overview** — cross-workspace buckets, counts, filters, click-to-open, shutdown scene.

The sidebar and overview share one status resolver, final-state cache (sticky), manual-correction store (override), configuration page, and scene policy, so the same Session cannot show two different states in the two views.

## Features

### Sidebar

- order workspaces by their newest Session activity;
- seven states: review, waiting, running, interrupted, completed unread, completed seen, archived (concluded);
- 3px state bar, tinted background, inset ring, title mix, trailing state word;
- while a workspace is collapsed and still holds an active-state session, its header shows a tint, bar and a counting badge `<state> × N` (for example `completed unread × 2`; a lone session still reads `review × 1`, so it cannot be mistaken for the workspace's own state); expanding restores the original look;
- current selection: a 3px violet frame with a 12% violet fill, and the **row title and trailing state word use the same colour**; both the colour and the border width are configurable (violet / 3px by default);
- one subtle ring pulse when a run stops (coloured after the target state; the pulse itself does not touch the row background or title colour).

### Overview

- seven buckets with counts and filters;
- click a Session to open it;
- shutdown scene for previous review/waiting/running/unread states;
- configurable scene lifetime;
- Sessions are never dropped from the buckets by elapsed time; leaving the
  highlight system goes through the archived funnel (see Expiry).

## Seven states

| State | Colour | Trigger |
|---|---|---|
| **Review** | `#f97316` | `pendingInteraction.kind = approval / plan-review`, or a scene entry waiting for approval/plan confirmation |
| **Waiting** | `#eab308` | `pendingInteraction.kind = question`, or a scene entry waiting for your answer |
| **Running** | `#3b82f6` | Host Agent is running; or `sessionStatus.running=true` with a live Agent; or the selected row's DOM `data-state="ongoing"` |
| **Interrupted** | `#ef4444` | Host `turn/end` is `interrupted`, `aborted` (including a user stop), `blocked`, `error`, or `max-tokens`; an open turn across a Host restart; a non-selected scene `running` without Host completed evidence; or a manual mark |
| **Completed · unread** | `#00c8c8` | DSH `completionUnread`; Host `completed / forked` without seen evidence; scene unread; sticky unread persists until selected/read |
| **Completed · seen** | `#22c55e` | the Session was selected, or a scene/sticky `seenAt` record exists |
| **Archived (concluded)** | `#94a3b8` | **manual only**: right-click → 「标记状态为 → 已完结」; expires `stickyHours` after the MARK moment, or via 「清除状态标记」; new activity, running, pending, or unread also clears it |

Elapsed time is never used to infer interruption. Long-running work only adds `running · N minutes without output`.

### Priority

```text
review > waiting > running > interrupted > unread > seen > archived
```

### Leaving the highlight system

- no state expires by elapsed time on its own;
- the only exit is the archived funnel: right-click → 「标记状态为 → 已完结」, then either
  let it expire `stickyHours` after the MARK moment, or press 「清除状态标记」 at once;
- after leaving, the row falls back to the plain style and STAYS plain (a `settled`
  record) until the Session produces a new real event (a new completed or interrupted
  turn, or new activity);
- automatic states still yield to contradictions: new activity, running, pending, unread;
- turning off `stickyColors` shows live states only.

## Configuration

Registered only at `plugins.bundle.config`, never in DSH Settings. The only actions are:

```text
[Save configuration] [Restore defaults]
```

| Option | Default | Meaning |
|---|---:|---|
| Enable sidebar state highlighting | on | off stops ordering, tinting and state words in the sidebar; the overview is unaffected |
| Order workspaces by last activity | on | off keeps the official order |
| Highlight Session rows | on | bar, tint, ring, title colour, trailing state word |
| Highlight workspace headers | on | applies tint, bar and badge to the header ONLY while the workspace is collapsed; expanded headers stay as DSH renders them |
| Intensity | `0.6` | `0–1`, controls tint/ring strength |
| Show “completed · seen” | on | hides seen rows in both views when off |
| Show workspace name | on | second line includes workspace name |
| Compact mode | off | lower row height and hide second line |
| Keep final state colours | on | interrupted/unread/seen survive refresh |
| Archived retention | `24` h | `1–720`, measured from the moment 「已完结」 was marked |
| Quiet-run hint | `30` min | `0–1440`; hint only, never changes running, 0 disables |
| Settle pulse | on | when an automatic run leaves running for one of the seven states (not interrupted, not a manual mark; requires Highlight Session rows), pulses the ring once in the target state colour; the pulse itself does not touch the background or text |
| Restore shutdown scene | on | restores review/waiting/running/unread |
| Scene lifetime | `72` h | `1–720` |
| State colours | seven defaults | picker / HEX / decimal RGB; 「还原默认配色」 resets this block's seven colours plus the selection colour (the border width is kept) |
| Selection colour | `#a425f8` | picker / HEX / RGB; applies to the frame, the tint, the row title and the trailing state word |
| Selection border width | `3` px | `1–6`; the row padding compensates so text never shifts |

## Shared consistency

- both views call the same `resolveStatus()`;
- both use the same sticky, override, scene, and Host runtime;
- the selected row's DOM `data-state` is the direct renderer fact for the current Session;
- the sidebar shows all Session rows; the overview only shows seven-state Sessions and skips `bucket = null`;
- that is a display-set difference, not two states for one Session.

## Data migration

On first load the plugin reads and merges:

- `dsh-plugin-busy-workspace:settings:v2`
- `dsh-plugin-busy-workspace:state:v2`
- `dsh-session-overview.settings`
- `dsh-session-overview.scene.v1`

New keys:

- `dsh-plugin-session-monitor:settings:v1`
- `dsh-plugin-session-monitor:state:v1`
- `dsh-plugin-session-monitor:overrides:v1`

Old keys are kept for one release. Legacy A sticky `interrupted` records produced by the removed timeout heuristic are discarded.

## Relationship with the recycle-bin plugin

The recycle bin remains independent: **fans Session Recycle Bin**
(`dsh-fans-session-recycle`). This plugin contains no recycle-bin code, options, or
Host route. After a permanent delete, B emits `dsh-busy-workspace:purged` and this plugin
clears the matching sticky/override/scene record.

## Manual status correction

Right-click any Session row in the sidebar to open the context menu registered by this
plugin:

| Menu item | Shown when | Effect |
|---|---|---|
| 「标记状态为」 submenu | any visible Session | covers all seven states; choosing one writes that correction |
| Clear status correction | the Session has a correction (greyed otherwise) | removes the manual mark, back to automatic resolution |
| Clear status mark | the Session is marked 「已完结」 (greyed otherwise) | the early-timeout backdoor: drops the grey box and falls back to the plain style |

Corrections are stored in the shared override store
(`dsh-plugin-session-monitor:overrides:v1`) and apply to both the sidebar and the
overview; a corrected row reads `手动标记为…`.

A manual mark and the automatic state **override each other — whoever happened later
wins**. The mark records a snapshot of the automatic state at mark time (running,
pending kind, unread) plus the last activity time, and the automatic side only takes
over again when that snapshot actually **changes**:

- the Session produced new activity (last activity newer than the mark's basis time);
- a run started or ended;
- a pending approval / question appeared, changed kind, or was resolved;
- a new completion-unread appeared (opening the Session, which clears unread, does
  **not** wipe other marks);
- a correction of 「已完成 · 未查看」 is cleared by opening that Session (viewing it);
- a correction of 「已完结」 reaches `stickyHours` counted from the mark moment.

## Known limits

- Host runtime covers live Sessions only; a non-selected inactive Session can still use
  the scene `running` fallback;
- a Host `completed` Session without `seenAt` evidence is shown as unread to avoid
  calling a just-finished Session seen; an older already-read Session could turn cyan
  (unread) again after a new completion is judged unread;
- review/waiting distinction depends on `pendingInteraction.kind`; a selected warning row
  without a kind falls back to review;
- manual correction covers all seven states from the sidebar row context menu, plus
  「清除状态修正」 and the 「清除状态标记」 backdoor.

## Verification

```bash
node --check lib/client.js
node --check lib/index.js
node test/run.mjs
```

## States and visuals

The four example images and the per-state rules live in
[docs/state-guide/README.zh.md](docs/state-guide/README.zh.md). That guide is written in
Chinese; the four images are language-neutral and their colours match the table in
[Seven states](#seven-states) above.

## Host version compatibility

Works with both DSH `0.2.x` and `0.3.x` by **feature detection**, never by comparing
version numbers, so both behave identically:

- **Session status table** — `0.2.x` hangs it off `uiSession.sessionStatus`; `0.3.x`
  splits it into a standalone service of the same dotted name. Both locations are
  probed and the first usable one (having `getSnapshot` or `subscribe`) wins. The
  `0.3.x` context is an access proxy that throws when reading a property that was not
  injected, and that read is guarded in place.
- **Session event sequence** — `0.2.x` exposes a `session.log` array; `0.3.x` uses an
  event-stream interface whose `snapshotEvents()` returns the same
  `{type, seq, time, data}` entries, so one parser serves both.
- **Host-side session lookup** — when `sessions.get(id)` yields no Session the Host
  falls back to `agents.get(id).session`. This only runs after the first path fails,
  so `0.2.x` behaviour is unchanged.
- Every probe is wrapped for failures: a missing or throwing interface degrades to
  "no such evidence" and the plugin keeps working instead of crashing.
