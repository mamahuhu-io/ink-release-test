# ADR 0222: Isolated GitHub release and updater test profile

Status: Accepted for temporary acceptance testing

## Context

The owner requested Actions and real online-upgrade verification in `mamahuhu-io/ink-release-test`, with changes preserved in the private Codeup source repository. Current production updates are intentionally disabled and the older public Ink application already uses its own update feed.

## Decision

Keep production source configuration unchanged. A repository-restricted build preparation script enables updates and rewrites application/configuration identity only inside the disposable CI build checkout. Publish four native signed updater payloads and use a separate static Stable JSON feed in the test repository. Build jobs receive only required signing credentials; a final publication job uploads verified assets and advances the feed after publishing the Release.

This adds no dependency or update protocol. It reuses the existing Rust Tauri v2 updater and frontend update interface. Private CircleCI orchestration remains independent, while GitHub Actions owns this temporary repository's test releases. The production CI migration requires its own explicit decision; this temporary profile does not supersede ADR 0172 for private development.

## Consequences

Test installs do not replace the production application or share its settings namespace. Existing public Ink installations never see this feed. Test-only semantic versions cannot alter production calendar tags. The permanent release service still requires production configuration and device acceptance. Raw GitHub feed caching and post-publication channel recovery are documented in `docs/RELEASE-TESTING.md`.
