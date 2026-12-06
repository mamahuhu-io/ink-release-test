# Ink

Ink is a local-first desktop document editor for macOS, Windows and Linux. Open a file or folder, write Markdown, work in tabs, search your documents and use optional AI assistance. Documents remain ordinary files on disk.

## Current workflow

- Open an individual file or a folder; browse nested files in the Files tree.
- Work in document tabs with rich-text and Source editing, Outline and document history.
- Use standard Markdown links, explicit file rename/save-as and desktop PDF export.
- Choose light/dark/system appearance and import Ink JSON writing themes.
- Add Git history/sync or AI agents and local/API models when needed.

The upstream Inbox, type sidebar, relationship editor, custom views and knowledge-template onboarding are not part of Ink's document interface. Existing Markdown and YAML remain user data. Retained format renderers do not imply that upstream knowledge-management controls are available.

## Development

```sh
pnpm install
pnpm dev
pnpm tauri dev
```

Node.js, pnpm, Rust and the platform prerequisites are described in [Getting Started](docs/GETTING-STARTED.md).

The release application identifier is `io.mamahuhu.ink`. Development uses `io.mamahuhu.ink.dev`. Ink starts with its own settings and does not import Tolaria or Laputa configuration, credentials or MCP registrations.

## Documentation

- [User documentation](site/index.md) — first launch, writing, Git, AI and compatibility
- [Documentation scope and maintenance](docs/README.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Abstractions](docs/ABSTRACTIONS.md)
- [Terminology and migration boundaries](docs/TERMINOLOGY.md)
- [Product boundaries and development status](docs/DEVELOPMENT-STATUS.md)

## Preview the documentation

```sh
pnpm docs:dev
pnpm docs:build
```

`site/` is the current user guide. `docs/` contains contributor references and historical architecture decisions; older upstream decisions are not a list of current Ink features.

## Distribution

Automatic updates and release publication remain disabled until Ink-owned hosting, signing and service configuration are available. Existing upstream release history is historical documentation, not an Ink download source.

## Origin and license

Ink is derived from [Tolaria](https://github.com/refactoringhq/tolaria). Original copyright notices and the AGPL-3.0-or-later license are retained. The upstream [trademark policy](trademarks.md) describes the Tolaria marks; Ink uses its own name and icon.
