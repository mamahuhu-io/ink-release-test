---
type: ADR
id: "0192"
title: "Ink mobile packaging identity"
status: active
date: 2026-09-24
---

## Context

The repository owner requested retaining the existing mobile target while completing Ink branding. The Apple prototype still used upstream identifiers and copied desktop-only Node resources. The installed Xcode rejects its iOS 14 deployment target.

## Decision

Retain the existing Tauri iOS/iPad architecture from ADR-0005. Use the independent Ink identity from ADR-0184 for mobile as well as desktop, including a separate development namespace. Raise the retained project's minimum to iOS 15 to match the current toolchain. Exclude desktop Node MCP bundles from mobile resources. Do not introduce a mobile Git engine, CLI runtime or Android project in this change.

This supersedes only the old product identity and iOS deployment settings of ADR-0005; historical ADR text remains unchanged.

## Options considered

- **Retain the current Tauri target (chosen)**: reuse the shared frontend and Rust code while correcting identity and resource boundaries.
- **Remove mobile support**: rejected because the repository owner explicitly requested retaining it.
- **Rewrite the mobile application**: outside the branding task and unnecessary for identity correction.

## Consequences

The existing application remains the source for the mobile frontend and Rust entry point. Successful builds alone do not establish mobile functionality: launch, file access, touch editing and persistence require simulator and device checks. Share asset-protocol scope state across desktop and mobile; keep native app-icon, window unminimize/center and system-print calls behind their platform boundaries. Mobile printing returns an unsupported error instead of claiming success. Signed distribution still needs an explicitly configured development team and release validation.
