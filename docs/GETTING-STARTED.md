# Developing Ink

Read [product boundaries](PRODUCT-BOUNDARIES.md), [architecture](ARCHITECTURE.md), [abstractions](ABSTRACTIONS.md), [terminology](TERMINOLOGY.md) and [AGENTS.md](../AGENTS.md) before structural changes.

## Prerequisites

- Node.js 22.12+ and pnpm 10.33.0, selected by `package.json#packageManager` and the existing CI setup. Use `corepack pnpm` when a separately installed global pnpm reports a different version. The checked-in Vite 7 development toolchain needs a modern Node runtime; Node 18 is not a supported baseline for it.
- Rust through rustup, Cargo and the native target toolchain. `src-tauri/Cargo.toml` declares Rust 1.88, matching the current locked dependencies' declared requirements and the existing Rust CI image. Prefer a current stable toolchain; the declared floor is not proof of acceptance on every target.
- Git CLI for repository features. Windows settings also expose an explicit WSL2 Git provider.
- Native platform dependencies: Xcode command-line tools on macOS; MSVC C++ build tools and WebView2 on Windows; WebKit2GTK 4.1 and build libraries on Linux.
- Authorized read access to the pinned glib source repository for Cargo dependency resolution. See [dependency sources](DEPENDENCY-SOURCES.md). This prerequisite must be resolved for public contributors before claiming a self-contained public build.

Typical Linux packages:

```sh
# Debian / Ubuntu
sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file \
  libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev \
  libsoup-3.0-dev patchelf

# Fedora
sudo dnf install webkit2gtk4.1-devel openssl-devel curl wget file \
  libappindicator-gtk3-devel librsvg2-devel

# Arch / Manjaro
sudo pacman -S --needed webkit2gtk-4.1 base-devel curl wget file openssl \
  appmenu-gtk-module libappindicator-gtk3 librsvg
```

These lists are development prerequisites, not evidence of installation acceptance on every distribution.

## Run and build

```sh
corepack pnpm install --frozen-lockfile
pnpm dev
# Browser development: http://localhost:5202 (fixtures/development adapters)
pnpm tauri dev
pnpm build
pnpm tauri build
```

Vite and Tauri configure port 5202; browser fixtures do not establish native behavior. The Tauri before-build command also bundles the MCP server and generates agent documentation. Development uses `io.mamahuhu.ink.dev`; production uses `io.mamahuhu.ink`. No upstream settings, credentials or MCP registrations are imported.

## Source map

| Path | Responsibility |
| --- | --- |
| `src/App.tsx`, `src/app/` | Document application composition and workflows |
| `src/models/documentRoots.ts`, `src/types.ts` | Root and file/folder models |
| `src/hooks/useFileIndex.ts` | Index lifecycle facade |
| `src/hooks/useDocumentActions.ts`, `useEditorSave.ts`, `useAppSave.ts` | Actions, persistence and save coordination |
| `src/hooks/useDocumentSession.ts`, `src/utils/documentDrafts.ts` | Tab restoration and unsaved-source recovery |
| `src/hooks/useFolderRegistry.ts`, `src/utils/documentLocationsStore.ts` | Recent folders and explicit selection |
| `src/components/Editor.tsx`, `RawEditorView.tsx` | Rich/source editor surfaces |
| `src/lib/locales/`, `src/lib/themes/` | Copy and presentation contracts |
| `src-tauri/src/lib.rs`, `src-tauri/src/commands/` | Native registration and handlers |
| `src-tauri/src/file_index.rs`, `file_index/` | Index models and operations |
| `src-tauri/src/document_source.rs`, `filesystem/` | Source I/O and filesystem transactions |
| `src-tauri/src/document_access.rs`, `document_assets.rs` | Document and asset authorization |
| `src-tauri/src/git/` | Repository discovery and Git operations |
| `mcp-server/` | Document tools, canonical scopes and desktop bridge |
| `src/mock-tauri/`, `scripts/dev/` | Browser/native mocks and development HTTP adapters |
| `tests/fixtures/document-folder/`, `tests/smoke/` | Isolated browser fixtures and workflows |
| `docs/`, `site/`, `website/` | Contributor references, user guide and separate website |
| `design/brand/` | Current brand source map and export instructions |

File names in a table cell after the first full path share that directory.

## Data and permission boundaries

Recent folders are stored in `document-locations.json`; selection, index scope, Git root and AI write permissions remain separate. A standalone file does not grant access to its parent. `useDocumentSession` restores paths and selection; `documentDrafts` owns recovery source. Refreshing the index must not replace a dirty buffer. See [terminology](TERMINOLOGY.md) for preserved user-format fields and stable names.

## Translation maintenance

`src/lib/locales/en.json` is the source catalogue. The 19 targets in `lara.yaml` use `pnpm l10n:translate`; `be-Latn` is an additional supported catalogue maintained manually. Keep its Latin script and review its wording against the English source and the corresponding `be-BY` translation. This is an explicit maintenance workflow, not an automated translation target or a claim that a pending-review generator already exists.

For every English UI copy change:

