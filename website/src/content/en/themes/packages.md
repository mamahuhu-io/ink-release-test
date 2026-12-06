# Theme Folders And Fonts

## Folder Structure

Use a version 2 folder for declared fonts and supported editor CSS. Keep resources together and use relative ASCII paths. The smallest package does not need fonts: `fonts: []` is valid.

```text
my-theme/
  theme.json
  editor.css
  LICENSE
```

Use this `theme.json` with the stylesheet below:

```json
{
  "schemaVersion": 2,
  "id": "my-folder-theme",
  "name": "My Folder Theme",
  "variants": {
    "light": { "colors": { "surface-editor": "#faf8f3" } },
    "dark": { "colors": { "surface-editor": "#242320" } }
  },
  "fonts": [],
  "styles": { "editor": "editor.css" },
  "editor": { "fontSize": 16, "lineHeight": 1.8 }
}
```

```css
.ink-content .ink-heading[data-level="2"] {
  border-bottom: 1px solid var(--border-default);
  padding-bottom: 0.5em;
}
.ink-content .ink-quote {
  border-left: 3px solid var(--accent-blue);
  padding: 10px 15px;
}
```

## Add Local Fonts

Put font files in a `fonts/` directory and declare each face in the manifest. A declaration has `family`, `src`, optional `weight` (default 400) and `style` (normal or italic). For example, the resource path may be `fonts/regular.woff2`; it must actually exist in the folder. Use the declared family in `editor.fontFamily` or supported CSS, with system fallbacks for missing characters.

WOFF2, WOFF, TTF and OTF are supported; TTC is not. Registering a theme font does not install it into the operating system. Chinese glyphs may still use system fallback. Include the font's redistribution license and keep author/source attribution when sharing.

## Styles And Appearance

`styles.editor` applies to both appearances; optional `styles.light` and `styles.dark` apply to their respective modes. Order is app defaults → JSON typography → common editor CSS → current appearance CSS. Only public Ink selectors and accepted presentation properties are supported; use the [reference](/docs/themes/reference/), not internal editor classes.

The current extended contract uses `schemaVersion: 2` with `contractVersion: 1` for mode-specific typography and additional presentation roles. Older builds may reject that field. The minimal example above deliberately avoids extended features; do not add a contract marker without checking your target build.

## Import And Share

Choose **Import theme folder** and select the directory containing `theme.json`. Import copies resources; editing the original folder does not update the installed copy. In the desktop app, open the installed theme folder, edit with a backup, then **Reload themes**. Same-ID folder replacements ask for confirmation; a folder cannot replace a legacy JSON theme with that ID.

If distributed as ZIP, unzip it first: Ink does not directly import ZIP archives. Do not package unrelated files or unlicensed fonts. Network fonts, external URLs, path traversal, symlinks and automatic file watching are unsupported. Theme CSS is screen-only; identical PDF appearance is not promised. See the [usage guide](/docs/guides/manage-display-preferences/) for recovery.
