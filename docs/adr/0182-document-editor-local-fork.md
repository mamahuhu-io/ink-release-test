---
type: ADR
id: "0182"
title: "Local-first Markdown document editor fork"
status: active
date: 2026-09-20
---

## Context

The owner requests a document-focused editor, retaining the existing rich/source
editor, complete Git workflows and AI integrations, with multiple document tabs.
Documents must remain standard Markdown rather than knowledge-graph entities.
The fork stays in the current directory and uses only a local Git repository
until the owner supplies a remote.

## Decision

**Evolve the existing application in a local fork, replacing knowledge-oriented
product surfaces with file/folder navigation and persistent document tabs.**

The existing save coordinator and tab controller remain the sole buffer owners.
Opening, switching and closing documents cross the existing save boundary; a
failed save must retain the buffer. Session storage contains paths and active-tab
selection, never document contents. UI preferences stay outside Markdown files.

New documents do not contain generated YAML, type or relationship metadata.
Opening an existing folder must not seed configuration or migrate user content.
Existing YAML is user data and is preserved. Unsupported legacy sheet/wikilink/
embedded-app documents use source editing, including its normal flush boundary.
AI reads complete Markdown source and is instructed to use standard links.

Knowledge commands are excluded at the command-dispatch boundary as well as in
the visible palette. Git and AI capabilities remain optional, not prerequisites
for opening and editing an ordinary folder.

## Options considered

- Existing-source fork (chosen): preserves the tested editor, Git and AI code;
  requires careful removal of cross-cutting knowledge assumptions.
- New application: cleaner initial model but duplicates mature save, conflict,
  editor and AI integration logic and creates greater regression risk.
- Cosmetic hiding only: insufficient because metadata writes and command routes
  could still change user documents.

## Consequences

Legacy internal types and adapters can remain temporarily for compatibility and
focused testing; this is not a second user-facing product mode. Their eventual
removal follows dependency cleanup, not deletion of users' existing files.

This decision supersedes knowledge-first product/storage conventions only for
this fork. Existing ADRs remain unchanged as upstream historical evidence.
No upstream updater/release configuration is approved for shipping this fork.

Release requires full regression, localization, native interaction and analyzer
checks. The temporary owner-approved analyzer exception is recorded separately
in `docs/LOCAL-EDITOR-MIGRATION.md`; it does not turn unavailable checks into passes.
