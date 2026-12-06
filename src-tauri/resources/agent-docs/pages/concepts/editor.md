# Editor

Source: concepts/editor.md
URL: /concepts/editor

# Editor

Rich text and Source edit the same Markdown document. Use the mode control in the document row or `Cmd/Ctrl+\` to switch. Some text formats and previews have different available actions.

## Rich Text

Use headings, lists, checklists, tables, code blocks, callouts, images, Mermaid diagrams and math while keeping text on disk. The slash menu inserts blocks; **Paragraph** and **Format** offer document formatting actions.

Headings and lists can collapse sections. Block selection supports moving, copying and deleting blocks. See [Use The Rich Editor](/guides/use-rich-editor) for the detailed workflow.

## Source

Source mode displays the file text directly. Use it for exact Markdown, optional YAML, fenced blocks and content that needs manual inspection. Invalid YAML is highlighted. Rich-text formatting commands are disabled when they do not apply to the active mode.

## Navigation And Search

Use document tabs to switch files and **Outline** to jump between headings. `Cmd/Ctrl+F` finds text in the current document; **Edit → Replace** opens replacement when supported by the active editor. Folder content search uses `Cmd/Ctrl+Shift+F`.

## Appearance And Statistics

[Appearance settings](/guides/manage-display-preferences) provide theme modes, custom Ink JSON themes and writing width. The document status area exposes document statistics; selected-text statistics refer to the selection rather than the whole file.

## Extended Content

Existing spreadsheet files and HTML blocks have retained format-specific renderers. They do not require a type sidebar or relationship system. See [Existing Documents](/reference/existing-documents), [Spreadsheets](/concepts/spreadsheets) and [HTML Blocks](/guides/use-html-blocks).