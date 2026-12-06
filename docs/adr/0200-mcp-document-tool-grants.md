---
type: ADR
id: "0200"
title: "MCP document tools use explicit immutable read and write grants"
status: active
date: 2026-10-03
---

## Context

The document editor separates navigation, context and tool authorization. Recent folders and changes to the selected folder cannot silently grant access to an already running external tool. This supersedes the MCP vocabulary and dynamic mounted-folder authorization described in ADR-0175; the recent-folder registry remains shared with the application. Historical ADR contents are preserved.

## Decision

**Each MCP service captures canonical read and write grants at creation. Document context alone grants no access; writable roots must be contained in readable roots.**

`INK_ALLOWED_ROOTS` and `INK_WRITABLE_ROOTS` contain JSON arrays of explicit file or directory paths. `INK_DOCUMENT_ROOT_PATH` provides context only. Exact-file grants do not authorize sibling files or parent-directory instructions. Relative paths must resolve unambiguously; callers may select an authorized `documentRootPath`. Prospective writes are checked against canonical existing ancestors. Search skips symbolic-link entries.

Tools use document and folder terminology, with no old aliases or registry fallback. Creation preserves supplied content, including an empty string; omitted content produces a heading without type metadata. Registration adds an already authorized folder to recent locations without expanding grants. Cloning requires a writable destination and preserves existing destinations.

Durable external setup captures the explicitly selected directory in the generated configuration. Changing that directory requires explicit re-registration and restarting the external tool process. Installation status requires matching read and write grants. App-managed provider configurations use the same environment contract; migration of their request fields and conversation-level grant capture remains a separate implementation slice.

## Options considered

- **Explicit immutable grants (chosen):** stable authorization, independent of navigation; requires external clients to restart after configuration changes.
- **Resolve recent or selected folders at every call:** convenient but silently expands access and invalidates exact-file isolation.
- **Retain old names and environment aliases:** adds ambiguity to an unreleased product and contradicts the approved migration plan.

## Consequences

MCP permission checks are shared by stdio and WebSocket transports. They constrain these tools, not a provider's independent shell or native tools. Directory guidance is read within its grant; exact-file context omits neighboring guidance. Existing user YAML remains raw document content and is never rewritten for terminology migration.

Core filesystem operations, stdio integration, symlink boundaries, immutable grants, read-only roots and content preservation require regression coverage. Native provider permissions and conversation grant propagation must be validated separately before the overall migration is complete.
