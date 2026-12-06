# Pinned dependency sources

## JavaScript installation and patches

The root project and `mcp-server/` form the pnpm workspace. Install them from the repository root with `corepack pnpm install --frozen-lockfile`; `package.json#packageManager` and CI select pnpm 10.33.0. The root `pnpm-lock.yaml` is their single installation lock. Run MCP tests with `pnpm --filter ink-mcp-server test`; do not generate a separate npm lock in `mcp-server/`.

`pnpm-workspace.yaml#patchedDependencies` is the single configuration source for the seven retained local patches under `patches/`. Removing a redundant direct package declaration does not authorize deleting a patch or a package still required transitively. The renderer imports UI primitives through `radix-ui`; update checks use Ink's native commands and retain the Rust updater plugin.

`website/` remains a separate npm project with its own `package-lock.json`. Its React integration and documentation renderer are independent consumers; the root project's unused dependency cleanup does not remove their requirements.

## Native dependency source

`tauri-plugin-updater` retains explicit `rustls-tls` with default features disabled. Its optional v1 `zip` compatibility path is unused by this unreleased Tauri v2 product; the lock therefore contains no zip crate. No updater, HTTP/TLS or compiler version is upgraded by this feature selection. Supported native payloads and release validation are defined in [ADR-0212](adr/0212-native-v2-updater-artifacts.md).

The checked-in `src-tauri/Cargo.toml` patches crates.io glib to the public GitHub source `https://github.com/mamahuhu-io/glib-ink.git`, pinned at revision `96286c4a45945c292e98c06b5cda5d978664929b`. Cargo.lock records that Git identity. The dependency is not resolved from an unpinned branch. The checked-out source is identical to the earlier private pin except for an added `.gitignore`; no glib source file changed in the move. See [ADR-0221](adr/0221-public-github-glib-patch-source.md) for the hosting decision.

[ADR-0207](adr/0207-fixed-glib-variant-iterator-backport.md) records why the GTK 0.18/Tauri dependency chain uses a minimal VariantStrIter backport rather than a broad upgrade. The original glib 0.18.5 release archive SHA256 is `233daaf6e83ae6a12a52055f568f9d7cf4671dabb78ff9560ab6da230ce00ee5`; the owned source retains its version/licenses and the reviewed mutable out-pointer fix. That decision is historical provenance, not a fresh advisory disposition or a new validation result.

The Git source is public and readable over HTTPS; build hosts need no repository credentials. Do not embed keys/tokens or disable host verification. If Cargo's built-in Git client cannot use the host network configuration, use the machine's Git CLI:

```sh
CARGO_NET_GIT_FETCH_WITH_CLI=true cargo fetch --locked --manifest-path src-tauri/Cargo.toml
```

The repository contains a Linux-only optimized regression target:

```sh
cargo test --locked --manifest-path src-tauri/Cargo.toml --test glib_variant_str_iter \
  --config profile.test.package.glib.opt-level=3 -- --test-threads=1
```

A macOS run with zero applicable tests does not validate that Linux path. A version scanner can still flag glib 0.18.5; source evidence and actual advisory handling remain separate checks. This documentation cleanup changes neither the dependency nor scanner policy.

The public GitHub source removes the previous private-access prerequisite for arbitrary contributors. A clean public checkout still needs its own build verification before delivery claims are made. Private integration logs are not required to understand this contract.
