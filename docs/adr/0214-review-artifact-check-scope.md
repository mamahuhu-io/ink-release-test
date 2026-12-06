---
type: ADR
id: "0214"
title: "Classify review artifacts without bypassing security gates"
status: accepted
date: 2026-10-30
---

## Context

Private scanner JSON/SARIF and native QA screenshots previously triggered full application retesting despite having no executable consumer. The old independent hook classifiers also split paths on whitespace and could trust a stale tracking ref. The owner approved this remaining engineering cleanup while preserving the full security and application standards.

## Decision

Both Git hooks use scripts/hook-check-scope.mjs to classify NUL-delimited changed paths. Only Markdown documentation and explicitly known report/static-image types under internal/audits or internal/qa are review artifacts. JSON requires a recognized evidence/manifest/report/measurement/verification basename; package/config JSON, executable files, SVG/archives, unknown types and malformed paths are not exemptions. Source, test-fixture and validation paths take precedence over documentation suffixes.

Pre-push always runs the normal Codacy differential gate before selecting application checks. Its comparison uses the actual receive-side commit supplied to the hook, with a missing ref failing instead of silently choosing a last commit. An initial/unknown push base requests full checks. Scanner/hook/CI input changes require application and Rust validation. Mixed changes retain every required check, and site changes build documentation even when application changes are present.

The expired terminology-specific Trivy modes, fixed ancestor and expiry are removed. Ordinary nonempty differential runs always analyze Opengrep and Trivy; known unsupported Opengrep metadata is identified explicitly. Full before/current SARIF comparison, dependency findings, expected analyzers, partial-scan rejection and database freshness remain mandatory. Former temporary-mode environment values no longer select a weaker path.

## Consequences

Artifact-only pushes still undergo security analysis while reusing unchanged application/coverage evidence. Executable or unclassified inputs remain fail-closed. The policy is covered by behavioral tests and normal hook execution, without a new service, dependency or numerical threshold. Public CI/release jobs remain independent; this policy does not establish cloud acceptance or hide findings in historical reports.

This extends ADR-0209 without rewriting historical decisions.
