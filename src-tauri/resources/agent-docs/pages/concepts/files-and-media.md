# Files And Media

Source: concepts/files-and-media.md
URL: /concepts/files-and-media

# Files And Media

Ink starts with Markdown documents, but a folder can also contain images, PDFs, media files, whiteboards, and other local files.

## Mermaid Diagrams

Use Mermaid code blocks when a document needs a diagram that should stay plain text and versionable.

````md
```mermaid
flowchart LR
  Idea --> Draft --> Review --> Publish
```
````

Ink renders Mermaid diagrams in the editor while keeping the source in Markdown.

## Attachments

Images pasted into the editor are saved beside documents as normal files. They remain portable and can be opened by other tools.

When pasted web content contains eligible remote images, Ink imports those images into `attachments/` in the background and rewrites the pasted references to local paths. Text appears immediately. If an image cannot be imported safely, its original remote reference remains editable instead of blocking the paste.

## Previews

Ink can preview common image files, PDFs, and supported media files in the app. Files without an in-app preview can still be opened in the default system app.

Browse files in the Files tree. The document interface does not use the old All Notes category toggles.

## HTML Files

Standalone `.html` and `.htm` files can open in a sanitized in-app preview. Local images, styles, fonts, and media work when their paths stay inside the authorized document resource scope.

Preview mode removes scripts, forms, nested frames, and remote resources. Use raw mode to edit the source, or open the file in the default browser when it needs interactive browser behavior.

## Whiteboards

Whiteboards use tldraw in the editor, but their durable representation stays in Markdown. They stay alongside your documents and can be versioned by Git when the folder belongs to a repository.

## Git Boundary

If generated or local-only files are ignored by Git, Ink can hide them from documents, search, quick open, and folders. Use this when build artifacts or private local files should not behave like document content.