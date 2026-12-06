---
type: ADR
id: "0217"
title: "Prepare every editor before committing draft close decisions"
status: active
date: 2026-11-01
---

## Context

ADR-0215 requires Save / Discard / Cancel and cancellation across multiple windows. The previous native quit coordinator broadcast save requests concurrently. That was sufficient for file flushes, but concurrent decision dialogs and early discard would violate cancellation when a later window declines to quit. ADR-0216 also retains private attachments after first save, including uploads belonging to pending file recovery journals.

## Decision

**Serialize window preparation, then commit close decisions only after every participating editor has agreed and Git activity has drained. Persist each discard marker before collecting that draft's private data.**

The native process owns the request ID, participant sequence and prepare/commit phase. Acknowledgments from an unexpected window, wrong phase or obsolete request cannot advance or cancel the current request. New editor windows appearing during a request cancel exit rather than inheriting approval. Window destruction occurs only after all commit acknowledgments.

A shared renderer close planner handles tabs and window/application exit. Preparation may save with consent, but it records discard choices without executing them. Canceling either a decision or the save picker cancels closure. Captured content/revisions are checked again before commit; pending saves and uploads settle first. Editors and command mutations are blocked while exit decisions are pending. Repeated requests share one local job and completed native commit callbacks do not replay a discard.

Explicit discard uses the current lease and native revision. Collection never traverses symlinks, keeps the durable marker and touches only private application data. Saved buffers may release private recovery data only after checking the actual file and exported assets. Uncertain, externally changed or recovery-exported resources retain private data rather than risking deletion. Recovery copies export only owned assets associated with the original authorized file into the separately authorized recovery destination. The original file and legacy journal remain intact until exclusive copy creation succeeds.

## Options considered

- **Serial prepare followed by commit** (chosen): one decision dialog at a time and cancellation before discard; requires explicit phase state and renderer preparation lifetime.
- Broadcast independent save/close operations: simple but can discard one window before another cancels.
- Keep all closed drafts forever: protects bytes but disregards explicit Discard and accumulates private attachments.

## Consequences

This is coordinated consent, not a distributed filesystem transaction. If a commit later fails, already committed discards remain committed; uncommitted drafts stay available and the application remains open. Successful saves are not rolled back by later cancellation. A hung editor fails closed instead of silently approving exit.

Retained recovery data has no automatic expiry. Cleanup failures retain data behind a tombstone; incomplete saves remain active drafts and can retry their journaled destination. Saved tombstones prevent stale duplicate restoration, while existing file recovery continues to create exclusive copies. Windows/Linux native QA and broader file-mode integration remain separate gates.
