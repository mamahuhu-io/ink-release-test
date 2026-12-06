# Appearance And Themes

## Appearance Mode

Choose **Light**, **Dark** or **System** in Settings. System follows the operating system appearance. Mode actions are also available through the command palette. Appearance mode and writing theme are separate choices: a theme can provide both light and dark variants.

## Choose A Writing Theme

In Settings, use **Writing theme** to select an installed theme. Ink includes **Ink**, **Paper** and **Slate**. Paper uses a warm palette and serif writing font; Slate uses a cooler palette. The selected theme can change colors and writing typography without changing your Markdown content.

Theme resources and the selected theme belong to the current installation, separately from documents. They are not automatically included when you share a document or synchronize its folder. Fonts may look different across systems when a requested font is unavailable.

## Import A JSON Theme

1. Obtain a JSON theme made for Ink.
2. Open Settings and choose **Import JSON theme**.
3. Select the JSON file. After a successful import, the theme is applied and appears in **Writing theme**.

A JSON theme can configure supported colors and typography, including font family, size, line height and writing width. A font family name uses fonts available on your device; a JSON file alone does not bundle font files. An existing theme ID cannot be imported again through the JSON importer: use a distinct ID for a separate theme.

## Import A Theme Folder

1. Keep the complete Ink theme folder together, including its `theme.json` manifest and declared resources.
2. In Settings, choose **Import theme folder**, then select that folder.
3. If a theme with the same ID already exists, review the replacement prompt. Confirm to replace it, or cancel to keep the installed version.

A folder theme cannot replace an existing legacy JSON theme with the same ID; use a different ID in that case.

Theme folders can include declared local fonts and supported editor CSS, with light and dark styles. Import the folder rather than only its manifest when it contains resources. Fonts without the required characters fall back to available system fonts. Only Ink's supported styling contract is accepted; a theme does not grant arbitrary control over the application interface.

## Restore And Reload Themes

**Restore default theme** selects the built-in Ink theme. It does not delete your documents or uninstall imported themes. **Reload themes** refreshes the installed theme library. In the desktop app, **Open theme folder** locates this installation's theme library.

## When Import Does Not Work

- Check that the file or folder is an Ink theme. CSS from another editor, including Typora, is not directly importable; it must first be adapted to Ink's format and supported styles.
- For a folder theme, keep all declared resources at their expected relative paths. Missing fonts, invalid styles or an invalid manifest can prevent import.
- Check the import error before trying again. A failed import should not be treated as a successfully installed theme. If a theme does not suit your writing, restore the default.
- If Chinese glyphs look different from the preview, the supplied font may not include them; system fallback is expected. Theme styling does not imply identical PDF export appearance.

## Writing Width And Zoom

Use the document controls to change writing width where available, and Settings for the default width. Use `Cmd/Ctrl+=`, `Cmd/Ctrl+-` and `Cmd/Ctrl+0` for application zoom.

## Visible Panels

Use **View** to toggle Files, Outline, Document history and AI independently. Document tabs stay in the top row. The old type-sidebar pluralization and All Notes category settings are not part of the document interface.
