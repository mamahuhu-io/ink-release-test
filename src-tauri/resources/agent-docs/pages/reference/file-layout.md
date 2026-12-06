# File Layout

Source: reference/file-layout.md
URL: /reference/file-layout

# File Layout

Use ordinary folders and Markdown files. No special folder, type definition or saved-view file is needed to start writing.

```text
writing/
  draft.md
  projects/
    design.md
    review.md
  attachments/
    diagram.png
    reference.pdf
```

The Files sidebar shows nested folders and files together. Choose filenames and relative links that also make sense outside Ink.

## Attachments

Images imported by the editor are stored as files and referenced from Markdown. Keep linked attachments with the documents when moving or sharing a folder. Supported media can be previewed; other files can be opened with the system application.

## Existing Metadata

Existing YAML remains in the document. Ink does not require `type`, `belongs_to`, type-definition documents or a `views/` directory. See [Existing Documents](/reference/existing-documents) before following an older knowledge-base tutorial.

## Local Settings And Git

Window/session preferences and custom themes are installation-local. Git's `.git/` directory contains repository metadata and is not a document folder. Git is optional, and a folder may sit inside a larger repository; see [Git](/concepts/git) for the scope of repository operations.