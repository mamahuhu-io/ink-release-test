---
type: ADR
id: "0212"
title: "Use native Tauri v2 update artifacts without v1 archive compatibility"
status: accepted
date: 2026-10-29
---

## Context

Ink is unreleased and has no Tauri v1 installations to migrate. The owner approved remediation of CVE-2026-115905 in zip 4.6.1, pulled in solely by the Windows archive feature of tauri-plugin-updater 2.10.1. Removing the current updater is outside this decision.

## Decision

Disable the updater dependency's default features and explicitly retain `rustls-tls`. Keep its resolved version unchanged. The optional `zip` feature and its exclusive dependencies leave the lock. macOS archive extraction remains enabled through the plugin's unconditional macOS dependencies.

Release builds set `bundle.createUpdaterArtifacts` to boolean `true`, selecting Tauri v2 artifacts: `.app.tar.gz` on macOS, `.AppImage` on Linux with the existing native `.deb` fallback, and raw NSIS `.exe` or `.msi` on Windows, each with a matching nonempty `.sig`. The publication job fails when any platform lacks that pair. Windows ZIP archives and Linux AppImage archives are not updater payloads. DEB/RPM remain available as ordinary Linux installation artifacts; the current plugin's native DEB installer does not require the archive feature.

Regression tests execute the actual CircleCI artifact-selection commands against temporary fixture trees, including filenames containing spaces and rejected legacy, orphaned, empty and unsigned artifacts. Both alpha and stable release preparation run them.

## Consequences and boundaries

This removes unused migration support rather than substituting a new major zip version or creating an owned fork. It adds no dependency, compiler floor, HTTP/TLS upgrade, scanner suppression or data migration. Existing updater enablement and publication controls remain independent; this does not enable the currently disabled update UI.

Artifact selection tests and a macOS build do not establish a successful signed Windows/Linux release or device installation. Those remain cross-platform CI/release acceptance work. Any future requirement to support Tauri v1 bundles needs a fresh dependency and security review.

References: [Tauri v2 updater artifacts](https://v2.tauri.app/plugin/updater/), [updater 2.10.1 manifest](https://docs.rs/crate/tauri-plugin-updater/2.10.1/source/Cargo.toml.orig), [zip advisory](https://github.com/advisories/GHSA-m665-v7pm-7grj).
