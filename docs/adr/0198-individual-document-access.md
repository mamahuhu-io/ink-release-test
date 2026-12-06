---
type: ADR
id: "0198"
title: "Individual documents do not grant their parent directories"
status: proposed
date: 2026-09-30
---

## Context

The implementation of ADR-0184 registered an external file's parent directory and
waited for it to join the renderer's root set. That enabled saving the file but
also widened indexing and supplied the parent as AI tool context. Recent-folder
history and the shared persisted selection cannot represent permissions for
several independently selected windows.

## Decision

Supersede the external-parent registration and AI-scope rules in
[ADR-0184](0184-document-scopes-and-recovery.md). Retain its document buffers,
recovery journal, independent tabs, and editor capabilities.

A user-selected file receives an exact canonical file grant for native document
IO. Save As can grant an exact new leaf beneath an existing canonical directory.
A broken symlink, directory, or non-absolute path must not silently become a
writable file grant. Canonical identity is checked again when an operation runs.
A grant for a file never authorizes siblings, directory enumeration, or a changed
symlink target. OS-open requests and explicit session restoration use the same
file access boundary.

Explicit directory opens remain distinct runtime grants. Several windows may
retain their own selected directory without requiring every recent-history entry
to be authorized. The remembered selected directory may bootstrap the runtime;
recent entries, an implicit default directory, and QA fixture directories do not.
Opening one file does not update recent folders, selected_root, or directory roots.

The renderer save boundary represents directories and exact files separately.
Standalone documents can save even when no directory is selected. Tab/session
restoration restores only named documents; it never expands their parent trees.
A queued save still rechecks the applicable scope immediately before persistence.

Document ancestry remains useful for relative links and Git repository discovery.
It is not an AI permission grant. AI context and tool-root selection use explicit
directory authorization; the full allowedRoots/writableRoots migration retains
its separate acceptance requirements. Existing user Markdown and metadata are
not migrated or rewritten by opening a document.

## Required acceptance evidence

- Open and save a file with no selected directory; restart and restore it.
- Keep existing tabs when opening an external file; preserve the selected tree,
  search scope, recent-folder history, and AI root selection.
- Save As preserves flushed bytes without registering its parent.
- Production Rust commands reject sibling reads/writes and directory scans after
  an exact file grant, while allowing the chosen file and explicitly opened roots.
- Recheck canonical identity, reject broken links, and retain grants for separately
  opened windows without inferring them from history.
- Run behavioral save/session tests, core smoke, and primary mouse/native QA.

## Status

Implementation and acceptance are pending. This proposed ADR is not a completion
record and must become accepted with the verified code, without editing older ADRs.
