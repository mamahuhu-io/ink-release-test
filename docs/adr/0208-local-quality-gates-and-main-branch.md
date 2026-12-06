---
type: ADR
id: "0208"
title: "Local quality gates and a single main branch"
status: active
date: 2026-10-27
supersedes:
  - "0018"
  - "0064"
  - "0172"
---

## Context

The Ink fork uses Codeup and has no verifiable matching CodeScene/Codacy cloud project. Repeated unavailable-service exceptions add delay without proving quality. Hooks require master while CI and release configuration use main. The owner approved removing mandatory CodeScene/cloud gates, retaining real local checks, and a future owner-managed migration to one main branch. The owner subsequently retained branch migration as a manual operation outside this implementation.

## Decision

**Keep the current delivery branch until the owner completes migration to main; enforce local, reproducible checks rather than mandatory cloud scores.**

- CodeScene is optional on-demand feedback. Remove its mandatory threshold, safeguard and cloud gates. Historical ADRs/reports are preserved and superseded by this decision.
- Keep local Codacy/static/security analysis with complete analyzer output, zero new findings and fail-closed errors. Cloud dashboard parity and exact-SHA waits are not required.
- Add the official `@eslint/compat` development-only adapter plus the removed SourceCode comment API bridge for the existing XSS rule; preserve its diagnostics. Use installed ESLint 9 for repository and security configurations; preserve security diagnostics and remove the ESLint 8 alias.
- Verify the complete task/push base. Missing refs fail closed. CI without a prior push base explicitly scans the full tree; it never substitutes HEAD^.
- Local commits run lightweight lint; coherent task batches run the normal full pre-push gates. Reuse results only for unchanged relevant inputs/tool/environment. CI and release validate independently; frontend 70% and Rust 85% floors remain.
- Preserve valid Trivy caches while allowing freshness updates. No permanent scanner bypass.
- The owner will change the remote default branch before retiring master. No Git refs/default/branch guards are changed by this implementation. Preserve Git history and unrelated branches. Publication remains opt-in and disabled during migration.

## Consequences

Development no longer requires CodeScene or Codacy cloud accounts. Actual local scanner failures remain blocking. First CI runs without a base may reveal repository-wide pre-existing findings and require triage; absence of a cloud run is not a local success claim. Remote branch settings may require owner administration; keep the old branch until the default is verified.
