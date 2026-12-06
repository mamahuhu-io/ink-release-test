---
type: ADR
id: "0215"
title: "Separate untitled drafts from file-backed documents"
status: active
date: 2026-10-31
---

## Context

Ordinary creation currently persists an untitled Markdown file before opening its tab. This requires a directory and creates permanent files for temporary writing. Tabs, pending saves and restored sessions use paths as identity. ADR-0184's localStorage recovery journal protects pending source for existing paths; it does not provide pathless documents.

The owner authorized the untitled-draft plan and its next implementation stage. This ADR records the contract for phased implementation. Stage 1 implements the separate model and native storage foundation; tab-controller integration, renderer IPC, attachment staging and first-save/close UX are pending. Ordinary creation still uses the existing file-backed flow. Existing ADRs remain unchanged. Where implemented, this extends ADR-0184 and supersedes the assumption that every open document has a file path or can close by flushing file saves alone.

## Decision

### Creation entry points

- Menu New Document, Cmd/Ctrl+N, the tab-bar plus, document-list/empty-editor creation and the sidebar's generic plus create a draft. Selecting a folder does not silently change the generic plus into file creation; it supplies only a suggested first-save directory.
- Quick Open's named creation creates a draft carrying a suggested name and the current named-creation content. A title without an explicit destination is not consent to create a file.
- Explicit Create in this folder commands/context menus retain immediate exclusive file creation. Wikilink creation retains its resolved target; when a draft has no authorized, unambiguous destination, require destination selection before creating a linked file.
- The welcome screen must expose ordinary draft creation without requiring folder selection. Preserve its existing file/folder actions.
- Saved files retain automatic saving. First-save name suggestions never enable H1-driven renaming of saved files.

### Identity and ownership

Introduce a stable opaque document ID, generated independently of content and paths. The open-document model is a discriminated draft/file state; draft state has no file path, file state has a canonical authorized path. FileEntry remains an indexed-file model and must not become a fake draft entry. A session stores document references, distinguishing draft IDs from real file paths; existing path-only sessions remain readable.

Editor buffers, pending revisions and tab activation use document identity. First save preserves the tab's ID, content, selection and undo history where supported. Path-bound integrations receive only actual file references, never draft IDs or a synthetic URI. A native ownership record permits one editing window per draft; opening a live-owned draft focuses its owner rather than starting a competing writer. Startup may reclaim ownership only after confirming the old owner is no longer live. Existing handling of multiple windows for real files remains a separate concern.

### Native local draft storage

Use Tauri's application data directory, with an application-owned `document-drafts/v1/<opaque-id>/` namespace containing Markdown source, versioned metadata and attachments. No dependency is required by this decision. IPC accepts validated draft IDs and content/revisions; it does not accept arbitrary draft-storage paths. Reject traversal and symlink escapes, including attachment names. App storage access grants no user-directory read or write authority.

Persist monotonically increasing revisions through temporary writes and safe replacement. A revision's manifest references its source and attachment set, so interrupted updates do not silently combine unrelated versions. Keep the previous valid revision until replacement is confirmed. Recovery can select the latest validated committed revision; corrupt records are reported and retained for manual recovery rather than interpreted as empty content.

Serialize edit changes into short-delay backups and flush on navigation and orderly exit. A successful backup means locally recoverable, not saved to a user-selected file. Keep errors visible; storage failure does not discard memory buffers or disable explicit Save. Forced termination only preserves the latest successfully committed backup, not every keystroke.

### First save and attachments

The original tab remains a draft until destination authorization, complete source serialization and required writes succeed. The native picker owns overwrite consent, but the write boundary must also detect changes since confirmation and refuse stale replacement. New files use exclusive creation. Existing-target replacement needs a safe staging/replacement protocol that preserves the original on failure; lack of a safe protocol blocks replacement rather than allowing truncation.

Stage referenced attachments with collision-safe names, then write Markdown referring to their final names. This is a recoverable multi-file operation, not an atomic filesystem transaction. Record partial completion, retain the full draft, and clean only files proven to belong to that operation and unreferenced elsewhere. Never delete pre-existing targets during rollback. After successful binding, clear only the saved revision; edits made during saving remain pending and recoverable.

Draft-relative links have no implicit user-directory base. A suggested directory may support read-only resolution only under existing grants. Saving or pasting attachments does not broaden AI/MCP scope. Disable file-only actions until a real file exists; drafts stay outside directory indexing, Git changes and AutoGit.

### Close, quit and recovery

Use one lifecycle coordinator for tab close, window close and application quit. Empty means no meaningful serialized content and no referenced attachments. Empty drafts close without a prompt. Other drafts offer Save, Don't Save and Cancel. Cancelling a picker or failing to save cancels closing. Native multi-window quit acknowledgements remain request-scoped; every affected window must finish or cancel before destruction. Already saved documents do not roll back when a later draft cancels exit.

Don't Save records a durable discard marker before acknowledging closure, then garbage-collects only that draft's unreferenced data. If recording the marker fails, report the error and keep the draft open. Recovery ignores discarded drafts even if cleanup was interrupted. Saved/bound records likewise prevent recovery of a stale duplicate after successful binding. No automatic time-based expiry deletes unsaved drafts.

On startup restore draft identities independently of selected folders, with visible recovery feedback and no duplicates. Do not create user-directory files as a side effect of draft recovery. Continue existing-file recovery as explicit copies rather than overwriting originals.

### Compatibility and migration

Keep existing user Markdown and existing untitled files unchanged. Do not reinterpret them as drafts or rename them. Read legacy path-only sessions and retain the localStorage pending-source journal with its existing authorization and matching-content cleanup rules. The new draft namespace does not enumerate, consume or clear that journal. Any future journal migration requires a separate verified copy-before-delete step.

Record format versions; unsupported future versions fail visibly and retain bytes. Rollback to an older application must include draft export/recovery access before disabling the new writer. Do not delete draft storage as part of code rollback. The app-data store is local but not claimed to be encrypted.

## Alternatives

- Keep immediate file creation everywhere: smallest implementation, but does not solve temporary-writing clutter or pathless startup.
- Keep all drafts only in memory: simple identity change but insufficient interrupted-session protection.
- Reuse fake paths or existing localStorage records as authoritative documents: spreads path exceptions into permissions and file integrations, and confuses a recovery journal with primary draft storage.
- Make all creation pathless: loses useful explicit-directory and linked-target semantics.

## Consequences

This is a document lifecycle change across tab identity, save coordination, session restoration, attachments and exit. It must not ship as a new-file callback change alone. No new dependency is selected. Supported editing modes require explicit testing rather than an assumption that pathless input is universally supported.

Before source edits, retain exact source hashes/bytes and complete expected local analyzer results for each touched path. Added targets require their own baseline. Existing diagnostics are not waived by this design. Implement with regression-first tests and native mouse/shortcut, picker, restart and multi-window QA. New UI text requires all configured translations plus manual be-Latn review.

Keep `note_created` tied to successful real-file creation, emitting once for a successful first save or explicit file creation. Draft creation/save/discard events carry only safe source/result metadata, never text or paths. A saved draft can produce its draft-transition event and one file-created event, without counting repeated Save requests as new files.
