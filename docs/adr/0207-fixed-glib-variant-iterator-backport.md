---
type: ADR
id: "0207"
title: "Pin the minimal glib VariantStrIter backport to an owned Git commit"
status: superseded
superseded_by: "0221"
date: 2026-10-25
---

## Context

The existing GTK 0.18 / Tauri 2.11 dependency chain resolves glib 0.18.5. RustSec RUSTSEC-2024-0429 identifies an immutable pointer passed to a mutating variadic C out-argument in VariantStrIter. Optimized baseline probes reproduce SIGSEGV. Replacing GTK/Tauri is outside this repair's scope.

The repository owner approved a separate owned patch source and provided `git@codeup.aliyun.com:188/mamahuhu/glib-ink.git`. The original 121-file glib 0.18.5 release archive has SHA256 `233daaf6e83ae6a12a52055f568f9d7cf4671dabb78ff9560ab6da230ce00ee5`. The owned source preserves its version, licenses and all source except upstream PR1343's two-line mutable out-pointer fix.

## Decision

Patch crates.io glib to `ssh://git@codeup.aliyun.com/188/mamahuhu/glib-ink.git`, revision `20f43c952fa883cee384ce1b1eaae9e8c45c2f39`. Never follow a branch or tag. Fresh remote-clone verification must establish the exact revision and only the reviewed two-line source delta. Cargo.lock records the Git revision rather than a registry checksum; provenance retains the original archive and patched-file hashes.

Add an exact-version Linux-only dev dependency and six iterator regressions. Test optimized glib code, because a debug-only pass does not protect against this compiler-optimization-triggered fault. Keep the production GTK/Tauri versions and unrelated lock entries unchanged.

Use normal authorized SSH access on build hosts, without credentials in the repository or containers. A host may use `CARGO_NET_GIT_FETCH_WITH_CLI=true` for its existing system SSH configuration. A credential-free, network-disabled validation container may consume only verified public dependency Git objects from that successful fetch.

## Alternatives

- Pin an owned minimal Git backport (chosen): small reviewable source delta and immutable identity, without adding 121 third-party source files to Ink.
- Vendor the complete source: valid only with an explicit maintenance and full-file analysis plan; not selected.
- Upgrade GTK/Tauri broadly: expands this task substantially; not selected.
- Relabel the patched crate as 0.20 or ignore the advisory: conceals the source/version distinction; prohibited.

## Consequences and release boundary

Source access is a new build prerequisite. CI and other machines must be able to read the dependency repository; local SSH success is not CI permission or cross-platform release proof. The owner-approved generic unsafe-audit reminder has a separate bounded record and is never reported as zero.

A version-based scanner may still flag glib 0.18.5. The unsafe-audit approval does not waive that advisory. Any exact-source advisory disposition requires its own evidence and owner approval. Until all applicable gates are satisfied, this change is not a security or release pass. No scanner configuration, finding filter, application permission, user data format or UI copy changes are part of this decision.

References: [upstream PR1343](https://github.com/gtk-rs/gtk-rs-core/pull/1343), [RustSec advisory](https://rustsec.org/advisories/RUSTSEC-2024-0429.html), [current dependency source and build prerequisites](../DEPENDENCY-SOURCES.md).
