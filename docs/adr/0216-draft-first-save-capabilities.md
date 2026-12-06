---
type: ADR
id: "0216"
title: "Retain editor identity through first save with native file capabilities"
status: active
date: 2026-11-01
---

## Context

[ADR-0215](0215-untitled-document-drafts.md) defines the draft lifecycle. First save must preserve the current editor, undo history and input arriving while the native picker or disk operation is running. Existing path-keyed editor tabs cannot provide that transition without remounting or introducing two writers. Picking a file also must not grant arbitrary access to its directory.

## Decision

**Keep the same managed document ID and editor instance when a draft becomes a file. Native code owns a window-scoped capability containing the authorized destination, expected bytes and revision; later writes use that capability.**

First save prepares a destination snapshot, obtains explicit replacement confirmation, exports only owned staged attachments, publishes complete source bytes, and verifies the native draft revision before retiring its recovery entry. Renderer edits have a separate local revision: acknowledgment of the captured revision leaves newer edits pending.

The native save journal retains the destination and published source so a partial save can be retried. Replacements retain the confirmed original in application data; publication uses an exclusive temporary file and preserves the moved original if rollback cannot restore it. Attachment copies use collision-safe names and a per-draft export journal; originals are retained for retry. Markdown syntax destinations are rewritten without reserializing YAML or code examples.

## Options considered

- **Retain managed editor and native capability** (chosen): stable identity and one writer; requires a transitional session adapter.
- Reopen the saved path as a legacy editor: simpler path integration, but loses undo state and can discard concurrent input.
- Grant directory access after picking a file: simplifies attachment APIs, but unnecessarily broadens authority.

## Consequences

Managed file entries participate in session persistence and sidebar selection while retaining their editor. File-only tools remain conservative until the integration phase. Drafts never become synthetic file-index entries.

Replacement requires several filesystem operations; it is not an atomic transaction spanning document, attachments and draft metadata. Failures retain recovery bytes and may leave exported attachments or a published file, with journal-assisted retry. Unix parent directories are synced; Windows directory durability and native UI behavior still require platform QA. Close/discard decisions and complete restart reconciliation belong to the next phase. Revisit this boundary if legacy and managed writers are consolidated.
