---
type: ADR
id: "0221"
title: "Use a public GitHub source for the glib VariantStrIter backport"
status: active
date: 2026-11-28
---

## Context

Supersedes [ADR-0207](0207-fixed-glib-variant-iterator-backport.md).

ADR-0207 pinned the minimal glib 0.18.5 VariantStrIter backport to an owned private Codeup SSH repository. That source requires credentials that arbitrary public contributors and public CI hosts do not have, so a clean public checkout could not build the Linux target. The source itself must remain byte-identical to the reviewed backport; only the hosting location changes.

## Decision

**Patch crates.io glib to the public GitHub repository `https://github.com/mamahuhu-io/glib-ink.git`, pinned at revision `96286c4a45945c292e98c06b5cda5d978664929b`.** Never follow a branch or tag. `Cargo.lock` records the exact Git source and revision.

## Options considered

- **Public GitHub HTTPS pin** (chosen): anonymous read access, no credentials in the repository or CI, exact revision identity and the same source tree as the reviewed backport. Cons: availability and repository ownership now depend on the public GitHub repository.
- Keep the private Codeup SSH pin (rejected): preserves the existing host, but blocks public contributors and credential-free CI.
- Publish the same commit over GitHub SSH (rejected): still requires contributor SSH keys, and Cargo's built-in Git client could not authenticate with ssh-agent in the delivery environment.
- Vendor the complete patched crate (rejected): adds 121 third-party source files and a standing maintenance obligation.

## Consequences

A clean checkout can fetch the dependency without repository credentials. The reviewed source delta is unchanged: the new commit's tree is identical to ADR-0207's pin except for an added `.gitignore`.

The revision differs from ADR-0207 (`96286c4a…` instead of `20f43c95…`) because the public repository was re-committed; content identity was verified by tree comparison and by resolving the source from Cargo. Build hosts still need normal network access; machines whose Cargo HTTP client cannot use the local network configuration may set `CARGO_NET_GIT_FETCH_WITH_CLI=true`.

`Cargo.lock` records a Git revision rather than a registry checksum. Provenance continues to rely on the pinned revision, the upstream archive hash in ADR-0207, and fresh-clone verification. A version-based scanner can still flag glib 0.18.5; this decision changes hosting, not the advisory disposition.

Re-evaluate if the GitHub repository becomes unavailable or private, if the upstream backport lands in a released glib 0.18.x, or if a broader dependency upgrade removes the need for the patch.
