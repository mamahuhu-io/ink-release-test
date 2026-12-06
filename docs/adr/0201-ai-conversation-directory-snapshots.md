---
type: ADR
id: "0201"
title: "AI conversations retain their initial directory scope"
status: active
date: 2026-10-03
---

## Context

ADR-0196 separates navigation from permissions, and ADR-0200 fixes MCP grants when a service starts. The renderer previously rebuilt every message's directory list from current navigation. Reopening the same conversation after selecting another folder therefore gave its next CLI process a different scope.

## Decision

**Capture an immutable copy of the document root and explicit directory list for the first eligible agent request. Reuse that snapshot for subsequent messages and regeneration; navigation and displayed document context do not replace it.**

Persist the snapshot alongside shared conversation messages using the existing session store. Forks inherit it, remounts restore it, and an explicit new conversation clears it. A malformed stored scope cannot acquire the currently selected directory implicitly. Unavailable agents, empty prompts and direct text models do not capture a tool scope; the first eligible request establishes it.

File-change notifications carry an absolute document path resolved against the request's frozen root, so the current UI cannot reinterpret a relative result under a different selected folder. The current callbacks continue to resolve absolute document identities.

## Options considered

- **Conversation snapshot (chosen):** predictable scope across messages, restarts and forks; changing scope requires starting a new conversation.
- **Recompute from navigation for each request:** convenient but implicitly changes the conversation's tool authority.
- **Only retain a hook-local reference:** protects one mounted panel but loses the boundary when the same conversation is reopened.

## Consequences

This is the renderer directory-snapshot slice of the approved migration. It does not complete the native `allowedRoots`/`writableRoots` request contract, exact-file inline requests, canonical native grant validation, or cross-process authorization ownership. Those remain required before overall P3 acceptance. MCP still validates its own canonical grants independently; a CLI provider's native shell/tools remain outside MCP's enforcement.

No document content, navigation history or existing transcript is rewritten or deleted. The existing session persistence mechanism stores the additional local scope metadata; it does not send paths to analytics. Behavioral tests cover copied inputs, navigation changes, remounts, persistence, forks, invalid stored values, explicit reset and absolute file-change notifications.
