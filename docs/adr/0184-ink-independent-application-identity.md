# ADR-0184: Ink independent application identity

Status: accepted. Date: 2026-09-22.

## Context

The repository owner selected Ink as a new product, with application identifier `io.mamahuhu.ink`, without importing or migrating Tolaria/Laputa application state.

## Decision

Ink uses `io.mamahuhu.ink` in production and `io.mamahuhu.ink.dev` during development. The shared Rust/Node configuration manifest remains authoritative, but reads only the selected Ink namespace. Platform and writable-root fallback remain available within that namespace. Browser storage uses `ink:` keys without legacy fallbacks.

New deep links use `ink://`. MCP registration uses `ink` and never replaces, reads as its own, or removes another application's entry. Source files and user Markdown remain portable; no brand migration is applied to user documents.

This supersedes the legacy namespace/name compatibility portions of ADR-0149 and ADR-0129 for the Ink product. Their historical text remains intact.

Public channels are opt-in. Unconfigured support/documentation links are hidden. Telemetry uses Ink-specific environment variable names, without inheriting upstream build settings. Automatic updates remain disabled until Ink-owned metadata endpoints and signing keys are configured. CircleCI publication is opt-in; no hosting or remote branch is created by this change.

## Consequences

Ink starts with new settings, credentials, consent and session state. Existing documents can be opened directly. Legacy settings and client registrations are left untouched. Tooling and installed resource paths must consistently use Ink names.
