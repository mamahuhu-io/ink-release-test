# AI

Source: concepts/ai.md
URL: /concepts/ai

# AI

Ink has two AI paths: coding agents that can use tools to inspect and edit local documents, and direct model targets that answer in chat mode from document context.

## Coding Agents

The AI panel can stream supported local CLI agents through Ink's normalized event layer. Current targets include:

- Claude Code
- Codex
- GitHub Copilot
- OpenCode
- Pi
- Antigravity CLI
- Kiro
- Hermes Agent

Ink detects agents installed on the machine. Each agent still owns its authentication, available tools, and runtime behavior.

Coding agents can run in:

- **Safe** mode, with the tool restrictions supported by the selected agent.
- **Power User** mode, which can allow local shell commands for agents that support shell access. The CLI and operating system determine their effective access.

## Agent Models

Agents that expose a reliable model catalog can show a model selector in the AI panel. Ink currently discovers Codex models and exposes Claude Code's documented aliases. Other agents continue to use their own default model.

Model preferences are stored per agent on the current device. Switching agents restores that agent's previous choice, and selecting **Agent default** lets the CLI decide.

## Direct Models

Direct model targets run in chat mode. They receive document context and conversation history, but they do not receive file-writing tools or shell access.

Supported provider shapes include:

- Local models through Ollama or LM Studio.
- Hosted providers such as OpenAI, Anthropic, Gemini, and OpenRouter.
- Custom OpenAI-compatible endpoints.

## External MCP Setup

Ink exposes an MCP server for external tools. The setup flow can write Ink's MCP entry into Claude Code, Antigravity CLI, Cursor, and a generic MCP config path, and it can also copy the exact JSON snippet for manual setup.

MCP setup is explicit. Closing the dialog leaves third-party config files untouched.

The MCP server exposes `search_documents`, `get_document`, `create_document`, `update_document` and `append_to_document` for authorized content. `update_document` accepts the optional `expectedMtime` returned by `get_document` to reject an update when the file has changed on disk. Updating and appending notify Ink to refresh the affected document.

Read grants and write grants are separate. Reading a file or selecting a folder as AI context does not grant write access. Recent-folder registration does not expand a running tool session's permissions. The modification-time guard checks disk changes; it is not a guarantee that an unsaved editor buffer can be overwritten safely.

## Why Git Matters For AI

AI-generated changes should be inspectable. Git gives you diffs, history, rollback, and a clear boundary between suggestions and committed work.

---

# Documents

Source: concepts/documents.md
URL: /concepts/documents

# Documents

A Markdown document is an ordinary `.md` file. Its heading, filename and folder location are yours to choose. Ink does not generate knowledge-base metadata for new documents.

## Editing And Saving

Rich text and Source are two ways to edit the same Markdown file. Use rich text for writing and formatting; use Source for exact syntax or YAML. Ink retains existing frontmatter as user content.

Open documents appear as tabs. A changed indicator identifies unsaved content. Save before relying on another application to read the file; Git commits are a separate operation from saving.

## Names And Links

Use the file menu to rename or save a copy. A heading is document content; a filename is the path used by other files and tools. Standard Markdown links keep documents portable:

```md
[Design notes](./design/overview.md)
```

See [Work With Documents](/guides/work-with-documents) for file actions and [Link Documents](/guides/link-documents) for links.

---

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

---

# Files And Folders

Source: concepts/files-and-folders.md
URL: /concepts/files-and-folders

# Files And Folders

Ink's working unit is a document on disk. Open a file for focused editing, or open a folder to browse and search its documents.

A folder is a filesystem boundary, not a database or knowledge graph. Documents keep their filenames, relative paths and existing content. Ink does not require types, relationships or a special template.

Opening a single file does not add its parent folder to the file tree or folder search. Recent folders are history entries, not AI permission grants.

App preferences, theme selection and session state belong to the installation. Markdown and attachments belong to your chosen folder. Git metadata belongs to the repository when Git is enabled.


Continue with [Open Files And Folders](/start/open-files-and-folders), [File Layout](/reference/file-layout) or [Existing Documents](/reference/existing-documents).

---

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

---

# Git

Source: concepts/git.md
URL: /concepts/git

# Git

Git is Ink's recommended history and sync layer. Ink can work with plain Markdown folders, and Git unlocks local history, recovery, remote backup, and multi-device workflows when you want them.

Ink acts as a lightweight Git client for your folder. You can review changes, commit, pull, push, and inspect history without leaving the app.

## What Ink Uses Git For

- Whole-folder commit history.
- Current diff for the folder.
- Per-document history.
- Current diff for an individual document.
- Pull and push.
- Conflict detection and resolution.
- Remote connection for local-only folders.

## History And Diffs

Each document can show its own history and current diff, so you can understand how that file changed over time or what differs from the Git version on disk.

Ink also shows a history of the whole folder. Use it when you want to review broader changes across multiple documents before committing or syncing.

## Local Commits

You can commit changes inside Ink without leaving the app. This gives you useful restore points even before a remote is configured.

## Remotes

Connect a compatible Git remote when you want sync or backup. Ink relies on your system Git authentication, so GitHub CLI, SSH keys, credential helpers, and existing Git configuration can continue to work.

## Folders Inside A Parent Repository

A folder can be a folder inside a larger Git repository. Ink discovers the nearest parent work tree but keeps the selected folder as the content boundary:

- status, diffs, history, and app-created commits include only folder files
- files elsewhere in the repository do not appear as Ink documents
- pull, push, branch, merge, and rebase state still belong to the whole repository

The resolved Git root is visible in Settings when it differs from the folder root.

---

# Spreadsheets

Source: concepts/spreadsheets.md
URL: /concepts/spreadsheets

