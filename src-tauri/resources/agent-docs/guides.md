# Manage Git Manually Or With AutoGit

Source: guides/commit-and-push.md
URL: /guides/commit-and-push

# Manage Git Manually Or With AutoGit

Ink can act as a lightweight Git client for a Git-enabled folder. You can manage commits and pushes yourself, or enable AutoGit to create conservative checkpoints after editing pauses or when the app is no longer active.

## Manual Git

1. Open the Git or changes surface.
2. Review changed files.
3. Write a short commit message.
4. Commit locally.
5. Push when a remote is configured.

If the remote has changed, pull first and resolve any conflicts. If the folder has no remote, manual commits still give you local history, diffs, and rollback.

## AutoGit

AutoGit is available in Settings for Git-enabled folders. When enabled, Ink automatically commits and pushes saved local changes after an idle pause or after the app becomes inactive.

Use AutoGit when you want the safety of regular checkpoints without interrupting capture or editing. You can still inspect each document's current diff, review document history, and browse the folder-wide history before making larger manual commits.

## Use Small Commits

Small commits make it easier to understand what changed, roll back safely, and review AI-generated edits.

---

# Configure AI Models

Source: guides/configure-ai-models.md
URL: /guides/configure-ai-models

# Configure AI Models

Use model providers when you want chat over document context without giving an agent file-writing tools.

## Local Models

Local model targets are for tools such as Ollama and LM Studio. They usually need a base URL and model ID, and they usually do not need an API key.

## API Models

API model targets are for hosted providers such as OpenAI, Anthropic, Gemini, OpenRouter, or another OpenAI-compatible endpoint.

Ink does not store provider API keys in document folders. Choose one of the supported key paths:

- Save the key locally on this device.
- Read the key from an environment variable.
- Use no key for local providers that do not require one.

## Test The Connection

After adding a provider, use the test action in Settings. A successful test means Ink reached the endpoint and the model replied.

## Select The Target

Once configured, choose the model from the AI target selector or set it as the default AI target in Settings.

---

# Connect A Git Remote

Source: guides/connect-a-git-remote.md
URL: /guides/connect-a-git-remote

# Connect A Git Remote

Connect a remote when you want backup or sync beyond the current machine.

## Before You Start

Make sure the remote repository exists and your system Git can authenticate to it. Ink uses system Git rather than storing provider-specific credentials.

## Steps

1. Open the bottom status bar remote chip, or run `Add Remote` from the command palette.
2. Paste the remote URL.
3. Confirm the remote name.
4. Fetch or push according to the app prompt.

## Recommended Auth

- SSH keys.
- GitHub CLI authentication.
- Existing Git credential helpers.
- macOS Keychain credentials for HTTPS remotes on macOS.

If authentication fails, see [Git Authentication](/troubleshooting/git-auth).

---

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

---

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

---

# Appearance And Themes

Source: guides/manage-display-preferences.md
URL: /guides/manage-display-preferences

# Appearance And Themes

## Appearance Mode

Choose **Light**, **Dark** or **System** in Settings. System follows the operating system appearance. Mode actions are also available through the command palette.

## Writing Themes

In Settings, use **Writing theme** to select an installed theme. **Import JSON theme** imports an Ink theme file; **Restore default theme** returns to the built-in theme. **Open theme folder** locates the installation's theme library.

Ink themes use a validated JSON format. A CSS theme file from another editor cannot be imported directly as an Ink JSON theme. Theme resources and selection are stored with the installation, separately from documents.

## Writing Width And Zoom

Use the document controls to change writing width where available, and Settings for the default width. Use `Cmd/Ctrl+=`, `Cmd/Ctrl+-` and `Cmd/Ctrl+0` for application zoom.

## Visible Panels

Use **View** to toggle Files, Outline, Document history and AI independently. Document tabs stay in the top row. The old type-sidebar pluralization and All Notes category settings are not part of the document interface.

---

# Use The AI

Source: guides/use-ai-panel.md
URL: /guides/use-ai-panel

