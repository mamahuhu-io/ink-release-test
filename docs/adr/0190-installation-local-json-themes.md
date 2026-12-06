---
type: ADR
id: "0190"
title: "Installation-local structured JSON themes"
status: active
date: 2026-09-23
supersedes: "0081"
---

## Context

The owner requests custom Ink themes without Typora compatibility. ADR-0081's
semantic light/dark CSS contract remains useful, while the old vault-authored
notes and unrestricted theme editing carried unnecessary coupling. Themes must
not mutate Markdown or interrupt editing and undo history.

## Decision

Extend the semantic contract with schema-versioned, validated JSON theme files in
the installation's application config `themes/` directory. Keep appearance mode
in existing settings and theme identity separately in `themes/selected.txt`.
Use existing dependencies, atomic file writes and no-clobber imports. Do not add
CSS execution, remote resources, font downloads, a marketplace or Typora adapters.

A renderer external store owns the validated library. `useEditorTheme` merges
partial typography over current defaults. Global colors update at the root;
BlockNote and CodeMirror continue consuming semantic variables. Native events,
browser storage events and focus reloads synchronize the library without remounting
editors. Missing variants inherit the matching Ink palette; bad selected themes
fall back to Ink. A sanitized startup color mirror avoids a default-color flash.

## Consequences

Theme APIs have explicit supported keys and value bounds. Future schema versions
must migrate or reject data rather than silently interpreting arbitrary CSS.
Custom rich-code palettes, Mermaid palettes and print-theme parity are deferred.
User-selected wide document mode remains stronger than theme max width. Tests
must protect import validation, disk recovery, mode changes, cross-window reload,
content preservation and undo. Native QA and repository release gates still apply.
