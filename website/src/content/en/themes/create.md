# Create Your First Theme

## Start With A Small JSON File

An Ink theme changes presentation, not Markdown content. Start with a version 1 JSON file when you only need colors and typography; use a [theme folder](/docs/themes/packages/) when you need bundled fonts or editor CSS.

Save this UTF-8 example as `my-writing-theme.json`. The ID is deliberately different from the built-in Ink, Paper and Slate IDs.

```json
{
  "schemaVersion": 1,
  "id": "my-writing-theme",
  "name": "My Writing Theme",
  "variants": {
    "light": { "colors": { "surface-editor": "#faf8f3", "text-primary": "#36332e", "accent-blue": "#8b5c2a" } },
    "dark": { "colors": { "surface-editor": "#242320", "text-primary": "#e7e2d9", "accent-blue": "#d8b078" } }
  },
  "editor": { "fontSize": 16, "lineHeight": 1.8, "maxWidth": 800 }
}
```

Missing values inherit Ink's defaults for the current appearance. A missing dark variant does not reuse a light palette in dark mode. One theme can contain both appearances; you do not need two separately named themes.

## Import And Check

In Settings → Appearance, choose **Import JSON theme**. Select the file; a successful import applies it. Test Light and Dark separately with a disposable document containing headings, links, lists, code and tables. Check contrast and long Chinese/English text, not just the background color.

A font family in JSON refers to available device fonts and fallbacks. It does not install or download a font. See the [usage guide](/docs/guides/manage-display-preferences/) for import and recovery steps.

## Iterate Without Changing Documents

The app copies imports into its installation-local theme library. Editing your original downloaded file does not update that copy. In the desktop app, use **Open theme folder**, edit the installed JSON while retaining its ID, then **Reload themes**. Keep a backup before editing. Re-importing the same JSON ID is rejected; use a new ID for a separate theme.

**Restore default theme** selects Ink. It does not delete your documents or remove imported themes. Sharing a Markdown file does not automatically share its theme.

## Next Steps

Read [theme folders and fonts](/docs/themes/packages/) for complete packages, and the [theme reference](/docs/themes/reference/) for accepted fields and limits. Themes from other editors require adaptation; Ink does not directly import arbitrary Typora CSS. These instructions describe the current implementation, so confirm compatibility with the Ink build you use before sharing a theme.

[Browse built-in themes](/themes/) to compare Ink, Paper and Slate before making your own.
