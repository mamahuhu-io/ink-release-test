---
type: ADR
id: "0211"
title: "Separate current document navigation from retained metadata queries"
status: active
date: 2026-10-29
---

## Context

The local document editor retains readers for user Markdown/YAML and shared metadata queries. Reusing their union type for app navigation incorrectly permits retired Inbox, type, entity and saved-view destinations. File moves and folder operations also retained obsolete entity-selection updates.

## Decision

Use `DocumentNavigationSelection` for current folder and All/Changes/History routes; use `MetadataQuerySelection` only for retained query/read models. Remove unused Inbox UI preferences and dedicated archive writers while preserving user metadata readers and generic source/frontmatter operations.

## Options considered

- Separate route and read-model contracts (chosen): prevents retired destinations from re-entering the current app through a shared type.
- Keep one broad union: leaves unsupported navigation states expressible.
- Delete all metadata readers: risks changing existing documents and exceeds UI retirement scope.

## Consequences

Current navigation producers and callbacks accept the narrow route type. File/tab rename and move ownership remains with document actions. Current `allNotes` column preferences remain supported; preference persistence projects known current fields. Historical query fixtures remain valid read-model tests. Source, attachment and relationship formats are not migrated. Window state reads/writes only explicitly logical frames; OS DPI conversion and screen fitting remain independent.