# Spreadsheets

Ink sheets are spreadsheet documents. They keep the same file-first model as other documents, but a document with `_display: sheet` opens in a spreadsheet editor instead of the rich text editor. The document interface does not use types for organization.

The durable file is still Markdown with YAML frontmatter. The body is CSV-like text containing cell inputs and formulas, and spreadsheet presentation state is stored as plain YAML under `_sheet`.

The sheet renderer is retained for existing `_display: sheet` files. The document interface does not expose the old New Sheet or Properties → Display as workflow. See [Existing Documents](/reference/existing-documents).

## Read Next

- [Use Spreadsheets](/guides/use-spreadsheets) for the editing workflow.
- [Spreadsheet File Format](/reference/spreadsheet-format) for the plain-text storage contract.
- [Spreadsheet Formulas](/reference/spreadsheet-functions) for formula syntax, autocomplete, and IronCalc function families.

## Why Sheet Documents

Sheets are useful when information is better modeled as rows, columns, and formulas than as prose. Examples include budgets, revenue models, inventories, editorial calendars, lightweight trackers, and analytical scratchpads.

Ink does not store sheets as opaque workbook binaries. A sheet should remain:

- readable in a text editor
- diffable in Git
- editable by humans and AI agents
- available offline
- stored alongside other local documents

## One Document, One Sheet

A sheet document is a single sheet. Ink does not expose multiple tabs inside one document.

When a model needs more than one table, create more than one sheet document and connect them with wikilinks or cross-sheet formulas. This keeps each file small, legible, and easy to inspect on disk.

For example:

- `newsletter-revenue.md`
- `sponsorship-pipeline.md`
- `refactoring-business-plan.md`

Each can be a normal `_display: sheet` document, and formulas can reference cells in another sheet document with Ink's wikilink cell syntax.

## Editing

The interactive sheet editor is backed by IronCalc. Ink uses IronCalc for spreadsheet behavior and formula evaluation, then adapts the workbook back to Ink's plain-text document format.

In the sheet editor:

- cell inputs that start with `=` are formulas
- non-formula cells can contain normal text, numbers, dates, and `[[wikilinks]]`
- typing `[[` in a cell opens the same document autocomplete concept used elsewhere in Ink
- typing a formula function name opens inline formula autocomplete for the bundled IronCalc function catalog
- right-clicking a selection exposes core formatting controls such as number formats, decimal precision, bold, italic, and clear formatting

Keyboard basics follow spreadsheet conventions:

- arrow keys move the active cell
- `Shift` with arrows extends the selection
- `Enter` starts editing the active cell
- `Escape` exits cell editing while keeping focus in the sheet
- `Delete` or `Backspace` clears the selected range
- copy and paste should preserve formulas, including Ink cross-sheet references

## Wikilinks In Cells

Wikilinks in non-formula cells are stored as normal Ink wikilinks:

```csv
Project,Owner,Status
[[website-redesign]],[[person/alice]],Active
[[sponsorship-pipeline]],[[person/matteo]],Review
```

The cell still behaves like a spreadsheet cell, but the value remains a document link that Ink can understand.

## Document Reference Formulas

Ink adds a sheet-document reference syntax on top of IronCalc formulas:

```txt
=[[newsletter-revenue]].B5
=SUM(B2:D2)+[[sponsorship-pipeline]].E12
=[[refactoring-business-plan]].$C$18
```

The target before the dot is a normal Ink wikilink target. For another sheet document, the part after the dot is an A1-style cell address.

Relative and absolute references work like spreadsheet references when copied:

- `[[revenue]].B5` can shift when pasted to another cell
- `[[revenue]].$B$5` stays fixed
- `[[revenue]].B$5` fixes the row
- `[[revenue]].$B5` fixes the column

This is not the same as an IronCalc workbook tab reference. It is Ink-specific syntax for referencing another sheet document in the folder.

Current cross-sheet formulas resolve single cells. Ranges across sheet documents are not a stable file-format feature yet, so prefer composing them from explicit cell references or keeping range formulas inside the same sheet document.

Sheet formulas can also read scalar frontmatter properties from a document:

```txt
=[[device]].power.watts
=[[project-alpha]].status
```

This keeps sheet models connected to ordinary Ink metadata without requiring a saved view or query. Unresolved, ambiguous, or non-scalar property references show spreadsheet errors.

Formulas can also read a raw Markdown body line from another document:

```txt
=[[launch-brief]].2
```

Line references are useful when a normal text document is still the source of record. `[[note]].A1` keeps grid or cell semantics; `[[note]].1` returns the whole first body line and preserves commas as text.

## Storage

A minimal sheet document looks like this:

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
  cells:
    E6:
      num_fmt: "0.00%"
---
Metric,January,February,March,Q1 Total
Subscriptions,1200,1350,1500,=SUM(B2:D2)
Services,800,900,750,=SUM(B3:D3)
Expenses,650,700,760,=SUM(B4:D4)
Net,=B2+B3-B4,=C2+C3-C4,=D2+D3-D4,=SUM(B5:D5)
Growth,,=(C5-B5)/B5,=(D5-C5)/C5,=(E5-B5)/B5
```

Normal frontmatter stays normal Ink metadata. `_sheet` is system metadata for the spreadsheet editor and is hidden from normal property editing.

For the full storage contract, see [Spreadsheet File Format](/reference/spreadsheet-format).

## Formulas

Ink delegates formula calculation to IronCalc. IronCalc aims for Excel-compatible formulas, while its project documentation still describes it as work in progress. For Ink-specific formula behavior and the autocomplete function catalog, see [Spreadsheet Formulas](/reference/spreadsheet-functions).