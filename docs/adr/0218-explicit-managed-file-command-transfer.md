---
type: ADR
id: "0218"
title: "Transfer saved managed editors only for explicit file commands"
status: active
date: 2026-11-02
---

## Context

ADR-0215 separates pathless identities from file permissions. ADR-0216 preserves the editor across first save. Existing rename, move, Save As and file history are owned by the path-based file controller; fabricating a path or silently keeping two editable buffers would violate those contracts.

## Decision

**Keep the managed editor after first save. When the user explicitly requests a file-controller capability, persist and close that managed writer, open the authorized file through the existing file controller, and verify its actual active path before executing the requested command.**

Pathless buffers enable buffer commands only. The native menu and command palette distinguish an active buffer from a real file; neither uses a fake path. Read-only path actions may use the actual saved path. No buffer or suggested directory grants AI/MCP access. First save is not itself a transfer.

## Options considered

- Explicit transfer (chosen): reuses established file operations and their authorization and recovery boundaries, while avoiding concurrent writers.
- Merge managed files into legacy tabs immediately after save: risks duplicate persistence and changes editor identity at binding.
- Reimplement every file mutation in the draft store: introduces a second rename, move and deletion protocol.

## Consequences

The first requested file capability may remount the editor after the persisted source is safe. Saving failure keeps the managed writer open; canceled or failed navigation cannot run the file command against another active file. Commands coalesce while transfer is in progress. Tests must cover failure and selection changes, and menu state must come from the active editor rather than hidden editors.
