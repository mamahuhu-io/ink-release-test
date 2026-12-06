---
type: ADR
id: "0202"
title: "AI requests separate document context and MCP grants"
status: active
date: 2026-10-03
---

## Context

ADR-0200 requires explicit MCP read/write grants and ADR-0201 fixes a conversation's initial directory scope. Native agent requests still used a context root plus an extra-directory list, and MCP configuration builders implicitly added the context root to both permission lists. This prevented read-only grants and made context an implicit permission.

## Decision

**Require a document context root and separate explicit read/write arrays in both public and shared native agent requests.** The frontend uses `documentRootPath`, `allowedRoots` and `writableRoots`; native serialization uses snake_case. Unknown fields, including retired vault fields, and absent grant arrays fail deserialization. There are no aliases or fallback grants.

Copy permission arrays before asynchronous native setup. Expand native tilde paths independently, then forward the arrays unchanged through all eight CLI adapters and provider-specific MCP configurations. A context root is used for process context, never appended to MCP permission arrays. The MCP server remains responsible for canonical grant validation and write-within-read enforcement.

Directory conversations explicitly supply the frozen directory list for both read and write access. Automatic title requests supply empty MCP grants because their input already contains the necessary text. This changes no third-party CLI flags or native tool policies.

## Options considered

- **Separate explicit grants (chosen):** represents read-only and exact-file tool scopes without equating navigation with authorization.
- **Continue deriving both lists from context:** cannot express independent read/write permissions and grants implicit access.
- **Retain old request aliases:** unnecessary for the unreleased product and leaves ambiguous permission semantics.

## Consequences

Existing renderer/native callers move together. Contract tests cover missing/retired fields, empty grants, distinct read/write lists, independent path normalization and mutation during asynchronous startup. Provider configuration tests check that context is not appended.

This is one P3 implementation slice. Exact-file inline request production, native authorization ownership across processes and provider capability enforcement remain pending. A provider's own shell and filesystem tools are outside MCP enforcement; empty MCP lists alone do not establish a text-only CLI boundary. User documents and existing configuration entries for unrelated MCP servers are preserved.
