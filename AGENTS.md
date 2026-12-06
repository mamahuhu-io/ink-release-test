# AGENTS.md — Ink

Ink is a local-first desktop document editor for macOS, Windows and Linux, built with Tauri, React and Rust. This file is the shared instruction set for contributors and coding agents.

## Ground rules

- Ink is licensed AGPL-3.0-or-later and derives from Tolaria. Preserve `LICENSE`, `trademarks.md` and upstream notices.
- Work on a branch and open a pull request. Do not push directly to `main`.
- Use focused commits: `feat:`, `fix:`, `refactor:`, `test:`, `docs:`.
- Never commit secrets, local configuration, build output, coverage or unrelated fixtures.
- Use `demo-documents/` for manual testing and revert fixture edits before committing.

## Before changing code

- Read the issue or pull request fully, including review comments.
- Check `docs/adr/` for decisions that constrain the change.
- Read `docs/ARCHITECTURE.md` and `docs/ABSTRACTIONS.md` before structural work.
- For UI work, reuse existing components, assets and design tokens first.

## Tests and quality

- TDD: Red → Green → Refactor, one cycle per commit. For bug fixes, write a failing regression test first. Pure CSS/layout changes are exempt.
- Tests must be isolated, deterministic, fast, behavioral, structure-insensitive, specific and predictive.
- Add targeted coverage next to the changed code; do not rely only on broad E2E coverage.
- Fix flaky tests before adding new ones.

Run before opening a pull request:

```sh
pnpm lint
pnpm exec tsc --noEmit
pnpm test
pnpm test:coverage   # frontend lines ≥ 70%
cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml
cargo llvm-cov --manifest-path src-tauri/Cargo.toml --no-clean --fail-under-lines 85
```

Rust line coverage must stay ≥ 85%. CI is authoritative.

Playwright smoke tests cover core flows:

```sh
pnpm dev --port 5201 &
BASE_URL="http://localhost:5201" npx playwright test tests/smoke/<slug>.spec.ts
```

## Localization

All user-facing copy lives in `src/lib/locales/en.json`. Add English first, then update every target catalogue listed in `lara.yaml`:

```sh
pnpm l10n:translate   # maintainers; requires Lara credentials
pnpm l10n:validate
```

Keep placeholders and product names unchanged. `be-Latn` is maintained manually.

## Product analytics

Emit a PostHog event for meaningful new user actions. Use stable names and safe metadata only; never include PII or note content. If no event is needed, explain why in the pull request.

## UI components

Use shadcn/ui and existing Ink components instead of raw form controls.

| Need | Use |
|---|---|
| Text input | `Input` from shadcn/ui |
| Dropdown/select | `Select` from shadcn/ui |
| Date picker | `Calendar` + `Popover` from shadcn/ui |
| Button | `Button` from shadcn/ui |
| Autocomplete | Existing combobox components in `src/components/` |
| Toggle/switch | `Switch` or `ToggleGroup` from shadcn/ui |
| Dialog/modal | `Dialog` from shadcn/ui |

Follow Ink's visual language and design tokens. A deliberate new pattern needs maintainer design review.

## Documentation and ADRs

- ADRs live in `docs/adr/`. Add one for a new dependency, storage strategy, platform target, core abstraction or cross-cutting pattern.
- Do not rewrite an accepted ADR; supersede it with a new one.
- Update `docs/ARCHITECTURE.md`, `docs/ABSTRACTIONS.md` and `docs/GETTING-STARTED.md` when commands, components/hooks, data models or integrations change.

## macOS / Tauri notes

- `Option+N` produces special characters on macOS; use `e.code` or `Cmd+N`.
- Tauri menu accelerators: `MenuItemBuilder::new(label).accelerator("CmdOrCtrl+1")`.
- `app.set_menu()` replaces the entire menu bar.
- `mock-tauri.ts` swallows Tauri calls; it is not a substitute for native testing.

## Diagrams

Prefer Mermaid (`flowchart`, `sequenceDiagram`, `classDiagram`, `stateDiagram-v2`). Use ASCII only for spatial wireframes.
