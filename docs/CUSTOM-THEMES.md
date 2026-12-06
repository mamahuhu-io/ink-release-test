# Ink custom themes (version 1 JSON)

Open Settings → Appearance → Writing theme. Ink, Paper and Slate are built in.
The theme choice is independent of Light / Dark / System. Choosing a theme applies
it immediately; Restore default theme selects Ink without changing the appearance
mode. Themes are installation-local and never change Markdown content.

This page describes the version 1 JSON format. For version 2 local fonts and constrained editor CSS, see [theme packages](THEME-PACKAGES.md).

## Import and edit

Use Import JSON theme to select a `.json` file, or put the file in the directory
opened by Open theme folder and choose Reload themes. Import copies the theme to
this directory and selects it. Imported file names become `<id>.json`; direct
file edits must retain the matching ID. Re-importing an existing ID is rejected
instead of silently overwriting it. Edit its installed file and reload, or assign
a new ID before importing another version. Themes reload when the app regains
focus; changes selected in other native windows are broadcast to all windows.

Start with [paper-example.json](themes/paper-example.json). Use a UTF-8 JSON object
of at most 128 KiB. The required fields are `schemaVersion: 1`, `id`, `name` and
`variants`. IDs start with an ASCII lowercase letter and contain only lowercase
letters, digits and hyphens (maximum 64 characters). `default`, `ink-paper` and
`ink-midnight` are reserved. Names must be nonempty and at most 80 characters.
At least one of `variants.light` or `variants.dark` must exist, each containing a
`colors` object. Missing colors inherit Ink's corresponding built-in appearance;
a missing dark variant does not reuse a light palette in dark mode.

## Supported colors and typography

Color keys are listed in [colorTokens.json](../src/lib/themes/colorTokens.json).
They include surfaces, text, borders, interaction states, accents, feedback,
source-editor syntax and diff roles. Values must be hexadecimal colors with
3, 4, 6 or 8 digits. No CSS expressions, URLs, imports or scripts are accepted.

Optional typography sections mirror [src/theme.json](../src/theme.json): `editor`,
`headings`, `lists`, `checkboxes`, `inlineStyles`, `blockquote`, `table` and
`horizontalRule`. Supply only the properties to override. The current editor
supports heading theme entries h1–h4. Array properties are not configurable.

- Font size: 8–96 px; line height: 1–3; font weight: 100–900.
- Editor max width: 320–2400 px. Explicit wide-document mode takes precedence.
- Letter spacing: −4–12 px. Other numeric dimensions/spacing: 0–160 px.
- Font families use installed local fonts and CSS fallback family names. Letters,
  numbers, whitespace, quotes, commas, hyphens and underscores are allowed.
- Color-valued typography properties may use a hex color. Other string properties
  currently accept their default literal only; unknown keys are rejected.

Fonts/assets are not bundled or downloaded. Source editing keeps its monospace
font, adopting theme font size/line height and semantic colors. Rich code blocks
retain the existing GitHub light/dark syntax palettes; Mermaid diagrams follow
Ink's diagram theme tokens, with per-note `classDef`/`style` directives remaining
local overrides. Their custom palettes are outside this initial format.
Existing PDF print styling is retained; exact on-screen theme reproduction in
PDF is not promised by this version. There is no arbitrary CSS or Typora theme
compatibility; version 2 supports only its documented constrained CSS contract.

## Storage and recovery

Native data lives in the existing Ink application config directory's `themes/`
subdirectory: one JSON file per theme, plus `selected.txt`. This is separate from
`settings.json`, which still owns Light / Dark / System. Imports and selection
writes are atomic; theme imports refuse replacement. Symlink files, invalid IDs,
invalid JSON and oversized files are rejected. Schema validation occurs before
renderer application, including files manually copied into the theme directory.

If a selected theme disappears or fails validation, Ink displays a warning and
uses its default theme. Other valid installed themes remain available. If a valid
but unreadable palette makes the UI unusable, quit Ink, set `selected.txt` to
`default` in the theme directory and restart. Disk I/O
failures are reported and do not erase the currently loaded theme. A bounded,
validated color mirror in localStorage supplies the startup background; the disk
library is authoritative after loading. Browser development uses localStorage
for the library instead of native file commands.

Theme switching updates variables without re-creating the editor. Regression
coverage verifies typed content and undo history survive switching. Only theme
source (`builtin` / `custom`) and coarse outcomes are tracked; file paths, names,
IDs and theme contents are not sent to analytics.
