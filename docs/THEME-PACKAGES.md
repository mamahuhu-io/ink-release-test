# Theme folders, fonts and editor CSS

In **Settings → Appearance → Writing theme**, use **Import theme folder** and
select the folder containing `theme.json`. Keep the whole directory together.
The existing **Import JSON theme** action remains for version 1 files.

The import copies resources into Ink's theme directory. Editing the original
download does not change an installed theme. Open the installed theme directory,
edit its files, then use **Reload themes**. A duplicate package asks before
replacement. Native replacements retain one `.id.backup` directory; legacy JSON
themes use a separate ID and cannot be replaced by a package.

## Manifest

```json
{
  "schemaVersion": 2,
  "id": "my-theme",
  "name": "My theme",
  "variants": {
    "light": { "colors": { "surface-editor": "#ffffff" } },
    "dark": { "colors": { "surface-editor": "#202020" } }
  },
  "fonts": [
    { "family": "My Sans", "src": "fonts/regular.woff2", "weight": 400, "style": "normal" }
  ],
  "styles": { "editor": "editor.css", "light": "light.css", "dark": "dark.css" },
  "editor": { "fontFamily": "'My Sans', 'PingFang SC', sans-serif", "fontSize": 16, "lineHeight": 1.6 },
  "sourceEditor": { "fontFamily": "'SF Mono', monospace", "fontSize": 15, "lineHeight": 1.6 }
}
```

`fonts` is required, and may be `[]`. Stylesheets are optional. Font weight defaults
to 400, style to normal; italic is supported. Declare separate files for different
weights. The app registers local font bytes without installing them into the OS.
Font aliases work in JSON fontFamily values and CSS font-family declarations.
Missing glyphs use fallback fonts; broken font files fail preparation, preserving
the current theme. Font preparation has a 10-second timeout per face.

Paths are relative to the theme folder, with simple ASCII filenames. Absolute
paths, parent traversal, symlinks and network URLs are rejected. WOFF2, WOFF, TTF
and OTF are accepted (not TTC). There are no downloads or raw @font-face rules.
Include the appropriate font licenses when sharing a package.

## CSS contract

All selectors start with `.ink-content`. This is a public **virtual selector**:
Ink translates it and the elements below into scoped editor selectors. Do not
target BlockNote classes, the page root or app controls.

| Public selector | Target |
| --- | --- |
| `.ink-content` | Rich-editor root |
| `.ink-paragraph` | Paragraph text |
| `.ink-heading` / `.ink-heading[data-level="2"]` | All headings / one level, 1–4 |
| `.ink-quote` | Blockquote |
| `.ink-link`, `.ink-wikilink` | Links and wikilinks |
| `.ink-bold`, `.ink-italic`, `.ink-strike` | Inline emphasis |
| `.ink-inline-code`, `.ink-code-block` | Inline code / code-block shell |
| `.ink-list-item`, `.ink-task-item`, `.ink-task-box` | Lists and task checkboxes |
| `.ink-table` | Table; may be followed by thead, tbody, tr, th, td |
| `.ink-image`, `.ink-divider` | Images / horizontal rules |
| `.ink-formula`, `.ink-diagram`, `.ink-whiteboard` | Rendered block's outer shell |

Selectors support comma-separated rules, descendants, spaced ` > ` combinators,
`:hover`, `:first-child`, `:last-child`, and `:nth-child(odd/even)` on ordinary
public elements. Arbitrary attributes, pseudo-elements, selectors and nesting are
not accepted. Use simple rules rather than a CSS framework output.

```css
.ink-content { --theme-quote-bg: #edf8f2; }
.ink-content .ink-heading[data-level="2"] {
  border-bottom: 1px solid var(--border-default);
  padding-bottom: 0.5em;
}
.ink-content .ink-quote {
  background-color: var(--theme-quote-bg);
  border-left: 4px solid #42b983;
  padding: 10px 15px;
  font-style: normal;
}
```

Supported properties: color, background-color, font-family/size/weight/style,
line-height, letter-spacing, word-spacing, text-align, text-decoration and its
color/style/thickness, text-underline-offset, border and per-side borders,
border-color/width/style/radius, padding/margin and their per-side forms,
max-width, box-shadow, list-style-type, accent-color.

Custom properties must start with `--theme-` and contain a hexadecimal color.
`var()` may reference these and Ink's public color tokens. It cannot reference
private application variables. CSS font sizes allow 8–96px or em/rem equivalents;
line height is unitless 1–3. Common spacing is limited to 160px or equivalent;
content width to 2400px. Unsupported units and excessive values fail validation.
The explicit wide-document setting wins over theme max-width.

Order: application defaults → JSON typography → editor.css → current mode CSS.
The app translates code-shell colors into its internal variables so existing
editor rules do not swallow them. Syntax token colors for rich code blocks remain
the app's existing palettes. Source mode uses `sourceEditor` and semantic colors,
not the rich-content CSS selectors.

No @import, @font-face, media queries, keyframes, url(), !important, positioning,
z-index, display/visibility, pointer-events, user-select or generated content.
Unsupported rules report their stylesheet and location. Theme CSS is screen-only
and excluded from Ink's PDF export mode. Printing keeps the existing app layout.

## Limits and example

- Manifest and each CSS file: 128 KiB.
- Each font: 30 MiB; whole package: 100 MiB; up to 32 faces.
- One package contains both light and dark modes.
- No ZIP import, live file watching, network fonts, or Typora compatibility.

See [Vue package](themes/vue-package/theme.json) for a complete example and
[legacy JSON themes](CUSTOM-THEMES.md) for the original format.

## Versioned presentation extensions

Schema version 2 can additionally declare `contractVersion: 1`. The accepted extension version and selector mapping are defined by [themeContract.json](../src/lib/themes/themeContract.json); variant-specific typography is validated by [themeSchema.ts](../src/lib/themes/themeSchema.ts). The extension includes additional public callout/highlight/list selectors. Do not infer support for arbitrary selectors or CSS from a rendered block name.

[adaptation-package](themes/adaptation-package/theme.json) is the checked-in extension example and a browser-test input. The base version 2 example above remains valid without this optional extension.
