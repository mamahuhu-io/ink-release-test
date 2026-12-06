# ADR-0186: Owned Git synchronization process lifecycle

Date: 2026-09-23
Status: accepted for local implementation
Supersedes: the Git-task portion of ADR-0183's application exit boundary

## Context

macOS recorded Ink as `exited-with-subordinates` after its main and WebKit
processes exited. Git pull, fetch and SSH survived. Document-save acknowledgement
alone therefore did not establish safe application exit.

## Decision

- On macOS, install the missing `applicationShouldTerminate:` delegate method.
  Native Quit first returns cancellation and queues Tauri exit coordination; only
  an approved final exit may terminate. This preserves the existing Tao delegate
  and covers AppKit menu, keyboard, and Dock termination requests.
- Register synchronization tasks in a native coordinator. Reject new network
  work while quitting. A cancelled quit does not revive previously cancelled tasks.
- Run unattended fetch/push/ls-remote in isolated owned process groups, capture
  output in temporary files, and apply cancellation and timeouts. Terminate only
  the owned group and reap its leader before releasing the task registration.
- Unix sends TERM then KILL. macOS group liveness is checked when EPERM can mean
  only zombies remain. Cleanup failure retains the task and prevents successful exit.
- Split pull into fetch and merge. Fetch uses a unique temporary ref so concurrent
  status fetches cannot replace the commit being merged. Delete the ref afterward.
  Preserve pull.ff and pull.autostash overrides and the existing merge strategy.
- Shutdown and the transition into merge share one lock. Cancel network work,
  but never signal a merge already modifying the worktree.
- After document acknowledgements, wait up to ten seconds for tasks to finish.
  If tasks remain, cancel quitting and report through the existing save-error
  surface. Do not force-kill a merge.
- Quit acknowledgements carry a request ID. Repeated quit requests are coalesced;
  replies from cancelled attempts cannot approve a later exit.
- Frontend sync triggers pause during quitting and resume on cancellation.
  Diagnostics contain trigger source, task ID, phase and duration, not paths,
  remote URLs, note content or credentials.

## Consequences

Network deadlines default to 120 seconds. `INK_GIT_NETWORK_TIMEOUT_SECONDS`
accepts 1–3600 seconds; invalid values use the default. A cancelled push can have
an uncertain remote result; refresh status before retrying. Clone/setup and
externally owned AI/MCP clients are outside this repair. Windows uses taskkill
for owned trees and still requires platform validation. The startup SVG and
dynamic Dock icon implementation are unchanged by this repair.
