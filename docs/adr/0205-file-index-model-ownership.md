---
type: ADR
id: "0205"
title: "File index entities belong to the file_index module"
status: active
date: 2026-10-03
---

## Context

The document-model unification plan assigns disk index entities to FileEntry and editor buffers to Document. Rust currently exposes the index entity through the mixed-responsibility vault module. Extracting its model gives consumers a stable responsibility boundary before the remaining index operations and command identifiers are migrated.

## Decision

**Define FileEntry and FolderNode in the public file_index module.** Scanning, cache, filtering and command responses consume that model directly. Remove VaultEntry and its old module export without a compatibility alias.

This slice retains serialized metadata fields and existing disk behavior. User frontmatter, rendered formats and document bytes are not removed as part of a type-name migration. Retirement of inactive feature consumers and frontend model migration remain separate, already planned work.

## Options considered

- **Extract the model (chosen):** establishes index ownership without moving unrelated filesystem and editor operations.
- Rename the entire vault module: preserves its mixed responsibilities under a new label.
- Keep a VaultEntry alias: leaves the old abstraction in new application code.

## Consequences

The Rust public API changes; existing internal consumers move together. JSON fields stay unchanged for current frontend consumers. Integration tests exercise the new public model through scanning and folder serialization; existing parsing and cache tests protect metadata behavior. This is an intermediate plan slice, not completion of the file-index module split or frontend terminology migration.
