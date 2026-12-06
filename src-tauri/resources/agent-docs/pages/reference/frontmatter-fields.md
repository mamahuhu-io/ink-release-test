# Frontmatter

Source: reference/frontmatter-fields.md
URL: /reference/frontmatter-fields

# Frontmatter

YAML frontmatter is optional in Ink. New Markdown documents do not need generated metadata; existing YAML is preserved as document content.

```md
---
title: Release notes
status: draft
---
# Release notes

Write here.
```

Use **Source** (`Cmd/Ctrl+\`) to inspect or edit YAML. Invalid frontmatter is highlighted to help locate syntax errors.

## Existing Special Formats

Some retained renderers read format-specific metadata, including `_display: sheet` and `_sheet` for spreadsheet files. Those fields are not required for ordinary writing; see [Spreadsheet File Format](/reference/spreadsheet-format) if you already use that format.

The old knowledge application also used fields such as `type`, `belongs_to`, `related_to`, `_sidebar_label` and `_pinned_properties`. Their presence in an existing file does not enable a type sidebar, relationship editor or Properties panel in Ink. Preserve them if another tool uses them; do not delete user metadata solely to open a document.

See [Existing Documents](/reference/existing-documents).