# Use The AI

Open AI through **View** or `Cmd/Ctrl+Shift+L`. The workspace supports conversations alongside your documents, with docking and separate-window controls where available. Use its prompt composer to send a request.

## Choose A Target

Open Settings and choose the default AI target:

- **Coding agent** for tool-backed document editing through Claude Code, Codex, GitHub Copilot, OpenCode, Pi, Antigravity CLI, Kiro, or Hermes Agent.
- **Local model** for Ollama or LM Studio chat over document context.
- **API model** for OpenAI, Anthropic, Gemini, OpenRouter, or an OpenAI-compatible endpoint.

If a coding agent is missing, install it and reopen Ink or switch to another target.

## Choose An Agent Model

Some coding agents expose a model picker in the AI panel. Choose **Agent default** to let the CLI decide, or select one of the models reported by the installed agent.

Ink remembers the choice separately for each agent. If an agent removes a previously selected model, Ink falls back to **Agent default** instead of sending an obsolete model ID.

## Permission Mode

Coding agents offer permission modes:

- **Safe** uses the restrictions supported by the selected agent.
- **Power User** can allow shell commands for agents that support them.

Direct model targets always stay in chat mode. They can use document context, but they cannot edit files through tools.

## Good Requests

- "Find documents relevant to this draft."
- "Summarize what changed in this document."
- "Draft a summary from these documents."
- "Update this checklist based on the current project status."

## Review Changes

AI edits are file edits. Review them with Ink's diff and Git history before committing.

Use the stop control when a request is no longer useful or an agent is taking the wrong direction. Stopping ends the active stream without changing the target for your next request.

---

# Use The Command Palette

Source: guides/use-command-palette.md
URL: /guides/use-command-palette

# Use The Command Palette

Open the command palette with `Cmd+Shift+P` on macOS or `Ctrl+Shift+P` on Windows and Linux. Search for an action and choose it.

Common actions include opening files or folders, creating and saving documents, searching, changing editor mode, toggling Outline or AI, opening Settings and using Git when available.

Commands depend on the current document and capabilities. Knowledge-management actions such as creating types, organizing an Inbox and configuring custom views are excluded from the document interface.

`Cmd/Ctrl+P` opens Quick Open. `Cmd/Ctrl+O` opens a file. `Cmd/Ctrl+K` is the rich-editor link action. See [Keyboard Shortcuts](/reference/keyboard-shortcuts).

---

# Use HTML Blocks

Source: guides/use-html-blocks.md
URL: /guides/use-html-blocks

# Use HTML Blocks

HTML blocks render fenced `html` code as sandboxed previews inside a document. Use them for local dashboards, report fragments, small custom layouts, and presentation-oriented views that should stay in the document as Markdown.

## Create An HTML Block

Insert an HTML block from the slash menu, or write a fenced `html` block in raw mode:

````md
```html height="360"
<style>
  .metric { font-weight: 700; }
</style>

<section>
  <h2>Project status</h2>
  <p class="metric">{{status}}</p>
</section>
```
````

The `height` attribute controls the preview height. You can also resize the block from the rich editor. Source editing happens in raw mode, so the rich editor preview stays read-only.

## Add Live Document Values

HTML block source can include document expressions inside `{{...}}`. Ink resolves them before the HTML is sanitized and rendered.

```html
<p>Status: {{status}}</p>
<p>Published: {{formatDate(publish_date, "long")}}</p>
<p>Owner: {{[[project-alpha]].owner}}</p>
<p>Budget: {{formatCurrency([[project-budget]].B2, "USD", 0)}}</p>
<p>Summary line: {{[[launch-brief]].2}}</p>
```

Use current-document properties directly, such as `{{status}}`, or use `{{this.status}}` when you want to be explicit. Use `[[note]].property`, `[[note]].A1`, or `[[note]].2` to read another document's property, sheet cell, or raw body line.

See [Document Expressions](/reference/document-expressions) for the full syntax and formatting helpers.

