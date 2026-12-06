# Existing Documents

Source: reference/existing-documents.md
URL: /reference/existing-documents

# Existing Documents

Ink opens ordinary files and preserves their existing content. No metadata cleanup or special directory structure is required to start editing.

## Markdown And YAML

New documents use plain Markdown. Existing YAML remains user content and can be inspected or edited in Source. Do not remove fields solely because Ink does not expose a dedicated control for them; other tools may use them.

Opening a folder does not seed templates or migrate its Markdown. Ink stores its settings and sessions separately from document content.

## Links And Attachments

Use standard Markdown links for portable document references. Existing wikilinks are supported where the renderer recognizes them; check relative references when moving files outside Ink. Keep linked images and attachments with the documents they belong to.

## Supported Extended Content

The editor retains spreadsheet rendering for `_display: sheet` documents, fenced HTML previews, whiteboards and supported media previews. Their format-specific metadata belongs to the file. These formats do not require a knowledge-management workflow.

See [Spreadsheet File Format](/reference/spreadsheet-format), [HTML Blocks](/guides/use-html-blocks) and [Files And Media](/concepts/files-and-media). Use Source to inspect the original text when a format does not have a dedicated editing action.