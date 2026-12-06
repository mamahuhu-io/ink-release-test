# Work With Documents

Source: guides/work-with-documents.md
URL: /guides/work-with-documents

# Work With Documents

## Open And Switch

Click a file in the Files tree, choose **File → Open file…**, or use Quick Open (`Cmd/Ctrl+P`). Each open document has a tab. Click a tab to switch; files with the same name show enough parent-path context to distinguish them.

Expand folders with their disclosure controls or double-click a folder row. The sidebar search finds filenames and displays relative paths. Use **Edit → Search in folder…** (`Cmd/Ctrl+Shift+F`) for content search.

## Save And Rename

Use **Save** (`Cmd/Ctrl+S`) to write the active document to disk. **Save as…** (`Cmd/Ctrl+Shift+S`) chooses another path. Renaming is an explicit file action, available from the file/document menu; the dialog previews the new filename.

The app coordinates pending saves before operations such as switching, closing or renaming. If saving fails, resolve the error while the buffer is still open. A tab's unsaved indicator is separate from Git's changed-file state.

## Modes And Panels

The document row gives access to the editing mode and document actions. **View** also offers Source, Outline, Document history, Files and AI. Binary previews do not offer rich-text formatting.

Use **Paragraph** and **Format** while a rich editor is active. Source mode is useful for frontmatter, exact Markdown and text formats. [Display preferences](/guides/manage-display-preferences) control appearance.

## Close, Export And Open Elsewhere

- **Close tab** (`Cmd/Ctrl+W`) closes a tab; it does not delete the file.
- **Open in New Window** (`Cmd/Ctrl+Shift+O`) opens the current document separately.
- **Export PDF…** uses the desktop export flow.
- Reveal/copy-path actions help locate the document on disk.
- **Delete file…** is a separate file operation; review its confirmation carefully.

## History And Recovery

With Git enabled, **Document history** shows commits for the file. **Document changes** shows the diff. Saving does not create a Git commit; use the [Git workflow](/guides/commit-and-push) for checkpoints.

If Ink offers **Recover unsaved documents** after an interrupted session, **Recover copies** restores separate files so you can compare them with the originals. If recovery backup is unavailable, save the open document promptly. Recovery is not a replacement for saved files or backups.