## Style The Preview

Inline `style` attributes and `<style>` tags work. Ink places sanitized style blocks in the iframe head so CSS applies to the whole preview.

Remote loading is intentionally blocked. External stylesheets, CSS `@import`, CSS `url(...)`, remote scripts, nested frames, workers, forms, and network requests are removed or blocked by the sandbox.

## Run Local Script

Scripts are blocked by default. Opt into an opaque-origin script sandbox only when the block needs local DOM rendering:

````md
```html height="520" scripts="sandboxed"
<div id="notes"></div>

<script type="application/json" id="notes-data">
{{json([[essay]].has_notes)}}
</script>

<script>
  const notes = JSON.parse(document.getElementById("notes-data").textContent || "[]");
  const list = document.createElement("ul");

  for (const note of notes) {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = note.deepLink || "#";
    link.textContent = note.title;
    item.append(link);
    list.append(item);
  }

  document.getElementById("notes").replaceChildren(list);
</script>
```
````

`json(...)` returns safely escaped JSON. When the value is a wikilink or a relationship list of wikilinks, Ink enriches it with document metadata such as `title`, `status`, `path`, `target`, `raw`, and `deepLink`.

The script sandbox is still constrained. It can use standard DOM APIs inside the preview, but it cannot access the parent Ink window, Tauri APIs, same-origin storage, remote network data, external script files, workers, forms, or nested frames.

## Troubleshooting

If a `{{...}}` expression stays visible, Ink could not parse or resolve it. Check the document target, property name, function arguments, or whether the referenced document is ambiguous.

If script code appears not to run, confirm the fence has `scripts="sandboxed"` and that the script is inline. External `src` scripts are not supported.

If styling does not apply, put the CSS in a `<style>` tag or inline `style` attribute and avoid remote CSS imports or `url(...)` assets.

---

# Use Media Previews

Source: guides/use-media-previews.md
URL: /guides/use-media-previews

# Use Media Previews

Media previews let you inspect local files without leaving Ink.

## Open A File

Select an image, PDF, media file, HTML file, or unsupported file from the Files tree. Ink opens supported files in the app and offers an external-open action for files that should use the system default app.

Standalone HTML files open as sanitized previews. Toggle raw mode to edit their source, and use the external-open action when a page needs scripts, forms, remote resources, or other browser behavior that the safe preview intentionally disables.

## Attachments

When you paste or drop an image into a document, Ink copies it into the document attachment directory and references the copied file from Markdown.

When you paste a selection from a web page, Ink also tries to import public `http` and `https` images into the document attachment directory. The text is pasted immediately while image imports finish in the background. Successful imports become portable `attachments/...` references; failed imports remain remote and produce a non-blocking message.

## Troubleshooting

If a preview does not render, open the file in the default app to confirm the file is valid, then check whether the file is available to the open document and not blocked by operating-system permissions.

If a pasted web image stays remote, the host may have rejected the download, the response may not be a supported image, or the URL may have failed Ink's local-network and size safety checks.

---

# Use The Rich Editor

Source: guides/use-rich-editor.md
URL: /guides/use-rich-editor

# Use The Rich Editor

Ink's rich editor gives you block-based editing while keeping the document as portable Markdown. Use these workflows to move quickly without losing access to the underlying file.

## Insert Common Blocks

Type `/` on an empty line to open the slash menu. Useful commands include:

- headings, lists, quotes, and dividers
- todo blocks
- code blocks
- tables
- the current date
- the current time

Use `Cmd+T` on macOS or `Ctrl+T` on Windows and Linux to toggle the current block between a paragraph and a todo.

## Select And Move Whole Blocks

Press `Esc` while editing to select the current block. While block selection is active:

- `Up` and `Down` move the selection.
- `Shift+Up` and `Shift+Down` extend it.
- `Enter` returns to text editing.
- `Cmd+Shift+Up` and `Cmd+Shift+Down` move selected blocks on macOS. Use `Ctrl+Shift+Up` and `Ctrl+Shift+Down` on Windows and Linux.
- Copy, cut, paste, and delete operate on the selected blocks.

