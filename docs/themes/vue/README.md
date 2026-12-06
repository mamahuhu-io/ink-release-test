# Vue for Ink

A Vue-inspired writing theme with light and dark appearances. Import it once and it follows the app appearance setting; it is not two derived themes.

## Usage

In **Settings → Appearance → Writing theme → Import theme**, select `ink-vue.json` from this directory, then choose light, dark or system.

| Appearance | Editor | Body text | Accent |
| --- | --- | --- | --- |
| Light | White `#ffffff` | Blue-grey `#34495e` | Vue green; links darkened to `#23835a` |
| Dark | Charcoal `#1f1f1f` | Light grey `#eeeeee` | Vue green `#42b983` |

Body text is 16px with 1.6 line height and a maximum content width of 860px; the original heading scale, green blockquote rule and compact tables are preserved. Each appearance configures all 85 public color variables, including the app sidebar, menus, selection states and editor surface.

Fonts prefer locally installed Source Sans Pro / Ubuntu, with Inter and CJK system font fallbacks. No fonts are downloaded and no font binaries are bundled.

## Scope and provenance

Adapted from the user-provided `typora-vue-theme-master/vue.css` and `vue-dark.css`:

- [blinkfox/typora-vue-theme](https://github.com/blinkfox/typora-vue-theme)
- The upstream project notes that its dark variant comes from [MamoruDS/typora-vue-dark-theme](https://github.com/MamoruDS/typora-vue-dark-theme)

The upstream Apache-2.0 license is retained in `LICENSE`. The JSON in this directory adapts the theme to Ink theme variables; it is not a Typora CSS-compatible file. Light-mode links and some secondary text are darkened for readability, and app-control colors are supplemented for Ink.

Ink's current theme format does not support arbitrary CSS: the original theme's H2 underline, blockquote background and custom CSS selectors are not part of this adaptation. Rich-text code blocks keep the app's own syntax highlighting; the source editor uses the public syntax color variables.

## Verification

Validated with the app's actual `parseTheme` / `themeVariables`: 85 color variables and 136 final theme variables per appearance. This directory contains theme data, documentation and the license only; it does not modify application code.

Browser acceptance passed on 2026-09-24: the JSON was imported through Settings, light and dark were switched with the mouse, the theme ID, editor background and 16px body text were confirmed, and screenshots of both appearances were checked. A temporary test vault was used and user notes were not modified. Native app acceptance was not performed in that pass.

Current theme import contracts: [CUSTOM-THEMES.md](../../CUSTOM-THEMES.md) and [THEME-PACKAGES.md](../../THEME-PACKAGES.md). Retain the `LICENSE` in this directory.
