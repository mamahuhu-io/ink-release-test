---
type: ADR
id: "0196"
title: "Document locations are navigation state, not tool grants"
status: active
date: 2026-09-29
---

## Context

[ADR-0195](0195-document-roots-and-recent-folders.md) separates recent folders from
explicit document roots. The unreleased Ink fork still stored graph-era mounting,
hidden-default and workspace fields in a shared registry. Node MCP and Rust
interpreted that registry independently, and registering a directory expanded
an already-running tool session's access.

## Decision

**Persist recent folder presentation metadata and the explicit selected root in
`document-locations.json`. Registration never adds a tool-session grant.**

The Rust command module is a public library boundary so integration tests execute
the production command implementations, including persisted-root validation; no
test-only permission bypass is added.

Rust owns `DocumentLocations { recent_folders, selected_root }` and exposes
`load_document_locations` / `save_document_locations`. A recent entry stores its
path, label and optional shortLabel/color/icon. Availability is runtime state.
Rust rejects unknown fields, normalizes existing path identities, and replaces
the state through a temporary file in the destination directory. A separate
window may update recent entries without replacing the shared selected root.

Frontend, mock and MCP registry consumers use the same property names and new
file name. There is no reader, converter, alias or dual-write for `vaults.json`.
The existing application namespace resolver is retained. Opening the new product
does not delete the old file, Markdown, metadata or recovery journals.

An MCP session keeps its configured roots when a directory is attached or cloned.
With no explicit environment scope, only the selected root is used as the current
bootstrap scope; recent entries are never enumerated into it. The desktop bridge
likewise bootstraps the selected root only. Parent and child directory registration
is permitted; registration itself is a history operation, not indexing or authority.

## Options considered

- **New document-location file (chosen):** removes obsolete fields without
  interpreting ambiguous development-era state; developers explicitly reopen folders.
- **Rename registry fields in the old file:** risks silently interpreting old
  graph state as folder or permission state.
- **Read both formats:** creates compatibility behavior the product owner explicitly
  ruled out for this unreleased product.

## Consequences

The storage contract is smaller and tool scope no longer grows as a side effect
of registration. Existing development preferences in the old registry do not
reappear automatically. Draft recovery remains independently owned and unchanged.

This is an intermediate contract slice, not completion of the model migration.
Legacy controller/session names and graph UI retirement remain later work. The
full AI allowedRoots/writableRoots model, Node/Rust validation and canonical-path
parity, concurrent cross-process registry writes, and overlapping watcher behavior
still need their planned acceptance tests. Registering a clone does not grant
subsequent editing access; the clone operation's own destination authorization
belongs to the subsequent AI permission slice.
