# Create A Document

Source: guides/create-document.md
URL: /guides/create-document

# Create A Document

1. Choose **File → New document**, click the new-document button, or press `Cmd/Ctrl+N`. You can start without opening a folder.
2. Write in rich text or Source mode. The tab is an untitled draft and has no file path.
3. Press `Cmd/Ctrl+S` or click **Save**, then choose a Markdown filename and destination. Canceling the picker keeps the draft open.
4. After the first successful save, the same editor remains open for further edits. File commands such as **Save as…**, rename, move and history use the saved file. Ink saves your current edits before running these file commands.

Ink backs up drafts on this device in its application data, independently of the selected folder. A backup is recovery protection, not a Markdown file in your folder: the draft continues to show **Unsaved changes** until you save it as a file. Abrupt termination can recover only the latest successful backup. Backup or file-write failures keep the buffer open and show an error; explicit Save remains available.

Closing a nonempty draft offers **Save**, **Discard** and **Cancel**. Canceling either this choice or the save picker keeps the draft. Discard commits a persistent marker so the draft does not return after restart. If another window cancels application exit, uncommitted discard decisions in earlier windows do not delete those drafts.

For immediate creation inside a particular folder, use that folder's **New document** action or **Create new document in current folder** in the command palette. Generic new-document actions always start a draft. Previously created files named `untitled.md` remain ordinary files; Ink does not rename or convert them.

Pathless drafts are outside directory indexing and Git changes. Suggested folders do not grant extra AI/MCP access, and draft content is not automatically published as a file context. After saving, selecting file commands uses the existing file permissions. Canceling **Save as…** keeps the original saved file.

A heading is optional and does not automatically rename an already saved file. See [the rich editor](/guides/use-rich-editor) and [Work With Documents](/guides/work-with-documents).