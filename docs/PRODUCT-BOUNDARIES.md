# Ink product boundaries

Ink is a local-first Markdown document editor. The starting point is a file or an explicitly selected folder, followed by file navigation, document tabs and rich/source editing. Git and AI are optional integrations.

## Current application direction

The document shell uses `DocumentSidebar` and document tabs. It supports ordinary Markdown files, folder/file actions, search, links, themes and history/Git/AI surfaces where enabled. Installation settings remain separate from user documents. Individual files can be opened without registering their parent as a writable tool root.

The inherited Inbox, type-creation workflow, relationship editor, knowledge-template onboarding and custom knowledge views are not the current document interface. Retained YAML, expressions, metadata/view parsing and extended renderers preserve existing file behavior; they do not advertise dormant controls.

Command availability is defined jointly by `src/shared/appCommandManifest.json`, `src/shared/documentExcludedCommands.json`, `src/hooks/documentCommandPolicy.ts`, live UI entry points and native registration. Do not advertise a helper merely because its source exists.

## Identity and data

Ink uses its own `io.mamahuhu.ink` / `io.mamahuhu.ink.dev` namespaces and does not import upstream configuration, credentials or MCP registration. Existing Markdown files can be opened directly. This independent identity does not remove upstream copyright or AGPL obligations; retain [LICENSE](../LICENSE), [trademark policy](../trademarks.md) and asset notices.

## Capability and release claims

A successful build is not installation acceptance, signing/notarization, remote delivery, CI success or public release. Platform-specific code and exported icons do not establish supported Windows/Linux/mobile user flows. Updates remain disabled by the checked-in edition policy; actual hosting, signing and publication need separate validation.

Current architecture and contributor contracts live in this directory; user guidance lives in `site/`, with a separate website under `website/`. Public documentation must stand on its own without private execution reports. See [development status](DEVELOPMENT-STATUS.md) for confirmed setup gaps and [terminology](TERMINOLOGY.md) for naming/data boundaries.
