---
type: ADR
id: "0197"
title: "Document location writers share a conditional transaction boundary"
status: active
date: 2026-09-30
---

## Context

ADR-0196 introduced the document-location schema, but atomic replacement alone
could lose concurrent updates from independent app and MCP processes. Renderer
queues serialize only one window. Reloading after a successful save could also
adopt a different window's later selection.

## Decision

Supersede the concurrency limitation in [ADR-0196](0196-document-location-persistence.md).
Rust and Node serialize registry read/merge/write with the same exclusive
`document-locations.json.lock` directory. Acquire at most forty times, waiting
25 ms between occupied attempts; return `DOCUMENT_LOCATIONS_BUSY` on contention.
Publish a staged nonempty owner directory with an atomic rename. The owner
filename contains a PID and a random UUID. Never reclaim a live or unrecognized
owner. If an OS process query proves the owner has exited, remove only that
unique marker and then remove the directory only if it is empty. Concurrent
recovery cannot remove a newly published nonempty lock. A query failure or PID
reuse fails closed. Release an owned lock on ordinary success and failure.
Read the latest preferred registry after acquiring
it, then retain the existing atomic replacement boundary.

The Rust save command requires the expected recent-folder snapshot and an
explicit selection-update flag. Compare normalized folder metadata while holding
the lock; reject stale writes with `DOCUMENT_LOCATIONS_CONFLICT`. Background
selection cleanup additionally compares its expected selected path. A separate
instance preserves the shared selection. Return the committed snapshot instead
of requiring the caller to reload it.

The renderer retries a conflict at most twice after its initial attempt, merging
the original operation with the latest folder list. Its local selection remains
local when the operation only changes folder metadata. Availability is computed
from the acknowledged snapshot. No compatibility command, old-file reader,
state migration, or grant inferred from recent folders is introduced.

## Validation

Integration tests run the real Rust command boundary against isolated config
and verify contention, stale snapshots, conditional cleanup, and Node/Rust lock
interoperation. Node tests launch four independent MCP processes and assert all
registrations survive. Renderer tests cover conflicting registrations and
independent window selections.

## Consequences and remaining work

Ordinary exceptions release the lock. An abruptly terminated writer can be
recovered on the next acquisition without replacing registry data. An empty
directory left during release is safe to replace or remove; an unknown marker
remains a blocking error. No age-based takeover or dependency is introduced.
Node tests kill a real writer and recover the lock; Rust integration also recovers
a terminated Node writer. Windows process discovery is implemented defensively
but requires native Windows QA; macOS evidence does not claim Windows coverage.
This intermediate commit does not complete AI permission separation or the
full document-model migration.
