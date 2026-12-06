# Theme Style Reference

## Manifest And Color Fields

Version 1 is a JSON theme; version 2 adds declared fonts and stylesheets. Both need an ID, name and at least one light/dark variant containing `colors`. Version 2 requires a `fonts` array, which may be empty. The extended `contractVersion: 1` marker requires schema version 2 and a compatible Ink build.

IDs start with a lowercase ASCII letter and use lowercase letters, digits and hyphens, up to 64 characters. `default`, `ink-paper` and `ink-midnight` are reserved. Names must contain text and be at most 80 characters. Colors use 3/4/6/8-digit hexadecimal values, not arbitrary CSS expressions.

Common roles include `surface-app`, `surface-editor`, `surface-sidebar`, `surface-panel`, `text-primary`, `text-heading`, `accent-blue` and `border-default`. For the complete current vocabulary, the repository's `src/lib/themes/colorTokens.json` is authoritative. Unknown fields are rejected; missing values inherit defaults for the current appearance.

## Typography And Bounds

JSON typography sections include `editor`, `headings`, `lists`, `checkboxes`, `inlineStyles`, `blockquote`, `table` and `horizontalRule`. Folder themes can also use `sourceEditor`. Supply only supported properties; nested fields follow the repository's `src/theme.json`. Heading entries cover h1–h4.

| Setting | Accepted range |
| --- | --- |
| Font size | 8–96 px |
| Line height | 1–3 |
| Font weight | 100–900 |
| Editor maximum width | 320–2400 px |
| Letter spacing | −4–12 px |
| Other numeric spacing | 0–160 px |

Explicit wide-document settings take precedence over theme width. Source mode has its own typography; rich-editor CSS is not a general source-editor styling API.

## Public Editor CSS

Every selector starts with `.ink-content`, a virtual public root compiled to Ink's editor. Common roles include `.ink-paragraph`, `.ink-heading`, `.ink-quote`, `.ink-link`, `.ink-wikilink`, `.ink-inline-code`, `.ink-code-block`, `.ink-table`, `.ink-list-item`, `.ink-task-item`, `.ink-image` and `.ink-divider`.

Supported presentation properties include colors, font family/size/weight/style, line height, text alignment/decoration, borders, padding, margins and maximum width. Use simple descendant rules; arbitrary selectors, internal classes, nested rules, pseudo-elements, layout positioning and at-rules are not accepted. URLs, remote resources and `!important` are not accepted. The exact versioned vocabulary lives in `src/lib/themes/themeContract.json`; newer selectors require a compatible target build.

Color custom properties start with `--theme-` and contain hexadecimal colors. `var()` may refer to those properties or public Ink color tokens. For a complete working example, see [theme folders](/docs/themes/packages/).

## Resource Limits And Compatibility

| Resource | Limit |
| --- | --- |
| Manifest | 128 KiB |
| Each CSS file | 128 KiB |
| Each font file | 30 MiB |
| Complete package | 100 MiB |
| Declared font faces | 32 |

Ink validates imported data and declared resources. Font appearance depends on available glyphs and fallbacks. CSS can style code-block shells without promising arbitrary syntax-token palettes; renderer internals are not public CSS targets. Theme CSS does not reproduce itself in PDF export. Arbitrary Typora CSS, direct ZIP import and online fonts are unsupported.

Before sharing, test both appearances, imports, typography and a representative document with your target Ink build. Include source attribution and any font licenses. Return to [theme creation](/docs/themes/create/) or the [usage guide](/docs/guides/manage-display-preferences/) for practical steps.
