# Link Documents

Source: guides/link-documents.md
URL: /guides/link-documents

# Link Documents

Use standard Markdown links for portable document references:

```md
Read the [design](./design.md) and the [review](./reviews/latest.md).
```

In rich text, select text and use **Format → Link…** or `Cmd/Ctrl+K`. Enter the URL or relative document path. Source mode lets you edit the syntax directly.

Keep relative targets aligned with the files' actual locations. After moving documents or attachments outside Ink, check affected links.

## Existing Wikilinks

Older files may contain `[[note]]` links or relationship fields. Ink retains compatibility code for extended content, but new documents do not need a relationship graph. Do not follow old instructions for creating relationships in a Properties panel; see [Existing Documents](/reference/existing-documents).