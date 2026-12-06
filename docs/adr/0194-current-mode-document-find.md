---
type: ADR
id: "0194"
title: "Current-mode document find with transient editor decorations"
status: proposed
date: 2026-09-28
---

## Context

Current-note find previously forced Markdown notes into CodeMirror source mode and used the current selection as its only visual result indicator. That changes the reading layout, includes hidden Markdown metadata in matches, and does not reliably highlight matches while the search field owns focus.

## Decision

Use one search bar and session model with separate CodeMirror and ProseMirror adapters. Find stays in the current mode for Markdown documents; text files retain source search. Standalone HTML/sheets retain their existing source fallback until their own rendered search semantics are implemented.

- `EditorFindBar` and `EditorFindControls` own shared localized controls; `useEditorFindController` owns query, options, navigation and transient state.
- `editorFindSession` preserves query/options across explicit mode changes without mutating React props. It remains local to the active document request; it is never persisted or sent to telemetry.
- The rich adapter searches contiguous text runs within text blocks, including formatting marks, normal link labels, tables and code. It caches runs by immutable ProseMirror document identity and compiles the query once per scan. Block and atomic-node boundaries do not fabricate adjacent text matches. Hidden URLs, frontmatter, formula attributes, diagram internals and custom atomic inline content are outside this scope.
- CodeMirror and ProseMirror decorations render all matches and a separately outlined current match. Search does not add formatting marks, change Markdown, create undo entries, or trigger content saves. Printing hides the decoration styling.
- Navigation temporarily expands collapsed ancestors of the current result; closing or leaving rich search restores those folds. Search does not move the rich-text caret or steal input focus.
- Rich search offers an explicit localized “Replace in source” action. Source mode continues supporting plain/regex replacement through existing safe matching and CodeMirror transactions.

## Alternatives

Continuing automatic source switching preserves the old implementation but disrupts reading. Rewriting rendered DOM or applying permanent highlight marks risks editor reconciliation and persisted content. Implementing rich replacement in the first release would require separate rules for preserving formatting and atomic content.

## Consequences

No new dependency or storage format is introduced. The shared adapter is the boundary for future rendered surfaces; source offsets are never reused as rich-text positions. Rich replacement and searches inside custom rendered/atomic nodes remain separate future work. The ADR remains proposed until the approved local-only implementation passes release gates.