1. Record added/changed source keys and old/new English values from the task diff before translation. Run the normal Lara command for its configured targets; do not force-regenerate unrelated values.
2. Use that source-key list as the manual `be-Latn` review checklist. Translate each new/changed value, preserving placeholders, product/CLI names, file paths and command syntax. Check deletions/key renames across every supported catalogue; preserve existing translations and lock identity when moving keys.
3. Review both machine and manual output. Run `pnpm l10n:validate`, inspect placeholders/technical identifiers and confirm every checklist entry has a reviewed Latin-script value before committing. Record automatic and manual review separately in the task handoff.
4. If an existing source identity is intentionally synchronized after reviewing existing translations, update only the reviewed keys after acceptance. Do not register all missing lock records or remove old records merely to make a count zero. Commit only intended catalogue/lock changes.

The runtime currently has 21 catalogues including English; that is not the same as the 19 automatic Lara targets. A successful automatic run does not establish that `be-Latn` was reviewed. Source/lock `new` or `deleted` counts alone do not establish untranslated copy. No translation call is needed for a documentation-only terminology edit with unchanged English UI source.

## Tests and quality gates

```sh
pnpm lint
pnpm exec tsc --noEmit
pnpm test
pnpm test:coverage
cargo test --manifest-path src-tauri/Cargo.toml
cargo llvm-cov --manifest-path src-tauri/Cargo.toml --no-clean --fail-under-lines 85
pnpm playwright:smoke
pnpm playwright:regression
pnpm codacy:gate
pnpm l10n:validate
```

Frontend coverage must reach the configured 70% thresholds; Rust line coverage must reach 85%. Core Playwright smoke protects open/create/save/delete, search, links and Git/conflict flows. Native UI changes also require mouse-driven and implemented keyboard-flow QA. Browser mocks are not native acceptance.

CodeScene is optional. Codacy local analysis is required for code changes, including complete before/after file scans, analyzer identity/completion and zero new findings. The differential gate compares with `origin/main` or an explicitly verified push base; missing refs fail closed. Historical exceptions do not authorize new bypasses. Follow the current [AGENTS.md](../AGENTS.md), [ADR-0208](adr/0208-local-quality-gates-and-main-branch.md) and hook implementation.

Local commits run the lightweight pre-commit hook. Normal verified delivery pushes directly to `origin/main`; do not skip hooks. The pre-push hook prefers Chunk sidecars and provides a local fallback. CircleCI remains the independent authoritative outer loop. See [.circleci/README.md](../.circleci/README.md) for contexts, publication controls and configuration validation.

```sh
chunk validate --list
chunk auth set circleci
chunk sidecar setup --name ink-hooks
chunk validate --remote lint
```

Keep independent checks on separate sidecar lanes. Remote validation synchronizes the checkout; do not race multiple syncs against the same sidecar. Native macOS QA stays on the host. Use `INK_PREPUSH_LOCAL=1` only to select the existing local check path, not to bypass checks.

## Fixtures and documentation

Use `demo-documents/` for manual QA; remove test residue before delivery. Browser tests should use owned temporary copies of `tests/fixtures/document-folder/`. The larger synthetic fixture is generated by `scripts/generate_demo_documents.py` into ignored `generated-fixtures/`; never replace the curated fixture with it.

```sh
pnpm docs:dev
pnpm docs:build
pnpm agent-docs
pnpm perf:test
pnpm perf
```

`site/` feeds both VitePress and generated agent docs. The separate `website/` has its own package/build and content. Do not hand-edit generated agent docs. Performance measurement and budgets are documented in [PERFORMANCE.md](PERFORMANCE.md).

All enduring contracts belong in formal documentation. Private plans, scanner reports and QA evidence live outside the public documentation set; see [documentation maintenance](README.md). New UI strings require translation and validation; document-only edits do not require translating interface catalogues.

## Terminology changes

Change producer/consumer contracts together: command manifest, registry, native registration, browser adapters and window routing. Do not add old command aliases or dual reads merely to complete a rename. Preserve current-format window restoration and pending-save recovery.

A literal `Note` in user frontmatter, BlockNote, Release Notes, Mermaid syntax, a stable analytics event or a negative legacy test is not automatically a defect. Preserve source bytes and intentional external identities. See [TERMINOLOGY.md](TERMINOLOGY.md).

## Release boundaries

Updates are disabled in `src/shared/documentEdition.json`, and configured CI jobs do not prove published downloads. The code retains platform-specific support and packaging, but source inspection or a macOS build does not establish Windows/Linux/mobile acceptance. Track remaining public-build and release prerequisites in [DEVELOPMENT-STATUS.md](DEVELOPMENT-STATUS.md).

### Local proxy and loopback QA

When HTTP(S)_PROXY is configured, keep `127.0.0.1`, `localhost` and `::1` in both `NO_PROXY` and `no_proxy`, preserving existing exclusions. Playwright's Node readiness check follows proxy environment settings; without a loopback exclusion it can accept a proxy response as an existing server while Chromium's direct connection is refused. Use command-scoped exclusions for local smoke runs (and the same environment for a normal Git push):

```bash
NO_PROXY="127.0.0.1,localhost,::1,${NO_PROXY:-}" no_proxy="127.0.0.1,localhost,::1,${no_proxy:-}" pnpm playwright:smoke
```

This changes only routing for local test endpoints; it does not disable TLS verification, alter remote proxy settings or skip release gates.
