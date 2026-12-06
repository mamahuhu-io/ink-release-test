# ADR-0184: Cross-folder document tabs and recovery copies

Date: 2026-09-21
Status: accepted for the local document-editor migration

## Context

The owner approved cross-folder tabs, retention of existing editing capabilities,
and recovery after an interrupted session. This supersedes ADR-0183's single-folder
restriction and ADR-0182's forced source-only treatment of supported embedded content.

## Decision

- Reuse the existing tab controller, save coordinator, registered filesystem boundary,
  and workspace provenance internally. Register external folders without selecting
  them or clearing existing tabs. Only the current folder and explicitly opened
  session roots enter the document graph; unrelated recent folders remain excluded.
- Keep file navigation rooted in the chosen folder. Git surface selection follows
  the active document's owning root. AI receives the active document root explicitly.
- Restore paths from the existing session record and resolve external entries before
  their background scan completes. Persist explicit session roots separately and
  require them to remain registered and available.
- Preserve the existing rich, source, sheet, HTML and whiteboard editors. Literal
  brackets and supported blocks do not force the entire document into source mode.
  Knowledge organization remains removed from the active UI.
- Persist pending source snapshots in application localStorage, outside user folders.
  This is a recovery journal, not the authoritative document store. Successful saves
  clear only a matching snapshot, so an older asynchronous save cannot delete newer
  edits. Storage failures are visible to the user and do not prevent ordinary saves.
- At startup compare snapshots with disk. Identical saved content needs no recovery.
  Remaining snapshots require an explicit Recover copies action; create separate
  uniquely named files through exclusive creation. Never overwrite originals, and
  retain snapshots after failed writes. Cancelling keeps them for a later launch.

## Consequences

No dependency is added. Local recovery is limited by application storage quota and
captures edits delivered through the editor change pipeline; it is not a guarantee
against hardware loss or keystrokes interrupted before serialization. Recovery
copies may be ordinary Git changes but are never committed or pushed automatically
by the recovery action. Existing Git preferences continue to govern AutoGit.

Local-only authorization and the time-limited analyzer/localization exceptions are
recorded in LOCAL-EDITOR-MIGRATION.md. They do not authorize an unverified release.