Collapsed heading content travels with its heading when you copy, cut, delete, or move the selected section.

## Collapse Long Sections

Headings can hide the content below them until the next heading at the same or higher level. Use the disclosure control beside a heading, or select the heading block and press `Cmd+Enter` on macOS or `Ctrl+Enter` on Windows and Linux.

Collapsing a section changes only the editor presentation. Ink does not add private folding syntax to the Markdown file.

## Write Code

Create a code block from the slash menu, type a triple-backtick fence and press `Enter`, or use `Cmd+Shift+Backtick` on macOS and `Ctrl+Shift+Backtick` on Windows and Linux.

Choose the language from the code block control to enable syntax highlighting. Line numbers are presentation-only and are not written into the document.

## Add Callouts

Ink renders Obsidian-style callouts and GitHub alert syntax as editable blocks while preserving the Markdown:

```md
> [!NOTE] Local-first
> This note stays readable outside Ink.
```

Use `+` or `-` after the callout type to choose its initial fold state:

```md
> [!TIP]- Optional details
> This callout starts collapsed.
```

The callout body remains editable in rich mode. Change the callout type, title, or initial fold marker in raw mode.

## Highlight Text

Select text and use the formatting toolbar, or press `Cmd+Shift+M` on macOS and `Ctrl+Shift+M` on Windows and Linux. Ink saves highlights as `==highlighted text==`.

## Check The Markdown

Toggle raw mode with `Cmd+\` on macOS or `Ctrl+\` on Windows and Linux. Raw mode is useful for:

- checking the exact Markdown representation
- editing YAML frontmatter
- changing callout markers
- repairing unusual pasted content

Invalid YAML frontmatter is highlighted so you can find structural problems without guessing where parsing failed.

For web capture and file previews, continue with [Use Media Previews](/guides/use-media-previews). For longer documents, see [Use The Table Of Contents](/guides/use-table-of-contents).

---

# Use Spreadsheets

Source: guides/use-spreadsheets.md
URL: /guides/use-spreadsheets

# Use Spreadsheets

Ink spreadsheet documents are Markdown files with frontmatter and a CSV-like body. Existing documents with `_display: sheet` open in the retained spreadsheet editor.

Use a sheet document when a model needs rows, columns, calculations, or repeated numeric editing. Use a normal document when the main artifact is prose.

## Open An Existing Sheet

Open a Markdown file with `_display: sheet` in its frontmatter. The retained sheet renderer reads the CSV-like body and `_sheet` presentation metadata. Source mode exposes the underlying text.

The current document interface excludes **New Sheet** and the old Properties-based **Display as** control. This guide covers editing an existing sheet, not that upstream creation workflow. See [Spreadsheet File Format](/reference/spreadsheet-format) for the file contract.

## Enter Values

Click a cell and type a value. Non-formula values can be text, numbers, dates, or wikilinks.

Press `Enter` on a selected cell to edit the cell. Press `Escape` while editing to leave cell editing and keep focus in the sheet.

Use `Delete` or `Backspace` to clear the selected cell or range.

## Enter Formulas

Formulas start with `=`.

```txt
=B2+B3-B4
=SUM(B2:D2)
=ROUND(E6, 2)
=IF(E6>0, "Up", "Down")
```

Ink shows inline formula autocomplete while you type. The autocomplete list is built from the implemented function catalog in the bundled IronCalc engine; formula evaluation is still handled by IronCalc.

See [Spreadsheet Formulas](/reference/spreadsheet-functions) for syntax, supported examples, and links to the full IronCalc formula reference.

## Select And Edit Ranges

The sheet editor follows spreadsheet conventions:

- arrow keys move the active cell
- `Shift` plus arrow keys extends the selection
- drag to select a range
- copy and paste preserves formulas where possible
- cut and paste moves formulas and shifts relative references
- right-click a selected cell or range to apply formatting

Right-click actions apply to the current selection. Keep a multi-cell selection active before opening the context menu when you want to format several cells together.

## Format Cells

Use the context menu for common formatting:

- number formats such as plain numbers, currency, and percentages
- decimal precision
- bold and italic text
- alignment and clearing formatting when available

Formatting is stored as plain YAML under `_sheet`, not in an opaque workbook blob. For example, percentage formatting for `E6` is stored as:

```yaml
_sheet:
  cells:
    E6:
      num_fmt: "0.00%"
