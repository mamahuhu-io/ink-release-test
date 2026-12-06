---
type: ADR
id: "0204"
title: "Native AI requests validate grants against opened documents"
status: active
date: 2026-10-03
---

## Context

ADR-0202 separates request context from read/write lists and ADR-0203 narrows editor conversations to exact files. The native request boundary still only expanded tilde paths. A supplied list could therefore request an unopened parent, sibling or symlink destination before MCP started. The detached AI window also inferred a directory list when only a context root existed.

## Decision

**Before launching an agent, validate and canonicalize each requested tool root against the native record of explicitly opened files and directories.** Requests may narrow an opened directory; an opened file authorizes only that canonical regular file. Recent-folder enumeration and context paths do not add grants. Only existing absolute files/directories can be initial grant roots.

Retain path kind when checking containment, deduplicate canonical aliases and require every write root to be covered by the request's read roots. Use path components for directory ancestry. Reject unregistered paths, escaped symlink targets and replacement of an exact-file grant with a directory. Validate context as an existing absolute directory for process startup, without registering it as an authorization.

Forward the resulting owned canonical arrays into the existing provider configuration pipeline. The detached renderer uses only explicitly supplied local/shared directory arrays; absent arrays mean no directory grant.

## Options considered

- **Native validation before launch (chosen):** independently rejects scope expansion and gives MCP canonical input.
- **Trust renderer snapshots alone:** snapshots prevent accidental navigation changes but cannot validate filesystem identity or native opened-path ownership.
- **Derive permission from context or recent entries:** conflates navigation with tool authority and broadens single-document access.

## Consequences

Tests cover exact files, parent/sibling denial, narrower directory writes, independent read/write scopes, duplicate aliases, missing/relative paths, path-prefix collisions, symlink escape/retargeting and file-to-directory replacement. Invalid requests fail before selecting or starting a CLI. Existing error identifiers are reused; no new UI copy is introduced.

This validates the native request boundary and MCP launch grants. MCP remains responsible for operation-time canonical containment checks. Per-conversation native ownership across process lifetime and the independent capabilities of third-party CLI native tools/shells still require the original P3/P6 acceptance work. This decision does not claim process sandboxing or race-free filesystem isolation, and introduces no new provider CLI flags.
