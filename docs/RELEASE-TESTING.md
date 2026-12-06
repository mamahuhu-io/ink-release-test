# Isolated release and updater acceptance

The temporary public repository is `mamahuhu-io/ink-release-test`. Export a reviewed tracked-file snapshot using `internal/development/public-export/export-public.mjs` in the private development checkout. Never push the private repository's history to GitHub. Keep implementation changes in the private source repository and refresh the test checkout from that source.

`.github/workflows/release-test.yml` runs only in that exact repository, on tags named `ink-test-vMAJOR.MINOR.PATCH`. For example, install `ink-test-v0.1.0`, then publish `ink-test-v0.1.1` and upgrade from the running application. These test versions are independent of the production calendar release scheme.

## Build identity

The workflow runs checks against the original source, then `node scripts/release-test.mjs prepare` modifies only the disposable build checkout. It sets product name `Ink Test`, bundle identifier and settings namespace `io.mamahuhu.ink.test`, a separate development namespace, and enables the retained updater. The source application's production update policy remains disabled until its own release service is configured.

The build compiles these service addresses into Rust:

- `INK_RELEASES_API_URL`: `https://api.github.com/repos/mamahuhu-io/ink-release-test/releases`
- `INK_RELEASES_BASE_URL`: `https://raw.githubusercontent.com/mamahuhu-io/ink-release-test/main/.github/update-channel`

The Stable channel reads `stable/latest.json` below that base. GitHub raw content can be cached, so a channel change may take time to appear. Alpha is not part of this acceptance profile. The old `mamahuhu-io/ink` update feed is never modified.

## Repository configuration

The owner selected reuse of the older public Ink updater key pair. The workflow defaults to the public key from that application's published configuration. Set Secret `TAURI_SIGNING_PRIVATE_KEY` to its matching private key and optional Secret `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` to its password. Actions variable `INK_UPDATER_PUBLIC_KEY` can override the public key when deliberately changing the test key pair. Keep private keys in secure storage outside the repository. Sharing a key pair does not share the update feed.

macOS also requires Secrets `APPLE_CERTIFICATE` (Base64-encoded Developer ID Application P12 with its private key), `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD` (app-specific password), and `APPLE_TEAM_ID`. Each macOS runner uses a temporary keychain, waits for Tauri notarization, verifies the app signature, notarization staple and Gatekeeper acceptance, then cleans up its temporary keychain and certificate.

Windows Authenticode signing is intentionally outside this test profile. Windows and Linux update payloads still require Tauri updater signatures. macOS produces separate ARM64 and Intel DMGs and signed `.app.tar.gz` update payloads. Windows produces signed NSIS EXE payloads; Linux uses signed AppImage payloads, with DEB/RPM as initial-install downloads.

## Publication and recovery

All four builds and focused release-profile checks must succeed. The owner requested this temporary workflow omit coverage and unrelated full regression checks. The publication job validates required payloads/signatures and both DMGs, uploads a draft Release, publishes it, then commits the Stable channel JSON to `main`. Only the publication job has repository write permission. A published Release is never overwritten; use a higher version for fixes. If channel publication fails after Release publication, inspect the published assets and repair the channel separately rather than replacing those assets.

The test feed uses raw GitHub content to avoid requiring a Pages deployment or a separate update server. Before production, choose a permanent update endpoint and implement a dedicated channel-promotion operation that can safely retry and rejects version regressions. Repository settings, secrets and feed addresses must be configured again when moving to the final repository.

## Acceptance evidence

CI success and the presence of `.sig` files do not prove an installed application can upgrade. On each supported platform, install version A, publish B, use the mouse-driven update path, verify progress and installation, restart, and confirm version B and preservation of documents/settings. Test manual checks, offline/download failure, rejected invalid signatures and update/restart behavior with unsaved documents. Keep all test data separate from user documents. Record results in the release handoff; do not claim cross-platform acceptance from macOS alone.

## Verified run — 2026-12-06

Tags `ink-test-v0.1.0` and `ink-test-v0.1.1` both completed the four-platform pipeline and automatic Release/Stable-feed publication. On macOS ARM64, the running 0.1.0 application detected, downloaded, installed and restarted into 0.1.1; its saved document, unsaved draft and tabs were retained. Both versions passed native signature/notarization checks. Windows, Linux and Intel macOS installed upgrades still require device acceptance.