```

See [Spreadsheet File Format](/reference/spreadsheet-format) for the full storage model.

## Add Wikilinks

Type `[[` in a cell to open document autocomplete.

```csv
Project,Owner,Status
[[website-redesign]],[[person/alice]],Active
[[sponsorship-pipeline]],[[person/matteo]],Review
```

When the cell is not being edited, Ink renders the wikilink like other document links. When you edit the cell, the raw `[[wikilink]]` syntax is shown again.

Command-click a wikilink in a sheet cell to open the linked document.

## Reference Another Document

Formulas can read a cell from another sheet document with Ink's wikilink cell syntax:

```txt
=[[newsletter-revenue]].B5
=SUM(B2:D2)+[[sponsorship-pipeline]].E12
=ROUND([[business-plan]].$E$12, 2)
```

The part inside `[[...]]` resolves like a normal Ink wikilink. The part after the dot is an A1-style cell reference.

Use absolute markers when copying formulas:

| Reference | Copy behavior |
| --- | --- |
| `[[revenue]].B5` | row and column can shift |
| `[[revenue]].$B$5` | row and column stay fixed |
| `[[revenue]].B$5` | row fixed, column can shift |
| `[[revenue]].$B5` | column fixed, row can shift |

Cross-sheet references currently resolve single cells. Keep range formulas inside one sheet document.

Formulas can read scalar frontmatter properties from a document with dot notation:

```txt
=[[device]].power.watts
=[[project-alpha]].status
=[[book-notes/the-design-of-everyday-things.md]].rating
```

Numbers, booleans, and text properties can be used in formulas. Missing or ambiguous document targets, missing properties, and non-scalar values such as lists or nested objects show as spreadsheet errors.

Formulas can also read one raw Markdown body line from another document:

```txt
=[[launch-brief]].1
=[[launch-brief]].2
```

Line references are 1-based and ignore YAML frontmatter. `[[note]].A1` keeps grid or cell semantics; `[[note]].1` returns the whole first body line, including commas.

## Work With The Raw File

A sheet file remains readable text:

```md
---
type: Project
_display: sheet
status: Draft
belongs_to:
  - "[[business-plan]]"
_sheet:
  frozen_rows: 1
  columns:
    A:
      width: 180
---
Metric,January,February,March,Q1 Total
Subscriptions,1200,1350,1500,=SUM(B2:D2)
Services,800,900,750,=SUM(B3:D3)
Expenses,650,700,760,=SUM(B4:D4)
Net,=B2+B3-B4,=C2+C3-C4,=D2+D3-D4,=SUM(B5:D5)
```

When editing this file with scripts or AI agents, parse the body as CSV and preserve formulas as formulas. Do not replace formulas with displayed values.

---

# Use The Outline

Source: guides/use-table-of-contents.md
URL: /guides/use-table-of-contents

# Use The Outline

The table of contents panel helps you navigate long documents by heading.

## Open It

Choose **View → Outline**, use the document panel controls, or press:

- `Cmd+Shift+T` on macOS.
- `Ctrl+Shift+T` on Windows and Linux.

## How It Works

Ink builds the outline from the current document's headings. The panel updates as the document changes and can jump to sections in the editor.

## Good Uses

- Long procedures.
- Meeting notes with many sections.
- Research notes.
- Generated documents that need review.

If a document has no useful headings, add clear H2 and H3 sections rather than relying on a long uninterrupted document.

---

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