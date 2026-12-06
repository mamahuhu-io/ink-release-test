# ADR 0185: Prioritize the active document during startup

Date: 2026-09-21
Status: Accepted for local implementation; release gates remain pending under the recorded temporary exception.

## Context

Opening every saved tab and checking every registered folder before rendering makes startup depend on unrelated files and slow paths. Non-Git document folders did not persist the snapshots already used by Git workspaces. Static editor and mock-handler imports also bypassed the intended lazy boundaries.

## Decision

Restore only the active document immediately, then represent background tabs as ordered metadata with explicit pending content. Read a deferred tab on activation, preserve existing buffers, and keep pending content out of the editor. Restrict reconstructed metadata to allowed roots. The registry gates only on the active path; other availability checks are asynchronous. Native filesystem checks use the blocking pool.

Persist non-Git/no-HEAD snapshots with empty Git identity using the existing atomic cache protocol, but always reconcile from disk. The first real commit requires a full rebuild. Let Git discover ignore rules directly with NUL-delimited paths rather than walking directories first. Dynamically load browser mocks and optional surfaces, and prewarm unused editors after app interaction becomes available.

## Consequences

Shell rendering no longer waits for saved background-document reads. Background tabs may briefly show the existing loading indicator on first activation. Snapshots remain provisional and disposable, and missing files still use existing recovery. No dependencies, persisted document formats, user-facing text, or analytics events change. Unit, Rust, browser and native checks accompany this decision.
