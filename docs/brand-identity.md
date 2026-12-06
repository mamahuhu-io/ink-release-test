# Ink brand identity and assets

The checked-in mark is the V7 A original connected `ink` lettering. Its editable path-based SVG masters are `src/assets/ink-icon.svg` and `src/assets/ink-icon-dark.svg`; native source vectors live at `src-tauri/icons/icon-source.svg` and `icon-source-dark.svg`. Keep these existing canonical locations. The source and export history are retained privately; these canonical source paths remain public and self-contained.

## Checked-in use

`src-tauri/tauri.conf.json` lists the bundle icons in `src-tauri/icons/`. `src-tauri/src/app_icon.rs` selects dedicated light/dark runtime PNGs from `src-tauri/icons/{macos,windows,linux}/` at compile time. Keep static package and runtime resources coherent when changing icons; a new design package does not itself update those consumers.

The user guide uses assets under `site/public/`; its VitePress configuration and Markdown pages define which images are displayed. The separate website uses `website/public/`. Check actual references before changing either set. Do not infer image content from filenames or automatically recolor third-party marks and note attachments.

## Source and export method

The V7 A vector was traced/smoothed from the owner-selected raster concept; it contains editable paths rather than an embedded bitmap or a font dependency. The light/dark SVGs are the maintained source. Existing native PNG/ICO/ICNS exports remain checked in for reproducible application packaging.

There is no checked-in complete cross-platform icon generation script for the historical resource packages. For a future export task, render the canonical vectors with explicit platform geometry, output to a temporary directory, verify size/alpha/color space and container frames, then selectively integrate resources with native QA. Do not overwrite all platforms with one common square raster or claim exact reproduction from an undocumented generator. Preserve source provenance when building that toolchain.

The platform-specific exports were adopted in cfcfc4ff: desktop bundle/runtime icons, the iOS legacy AppIcon catalog, Android launcher resources and web favicons are checked in. That batch records a macOS build and local installation, while other native platform and visual acceptance remain separate. The in-app mark and historical vector masters are distinct from platform package geometry; keep their provenance intact.

## Provenance and notices

Ink derives from the upstream project; preserve [LICENSE](../LICENSE), [trademark policy](../trademarks.md), original copyright notices and third-party asset/font licenses. Upstream product names can appear in attribution and historical decisions without becoming Ink product claims. Third-party agent/logo sources are documented in [public/ai-agent-icons/SOURCES.md](../public/ai-agent-icons/SOURCES.md).

The selected raster concept and full design/export history are retained in the private archive. A separate standalone brand-asset license has not been established by this cleanup; do not invent one or claim that third-party marks are Ink-owned. Confirm the intended brand reuse terms before public publication.

## Verification

Run `pnpm brand:check` for the active source/configuration identity audit. This checks text and filenames; it does not perform OCR or pixel comparison. An icon integration also requires actual build/launch and native appearance checks. Existing historical scan and installation records are not current acceptance or release proof. CodeScene is optional; follow current AGENTS.md for local Codacy and other required gates.
