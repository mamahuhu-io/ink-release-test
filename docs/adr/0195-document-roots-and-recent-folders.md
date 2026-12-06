---
type: ADR
id: "0195"
title: "Explicit document roots independent of recent folders"
status: active
date: 2026-09-29
---

## Context

Ink is an unreleased document editor. ADR-0182 and ADR-0184 (document scopes and recovery) establish its document direction, but root selection still imports a status-bar VaultOption and spreads graph-era mount/default fields. The owner requested removal of the inherited Vault model without backward compatibility. This decision supersedes only the continued use of graph mounting as a document-root abstraction; historical ADRs remain unchanged.

## Decision

**RecentFolder represents an entry point; DocumentRoot represents an explicitly selected document directory. A recent-folder record is never itself an index or AI permission grant.**

Root selection projects explicit path, label, availability and supported display metadata. It does not propagate mount, managed-default or graph-alias fields. Session and unsaved-content ownership remain in their existing dedicated controllers. Ancestor and child directories may be explicit roots after canonical identity and event-deduplication checks; adding a root must not silently widen AI write permissions.

The first implementation slice separates these TypeScript contracts and preserves selection/session behavior. Cross-runtime persistence, graph-adapter removal and MCP overlap policy are subsequent atomic slices defined in the implementation plan. No backward aliases, dual writes or migration readers are added. Existing user documents and draft recovery data are not rewritten.

## Options considered

- Explicit document-root projection (chosen): removes UI/graph type ownership and prevents incidental legacy fields from entering the model; requires later consumer migration.
- Global Vault-to-Folder rename: quick but preserves incorrect ownership and permission coupling.
- Permanent compatibility aliases: easier incremental rollout but unnecessary for the unreleased product and contrary to the owner's direction.

## Consequences

Narrow types clarify ownership and are structurally usable by current consumers. They do not alone enforce filesystem authorization. Removing downstream graph adapters and atomically replacing shared registry persistence remain necessary; this ADR must not be interpreted as evidence those changes have already shipped.
