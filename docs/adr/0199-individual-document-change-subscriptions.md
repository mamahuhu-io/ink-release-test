---
type: ADR
id: "0199"
title: "Individual document change subscriptions"
status: accepted
date: 2026-09-30
---

## Context

Exact document grants from ADR-0198 deliberately do not create a parent-directory
index. Native QA found that an external document edited in a second window stayed
stale in the first window because only indexed directories had change listeners.

## Decision

`watch_individual_documents` replaces the calling window's exact-file subscription.
Every requested file must already have an exact native grant. The native watcher
observes unique parent directories nonrecursively so atomic replacement continues
to work, but filters out all unselected paths before emitting a window-targeted
`individual-document-files-changed` event. This is not a directory IO, search, or AI
grant. Invalid replacement requests preserve the existing subscription. An empty
selection or native window destruction releases that window's resources.

The renderer serializes subscription changes and event processing. It refreshes
only open named documents, retains the selected directory, and checks dirty state
and buffer identity after asynchronous reads. Closed or locally edited tabs do
not receive stale disk content. It reuses document parsing, asset permissions,
content cache, and editor buffers rather than creating another content store.

## Validation and limits

Behavioral tests cover sibling isolation, unsaved buffers, edits/closure during
IO, subscription lifecycle, real atomic replacement, and independent owners.
Native macOS QA verifies the second window's save becomes visible in the first
window without reopening the file or widening its sidebar. The complete product
migration and release gates remain tracked in the implementation plan; this ADR
does not declare them complete.
