---
type: ADR
id: "0189"
title: "Document-oriented system menus and shared capability state"
status: active
date: 2026-09-23
---

## Context

The document fork uses files, a unified tree and document tabs, while its inherited
system menus still expose Note/Vault categories and three knowledge-app layouts.
Native menu lookup only visits immediate children, so the old state updater did
not find actions inside submenus. Desktop HTML menus also ignored disabled state.

## Decision

Keep the shared command manifest authoritative for File, Edit, Paragraph, Format,
View, Git and Help. Window and application menus retain native platform behavior.
Reuse existing document IO and Git handlers. Source/outline/history/AI/tree are
individual view actions. The command palette moves to Cmd/Ctrl+Shift+P; Cmd/Ctrl+K
belongs to links, and Cmd/Ctrl+1–6 selects heading levels in the rich editor.

The editor registers an explicit command ref and publishes capabilities through
props. It remains the owner of editor selection and content. The app projects
those capabilities and its navigation/Git/AI state into one localized menu
snapshot. Native `update_menu_state` and desktop dropdowns consume that snapshot;
Rust traverses menu descendants before updating labels, enabled and checked state.
No new content buffer, storage schema, dependency or unrestricted command bus is
introduced. Frontend menu focus restoration preserves the original input/editor
selection before dispatch. macOS keeps native clipboard items.

## Consequences

Unavailable formatting stays disabled for source/binary/deleted previews. Native
menus follow the UI language without rebuilding the entire macOS menu bar.
Inline styling uses BlockNote/ProseMirror transactions, and links use a shadcn
dialog bound to the captured selection; a changed document invalidates that target.
Git and AI remain optional. Release readiness and temporary analyzer limitations
are tracked in `docs/DOCUMENT-MENU-IMPLEMENTATION.md`.
