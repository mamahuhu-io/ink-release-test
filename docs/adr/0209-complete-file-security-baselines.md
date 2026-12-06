---
type: ADR
id: "0209"
title: "Compare complete local security findings against the verified source baseline"
status: active
date: 2026-10-28
---

## Context

ADR-0208 retains local security gates. Added-line filtering cannot classify dependency findings reported at line 1, no-line diagnostics or findings newly introduced at file level. Existing low-severity findings on unchanged statements also need to be distinguished from new findings when gate infrastructure is refactored.

## Decision

Use the exact verified push/upstream commit for a disposable local baseline checkout. Analyze both revisions with the current local tool/rule configuration and require complete, version-consistent reports. New files have no prior findings; explicit EMPTY first-build scans have no prior checkout. Do not substitute HEAD^ or absent output for a baseline.

SARIF comparison reviews touched files plus dependency lockfiles, counts stable tool/path/rule/severity/message identities and consumes each prior occurrence at most once. Added-line findings still block. Missing locations, expected analyzers, results or successful analysis fail closed. Existing source review remains mandatory; this is an automated safety net.

ESLint security comparison uses the current rule engine on original source bytes at the real filename. Existing diagnostics match only the same file/rule/severity/message and unchanged source statement, with occurrence counting. New or changed statements/new files cannot reuse unrelated prior findings. Baseline analysis failures block delivery.

Baseline worktrees are local, contain no user work, and are removed after analysis; only their own generated configuration copies may be overwritten. Historical service exceptions and cloud dashboard availability do not authorize a finding waiver. No new dependency or product behavior is introduced.

## Consequences

The gate performs additional before analysis for evidence it previously lacked. Valid tool/database caches can be reused; correctness is not replaced with a faster incomplete report. Rust gates also use the same full project-source scope at an unchanged 85% floor; no hand-picked lib/main/menu exclusions. Infrastructure regressions are covered by focused tests before full normal delivery checks.
