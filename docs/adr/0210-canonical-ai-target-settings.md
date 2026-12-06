---
type: ADR
id: "0210"
title: "Persist the default AI selection as one canonical target"
status: active
date: 2026-10-29
---

## Context

Agents and direct models share the target abstraction described in ADR-0108. The additional `default_ai_agent` preference could override an explicitly selected Claude target after choosing another agent. Ink has not shipped and does not need a settings migration bridge. ADR-0147's Gemini aliases and cross-client configuration cleanup also keep retired behavior active.

## Decision

Persist only `default_ai_target`, using exact `agent:<id>` or configured `model:<provider>/<model>` identifiers; invalid or absent targets resolve to the current default agent. Manage MCP entries only in explicitly supported client configurations, without modifying Gemini CLI settings as a migration side effect.

## Options considered

- One target field (chosen): agents and API models have the same selection authority.
- Dual fields with precedence rules: creates contradictory persisted state and requires unnecessary compatibility policy.

## Consequences

The renderer, settings dialog, native settings and mock use one target field. Derived agent labels and readiness remain view models. Retired Gemini agent/status aliases are rejected; `GEMINI.md`, Gemini model providers and Antigravity's actual external config path remain valid independent formats. Existing third-party configuration bytes are protected by isolated register/remove regression tests. This supersedes only the compatibility behavior in ADR-0147; agent execution capabilities remain unchanged.
