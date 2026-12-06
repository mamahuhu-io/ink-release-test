---
type: ADR
id: "0188"
title: "Single-row document navigation and editor-owned actions"
status: active
date: 2026-09-23
---

## Context

Ink's document edition repeated file identity in tabs and a 52px breadcrumb row.
File operations competed with mode and panel controls. The owner approved a
content-first direction retaining multiple documents, Git and AI, and requested
local implementation without pushing.

## Decision

Use one 40px row with scrollable tabs, new-document control, a window-drag area,
and fixed mode/panel/document menus. Tabs own file identity and indicate unsaved
changes. Equal filenames display the shortest distinguishing parent suffix.

`DocumentChrome` shares only a DOM destination. `DocumentActionPortal` places
editor-owned controls into that destination; source/diff/content/save state stays
in the existing editor controllers. Missing destination during mount produces no
second toolbar. Standalone editor windows get a compact inline action row.
Binary preview actions use the same destination and offer no rich-text switch.

File menus target the clicked tab or active document explicitly. Rename reuses
the shared dialog, previews a proposed title-derived filename, and preserves
failed input. Every open buffer is flushed before manual rename because the
rename pipeline reloads other documents whose links may have changed. A failed
flush prevents the rename. No new document buffer, global event bus, dependency,
or Markdown metadata is introduced.

## Alternatives

- Retain a compressed second toolbar: simpler but still repeats file identity.
- Lift all editor state into App: broadens ownership and creates synchronization
  risks solely to position buttons.
- DOM selectors/global commands for toolbar actions: implicit lifetime and target
  coupling makes background-tab operations harder to reason about.

## Consequences

The obsolete breadcrumb component and its implementation-specific tests are
removed. Core behavior is covered by document-menu, rename, editor integration,
and browser tests. Layout uses editor-width container queries; panel controls
remain in the document menu when the dedicated panel button is hidden. Existing
save, Git, AI, export and conflict boundaries remain authoritative.

Analyzer/manual-localization exceptions and local verification are recorded in
`docs/DOCUMENT-CHROME-IMPLEMENTATION.md`; this ADR does not authorize release or
remote push.
