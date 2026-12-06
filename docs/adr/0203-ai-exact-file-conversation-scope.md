---
type: ADR
id: "0203"
title: "Editor AI conversations retain explicit file grants"
status: active
date: 2026-10-03
---

## Context

ADR-0201 fixes conversation scope and ADR-0202 carries distinct read/write grants to native adapters. The renderer snapshot still represented only directories, and the editor AI panel passed general directory navigation as its tool scope. System instructions also claimed broad directory editing privileges even when no explicit grant existed.

## Decision

**Persist separate immutable `allowedRoots` and `writableRoots` arrays in the conversation snapshot. The editor AI panel supplies only its current document path in those arrays.** Its parent directory provides relative-path context only. The general AI workspace continues to explicitly pass its selected directory list; a context path alone supplies no implicit grant.

The first eligible request captures the supplied scope. Further messages, remounts, forks and navigation retain it, including an empty write list. Explicit new-chat actions clear it. Malformed stored grants fail closed; the unreleased directory-only snapshot shape is not interpreted as read/write authorization. Transcript content is preserved.

Agent system instructions list readable and writable paths separately, explain exact-file semantics and refuse implicit parent/sibling access. They no longer claim active-vault access or automatically authorize parent AGENTS.md. Context and prompt references are descriptive input, not changes to tool authorization.

## Options considered

- **Exact file scope with independent arrays (chosen):** matches a document-focused editor session and preserves read-only grants.
- **Reuse all navigation directories:** gives a single-document conversation unnecessary access to unrelated files.
- **Replace scope whenever the selected tab changes:** silently widens existing conversations and contradicts ADR-0201.

## Consequences

The real editor/controller/hook path is covered through the native-request boundary, alongside persisted scope, copied arrays, reset and prompt-contract tests. There is no UI control or new analytics event. These changes do not edit user files or add a compatibility reader.

MCP enforces its grant lists. Native canonical authorization ownership and third-party CLI native-tool/shell restrictions remain required P3/P6 work. System instructions are guidance, not a sandbox; this ADR does not claim those broader provider boundaries are complete.
