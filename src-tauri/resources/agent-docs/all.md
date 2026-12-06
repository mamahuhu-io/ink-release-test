# Index

Source: index.md
URL: /

## Start With A Document

[Open a file or folder](/start/open-files-and-folders), create a document and begin writing. Use filenames, folders and standard Markdown links to organize your work.

Ink is an independent application; source attribution and licensing are recorded in the repository README and site footer. Its current interface focuses on document editing. For existing files and older documentation links, see [Existing Documents](/reference/existing-documents).

Ink is currently used through [local source builds](/start/install). Public downloads and automatic updates are not configured.

---

# Example Documents

Source: start/example-documents.md
URL: /start/example-documents

# Example Documents

Open a document or folder from the Ink welcome screen, or create an empty folder. Ink starts with ordinary files and does not download a starter repository or generate knowledge templates.

To explore sample content, open a folder you have prepared. Maintainers can use the repository's disposable `demo-documents/` fixture for local QA. Cloning an ordinary Git repository remains a separate optional workflow.

---

# First Launch

Source: start/first-launch.md
URL: /start/first-launch

# First Launch

Ink opens local documents and folders. You can start writing without setting up Git or AI.

## Choose A Starting Point

- **Open file…** opens an existing document.
- **Open folder** shows an existing directory in the Files sidebar.
- **Create folder** creates a directory for your documents.

Opening a folder does not seed a knowledge-base template or rewrite your existing Markdown. Ink uses its own settings and does not import upstream application state.

## Find Your Way Around

The Files sidebar shows folders and files in one tree. Expand a folder with its disclosure control, then click a file to open it. The top row holds document tabs, the new-document action, editing mode and panel controls. Tabs identify files and indicate unsaved changes.

Use **View** to show Files, Source, Outline, Document history or the AI panel. Formatting actions live in **Paragraph** and **Format**; file actions live in **File** and the document menu. Unavailable actions are disabled for the current document or mode.

## Write Your First Document

1. Open or create a folder.
2. Choose **File → New document**.
3. Write a heading and some text.
4. Save with `Cmd+S` on macOS or `Ctrl+S` on Windows and Linux.
5. Use **Save as…** or rename the file when you want a different filename.

New Markdown documents do not require YAML, a type or relationship fields. Editing a heading does not require changing the filename.

Use `Cmd/Ctrl+Shift+P` to discover actions in the command palette. See [Work With Documents](/guides/work-with-documents) and [Keyboard Shortcuts](/reference/keyboard-shortcuts).

---

# Install Ink

Source: start/install.md
URL: /start/install

# Install Ink

Ink is currently available as a local source build. Public Ink downloads and package-manager distribution have not been configured.

## Run from source

Install the project prerequisites, then run:

```sh
pnpm install
pnpm tauri dev
```

For a local macOS application bundle:

```sh
pnpm tauri build --debug --bundles app
```

Ink uses application identifier `io.mamahuhu.ink`. Development builds use `io.mamahuhu.ink.dev` and separate settings.

## First launch

Open a document or folder from the welcome screen. Ink does not import Tolaria/Laputa settings, credentials or session state. Your existing Markdown files can be opened directly.

See [First Launch](/start/first-launch) for the document workflow.

---

# Open Files And Folders

Source: start/open-files-and-folders.md
URL: /start/open-files-and-folders

# Open Files And Folders

Open an individual file with **File → Open file…** (`Cmd/Ctrl+O`), or use **Open folder** to browse a directory. You can begin with a single document.

## Existing Folders

A directory of Markdown files, a project documentation folder or an existing Git working tree can be opened directly. Ink preserves existing frontmatter and does not add type definitions or template content when opening the folder.

The Files sidebar follows the filesystem. Expand nested folders to browse their files. Selecting a folder sets the destination for creation; it does not replace the tree with a filtered document list. Use a folder's context menu for the available folder operations.

## New Folders

Choose **Create folder** on the welcome screen, then create documents inside it. Organize files in whatever directory structure fits your work.

## Switching Folders And Documents

Use **Open folder** for another content root and **Open file…** for a particular document. The file tree and folder search refer to the selected root. Document tabs let you move between open files; Ink restores saved session paths when they remain available.

See [Work With Documents](/guides/work-with-documents) for tabs, save and rename behavior.

## Optional Git

Plain folders work without Git. Choose **Git → Enable Git…** when you want version history. A remote is optional: local commits work without one. See [Git](/concepts/git).

---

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

---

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

---

# Contribute

Source: reference/contribute.md
URL: /reference/contribute

# Contribute

Ink is maintained as an independent application. The repository README records its origin and licensing.

Public Ink feedback and contribution channels are not configured yet. When available, Ink will show its configured channels in the Contribute panel. Upstream product boards and repositories are not Ink support channels.

For local development, follow the repository Getting Started and contributing guides. Bug reports should include reproduction steps and sanitized diagnostics, without private documents or credentials.

---

# Documentation Maintenance

Source: reference/docs-maintenance.md
URL: /reference/docs-maintenance

# Documentation Maintenance

The public guide lives in `site/` and follows the current Ink document interface. Repository `docs/` contains contributor information and historical decisions.

## When To Update

Update the guide when file operations, editing, shortcuts, themes, Git, AI, platform behavior or distribution changes. Verify the visible interface and command policy before copying a feature description from an older release or ADR.

## Review Workflow

1. Update the relevant concept, guide or reference.
2. Align the homepage, navigation and metadata with that behavior.
3. Remove obsolete pages and update all internal links when routes change; this unreleased product does not retain compatibility redirects.
4. Run `pnpm docs:build`, which also regenerates bundled agent documentation.
5. Check links, navigation, local search and changed pages in a browser.
6. Complete the repository's review and release gates before publishing.

## Current Boundaries

Describe files, folders and document tabs as the main workflow. Knowledge-base types, Inbox, relationships and custom views are not current interface features. Retained format renderers should be documented as such.

Do not claim published installers, automatic updates or platform validation based solely on retained release scripts. The current distribution status is recorded under [Distribution And Updates](/reference/release-channels).

---

# Document Expressions

Source: reference/document-expressions.md
URL: /reference/document-expressions

# Document Expressions

Document expressions let rendered content read values from Ink documents. The `{{...}}` template form currently runs in HTML blocks. Sheet formulas use the same `[[note]].field` reference forms inside `=` formulas, but spreadsheet calculations still use IronCalc functions.

## Reference Syntax

| Expression | Result |
| --- | --- |
| `{{status}}` | Current document property. |
| `{{this.status}}` | Current document property with explicit `this`. |
| `{{[[project-alpha]].status}}` | Scalar property from another document. |
| `{{[[device]].power.watts}}` | Nested scalar frontmatter path. |
| `{{[[essay]].has_notes}}` | Relationship or array property as comma-separated text. |
| `{{[[essay]].title}}` | Referenced document title. |
| `{{[[budget]].B5}}` | Single cell from a sheet document. |
| `{{[[brief]].2}}` | Second raw body line from another document. |

Wikilink targets resolve like normal Ink links, so they can use filenames, paths, or document titles when those targets are unambiguous.

Line references are 1-based and exclude YAML frontmatter. `[[note]].A1` means grid or cell access and may split comma-separated content. `[[note]].1` means the whole first body line, preserving commas as text.

## Values

Properties can resolve to strings, numbers, booleans, `null`, or arrays of strings, numbers, and booleans. Arrays render as comma-separated text unless you pass them to `json(...)`.

Unresolved expressions remain visible as escaped placeholders, such as `{{missing_property}}`, so broken dashboards fail visibly instead of silently showing the wrong value.

Expression output is escaped as text by default. A property value such as `<strong>Draft</strong>` displays as text, not as live HTML.

## Formatting Helpers

| Helper | Example |
| --- | --- |
| `upper(value)` | `{{upper(status)}}` |
| `lower(value)` | `{{lower(status)}}` |
| `title(value)` | `{{title(status)}}` |
| `trim(value)` | `{{trim(name)}}` |
| `truncate(value, length, suffix?)` | `{{truncate(summary, 120)}}` |
| `replace(value, from, to)` | `{{replace(status, "_", " ")}}` |
| `round(value, digits?)` | `{{round(score, 1)}}` |
| `formatNumber(value, digits?)` | `{{formatNumber(revenue, 0)}}` |
| `formatPercent(value, digits?)` | `{{formatPercent(conversion_rate, 1)}}` |
| `formatCurrency(value, currency, digits?)` | `{{formatCurrency(amount, "USD", 0)}}` |
| `formatDate(value, format?)` | `{{formatDate(publish_date, "long")}}` |
| `default(value, fallback)` | `{{default(status, "Draft")}}` |
| `isEmpty(value)` | `{{isEmpty(owner)}}` |
| `json(value)` | `{{json([[essay]].has_notes)}}` |

`formatDate` supports `short`, `medium`, `long`, and `YYYY-MM-DD`. Formatting uses the app locale when available.

The only operator is `+`, which concatenates text:

```html
<p>{{first_name + " " + last_name}}</p>
```

Document expressions do not run arbitrary JavaScript. They do not support loops, mutation, user-defined functions, raw HTML interpolation, or remote data access.

## Structured JSON

Use `json(...)` when an HTML block script needs data instead of already-rendered text:

```html
<script type="application/json" id="notes-data">
{{json([[essay]].has_notes)}}
</script>
```

For scalar values, `json(...)` returns the JSON representation of that value. For a wikilink or a relationship array made of wikilinks, it returns document summary objects:

```json
{
  "title": "Acceleration whiplash",
  "target": "acceleration-whiplash",
  "path": "/documents/acceleration-whiplash.md",
  "status": "Evergreened",
  "raw": "[[acceleration-whiplash]]",
  "deepLink": "ink://documents/acceleration-whiplash.md"
}
```

The JSON is escaped so it cannot close the surrounding script tag. Put it in a non-executable script tag, then parse it from a `scripts="sandboxed"` HTML block when you need to build markup with standard DOM APIs.

## Sheet Formula Parity

The same document target forms work in sheet formulas:

```txt
=[[newsletter-revenue]].B5
=[[project-alpha]].status
=[[launch-brief]].2
```

Use [Spreadsheet Formulas](/reference/spreadsheet-functions) for spreadsheet-specific syntax and IronCalc function behavior.

---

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

---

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

---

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

---

# Keyboard Shortcuts

Source: reference/keyboard-shortcuts.md
URL: /reference/keyboard-shortcuts

# Keyboard Shortcuts

Use `Cmd` on macOS and `Ctrl` on Windows/Linux unless stated otherwise. Actions depend on the active document, editor focus and available capabilities.

| Shortcut | Action |
| --- | --- |
| `Cmd/Ctrl+Shift+P` | Command palette |
| `Cmd/Ctrl+O` | Open file |
| `Cmd/Ctrl+P` | Quick Open |
| `Cmd/Ctrl+N` | New document |
| `Cmd/Ctrl+S` | Save |
| `Cmd/Ctrl+Shift+S` | Save as |
| `Cmd/Ctrl+W` | Close tab |
| `Cmd/Ctrl+,` | Settings |
| `Cmd/Ctrl+F` | Find in current document |
| `Cmd/Ctrl+Shift+F` | Search in folder |
| `Cmd/Ctrl+Z` | Undo |
| `Cmd/Ctrl+Shift+Z` | Redo; `Ctrl+Y` is also accepted on Windows/Linux |
| `Cmd/Ctrl+Shift+V` | Paste without formatting |
| `Cmd/Ctrl+\` | Toggle Source |
| `Cmd/Ctrl+Shift+T` | Toggle Outline |
| `Cmd/Ctrl+Shift+I` | Toggle Document history |
| `Cmd/Ctrl+Shift+L` | Toggle AI |
| `Cmd/Ctrl+Shift+O` | Open current document in a new window |
| `Cmd/Ctrl+Left` / `Cmd/Ctrl+Right` | Navigate back / forward when available |
| `Cmd/Ctrl+=` / `Cmd/Ctrl+-` | Zoom in / out |
| `Cmd/Ctrl+0` | Reset zoom |
| `Cmd/Ctrl+Backspace` | Delete current file |

## Rich Editor

| Shortcut | Action |
| --- | --- |
| `Cmd/Ctrl+B` / `Cmd/Ctrl+I` | Bold / italic |
| `Cmd/Ctrl+K` | Edit link |
| `Cmd/Ctrl+1` through `Cmd/Ctrl+6` | Heading levels 1–6 |
| `Esc` | Select current block |
| `Enter` | Return from block selection to text editing |
| `Shift+Up` / `Shift+Down` | Extend block selection |
| `Cmd/Ctrl+Shift+Up` / `Cmd/Ctrl+Shift+Down` | Move selected blocks |
| `Cmd/Ctrl+Enter` | Collapse or expand selected heading/list section |
| `Cmd/Ctrl+T` | Toggle paragraph/checklist |
| `Cmd/Ctrl+Shift+M` | Toggle highlight |
| `Cmd/Ctrl+Shift+Backtick` | Code block |

The old knowledge-interface shortcuts for favorites and Inbox organization are not active document commands. Use menus or the palette to inspect actions available in your current build.

---

# Distribution And Updates

Source: reference/release-channels.md
URL: /reference/release-channels

# Distribution And Updates

Public Ink distribution is not configured. The current application disables automatic update checks and upstream updater endpoints. There is no active Ink Stable or Alpha channel to select.

Use a [local source build](/start/install). Installing a newer local build is separate from saving or committing your documents.

The repository retains release infrastructure and historical upstream records, but upstream release assets, calendar version numbers and update manifests are not Ink downloads. Ink-owned hosting, signing, publication configuration and release validation are required before public distribution can be announced.

---

# Spreadsheet File Format

Source: reference/spreadsheet-format.md
URL: /reference/spreadsheet-format

# Spreadsheet File Format

Sheet documents are Markdown files with YAML frontmatter and a CSV-like body. The document uses `_display: sheet` when it should open in the spreadsheet editor. The `type` field remains ordinary semantic metadata.

For editing workflows, see [Use Spreadsheets](/guides/use-spreadsheets). For formula syntax and function references, see [Spreadsheet Formulas](/reference/spreadsheet-functions).

## Structure

```md
---
type: Project
_display: sheet
tags:
  - planning
_sheet:
  show_grid_lines: true
  frozen_rows: 1
  frozen_columns: 1
  columns:
    A:
      width: 180
  rows:
    "1":
      height: 32
  cells:
    E6:
      num_fmt: "0.00%"
      bold: true
---
Metric,January,February,March,Q1 Total
Subscriptions,1200,1350,1500,=SUM(B2:D2)
Expenses,650,700,760,=SUM(B3:D3)
Net,=B2-B3,=C2-C3,=D2-D3,=SUM(B4:D4)
Growth,,=(C4-B4)/B4,=(D4-C4)/C4,=(E4-B4)/B4
```

The frontmatter stores document metadata. The body stores rows and cells. There is no Markdown table wrapper, fenced code block, or embedded workbook blob.

## Frontmatter

Existing user metadata can remain in YAML, for example:

- `type`
- `status`
- `date`
- `tags`
- `url`
- relationship fields such as `belongs_to`, `related_to`, and custom wikilink properties

The `_display: sheet` field is the display-as marker. Omit it for ordinary text documents.

The `_sheet` key is reserved for spreadsheet presentation metadata. It follows the same system-field convention as other underscore-prefixed Ink fields: visible and editable in Source. The document interface has no knowledge-base Properties editor.

## Body

The body is CSV-like text:

- rows are separated by line breaks
- cells are separated by commas
- cells containing commas, quotes, or line breaks are quoted
- quotes inside quoted cells are escaped by doubling them
- empty trailing rows and columns may be omitted on save

Any cell whose input starts with `=` is treated as a formula. Other cells are treated as literal values.

## `_sheet` Metadata

Ink stores spreadsheet presentation state in `_sheet` as plain YAML.

| Field | Meaning |
| --- | --- |
| `show_grid_lines` | Whether grid lines are shown. |
| `frozen_rows` | Number of frozen rows from the top. |
| `frozen_columns` | Number of frozen columns from the left. |
| `columns.<column>.width` | Custom column width, keyed by column letter such as `A` or `BC`. |
| `rows."<row>".height` | Custom row height, keyed by one-based row number. |
| `cells.<cell>.num_fmt` | Number format code for a cell. |
| `cells.<cell>.bold` | Bold text style. |
| `cells.<cell>.italic` | Italic text style. |
| `cells.<cell>.underline` | Underline text style. |
| `cells.<cell>.strike` | Strikethrough text style. |
| `cells.<cell>.font_size` | Font size. |
| `cells.<cell>.font_color` | Text color. |
| `cells.<cell>.fill_color` | Cell fill color. |
| `cells.<cell>.horizontal_align` | Horizontal alignment. |
| `cells.<cell>.vertical_align` | Vertical alignment. |
| `cells.<cell>.wrap_text` | Text wrapping. |
| `cells.<cell>.border_top` | Top border style. |
| `cells.<cell>.border_right` | Right border style. |
| `cells.<cell>.border_bottom` | Bottom border style. |
| `cells.<cell>.border_left` | Left border style. |

Cell metadata is keyed by A1-style cell addresses such as `A1`, `B12`, or `AA30`.

Border values are stored as a style name with an optional color, for example:

```yaml
border_bottom: "thin #d0d7de"
```

## Number Formats

Number formats are stored in `num_fmt` using spreadsheet-style format codes. Common examples:

| Format | Example output |
| --- | --- |
| `#,##0` | `1,250` |
| `#,##0.00` | `1,250.50` |
| `0.00%` | `12.35%` |
| `$#,##0.00` | `$1,250.50` |
| `yyyy-mm-dd` | `2026-06-15` |

These formats affect presentation, not the underlying cell input in the CSV body.

## Markdown Style Import

When Ink imports a non-formula CSV cell, simple Markdown wrappers can seed initial styles:

| Cell text | Stored value | Style |
| --- | --- | --- |
| `**Revenue**` | `Revenue` | bold |
| `_Estimate_` | `Estimate` | italic |
| `***Total***` | `Total` | bold and italic |
| `~~Removed~~` | `Removed` | strike |

After save, the style belongs in `_sheet` metadata and the body keeps the unwrapped text.

## Wikilinks

Non-formula cells can store normal Ink wikilinks:

```csv
Account,Source
Newsletter,[[newsletter-revenue]]
Sponsors,[[sponsorship-pipeline]]
```

Formula cells can reference another sheet document with Ink's cross-sheet syntax:

```txt
=[[newsletter-revenue]].B5
=ROUND([[business-plan]].$E$12, 2)
=[[device]].power.watts
=[[launch-brief]].2
```

Cross-sheet cell references resolve another sheet document by wikilink target, then read a single A1-style cell. Frontmatter references resolve one document by wikilink target, then read a scalar property path after the dot. Numeric line references such as `[[launch-brief]].2` read one frontmatter-stripped raw body line and preserve commas as text. Missing, ambiguous, circular, very deep, or non-scalar references are treated as unresolved and surface as spreadsheet errors.

## Guidance For Agents And Scripts

When editing a sheet document programmatically:

- preserve the YAML frontmatter delimiter and ordinary Ink fields
- keep `_display: sheet` when the file should display as a spreadsheet
- keep spreadsheet presentation state under `_sheet`
- parse and serialize the body as CSV, not by splitting on every comma manually
- preserve formulas as formulas, including `[[sheet]].A1`, `[[note]].property.path`, and `[[note]].1` references
- avoid converting formulas to their displayed values
- quote CSV cells when they contain commas, quotes, or line breaks
- do not add workbook tabs inside one document; create another document with `_display: sheet` instead
- do not store opaque binary workbook state in the Markdown file

If a script cannot safely preserve `_sheet`, it should leave that block untouched and edit only the CSV body cells it understands.

---

# Spreadsheet Formulas

Source: reference/spreadsheet-functions.md
URL: /reference/spreadsheet-functions

# Spreadsheet Formulas

Formula cells start with `=` and are evaluated by IronCalc through Ink's sheet editor.

Ink adds cross-document sheet references on top of the normal spreadsheet formula model. Everything else should be treated as IronCalc formula behavior. IronCalc aims for Excel-compatible formulas, but the upstream project is still evolving, so verify advanced formulas against the IronCalc docs when precision matters.

The same `[[note]].field` target forms are also available to HTML block document expressions. Use [Document Expressions](/reference/document-expressions) for `{{...}}` syntax and HTML formatting helpers.

## Basic Syntax

| Syntax | Meaning |
| --- | --- |
| `=B2+B3-B4` | Arithmetic over cells. |
| `=SUM(B2:D2)` | Function call over a range. |
| `=ROUND(E6, 2)` | Function call with arguments. |
| `=IF(E6>0, "Up", "Down")` | Conditional expression. |
| `=$B$2` | Absolute column and row reference. |
| `=B$2` | Relative column, absolute row. |
| `=$B2` | Absolute column, relative row. |
| `=B2:D10` | A range in the current sheet document. |
| `="Q" & 1` | Text concatenation. |

Use parentheses when a model depends on precedence:

```txt
=(B2+B3-B4)/B5
```

## Ink Document References

Ink supports wikilink cell references for values that live in another sheet document:

```txt
=[[newsletter-revenue]].B5
=SUM(B2:D2)+[[sponsorship-pipeline]].E12
=ROUND([[business-plan]].$E$12, 2)
=[[launch-brief]].2
```

The target inside `[[...]]` resolves like a normal Ink wikilink. The cell address after the dot uses A1 notation.

Absolute markers follow spreadsheet copy behavior:

| Reference | Copy behavior |
| --- | --- |
| `[[revenue]].B5` | row and column can shift |
| `[[revenue]].$B$5` | row and column stay fixed |
| `[[revenue]].B$5` | row fixed, column can shift |
| `[[revenue]].$B5` | column fixed, row can shift |

Cross-sheet cell references currently resolve single cells. Keep range formulas inside one sheet document until cross-document ranges are explicitly supported.

Formulas can also read scalar frontmatter properties from a specific document:

```txt
=[[device.md]].power.watts
=[[project-alpha]].status
=[[book-notes/the-design-of-everyday-things.md]].rating
```

The target resolves like a wikilink, and the dot path reads nested frontmatter keys. Numbers, booleans, and strings become formula literals. Missing documents, ambiguous document targets, missing properties, arrays, maps, and other non-scalar values resolve to `#N/A`.

A first segment that looks like an A1 cell address, such as `B2`, is treated as a cross-sheet cell reference. Use property names that do not collide with A1 notation for frontmatter formulas.

Formulas can read one raw Markdown body line from any document with numeric dot notation:

```txt
=[[launch-brief]].1
=[[launch-brief]].2
```

Line references exclude YAML frontmatter, are 1-based, and preserve commas as text. `[[note]].A1` still means grid/cell access and can split comma-separated content; `[[note]].1` means the whole first body line.

## Autocomplete Functions

Ink's formula autocomplete exposes the implemented function catalog from the bundled IronCalc engine. The current catalog has 195 functions.

The dropdown shows a small ranked set of matches while you type. Keep typing to narrow the result list. Function names with digits and dots, such as `BIN2DEC` and `ERFC.PRECISE`, are supported.

### Logical

`AND`, `FALSE`, `IF`, `IFERROR`, `IFNA`, `IFS`, `NOT`, `OR`, `SWITCH`, `TRUE`, `XOR`

### Math and trigonometry

`ABS`, `ACOS`, `ACOSH`, `ASIN`, `ASINH`, `ATAN`, `ATAN2`, `ATANH`, `COS`, `COSH`, `PI`, `POWER`, `PRODUCT`, `RAND`, `RANDBETWEEN`, `ROUND`, `ROUNDDOWN`, `ROUNDUP`, `SIN`, `SINH`, `SQRT`, `SQRTPI`, `SUM`, `SUMIF`, `SUMIFS`, `TAN`, `TANH`, `SUBTOTAL`

### Lookup and reference

`CHOOSE`, `COLUMN`, `COLUMNS`, `HLOOKUP`, `INDEX`, `INDIRECT`, `LOOKUP`, `MATCH`, `OFFSET`, `ROW`, `ROWS`, `VLOOKUP`, `XLOOKUP`

### Text Functions

`CONCAT`, `CONCATENATE`, `EXACT`, `FIND`, `LEFT`, `LEN`, `LOWER`, `MID`, `REPT`, `RIGHT`, `SEARCH`, `SUBSTITUTE`, `T`, `TEXT`, `TEXTAFTER`, `TEXTBEFORE`, `TEXTJOIN`, `TRIM`, `UNICODE`, `UPPER`, `VALUE`, `VALUETOTEXT`

### Information

`ERROR.TYPE`, `FORMULATEXT`, `ISBLANK`, `ISERR`, `ISERROR`, `ISEVEN`, `ISFORMULA`, `ISLOGICAL`, `ISNA`, `ISNONTEXT`, `ISNUMBER`, `ISODD`, `ISREF`, `ISTEXT`, `NA`, `SHEET`, `TYPE`

### Statistical

`AVERAGE`, `AVERAGEA`, `AVERAGEIF`, `AVERAGEIFS`, `COUNT`, `COUNTA`, `COUNTBLANK`, `COUNTIF`, `COUNTIFS`, `GEOMEAN`, `MAX`, `MAXIFS`, `MIN`, `MINIFS`

### Date and time

`DATE`, `DAY`, `EDATE`, `EOMONTH`, `MONTH`, `NOW`, `TODAY`, `YEAR`

### Financial

`CUMIPMT`, `CUMPRINC`, `DB`, `DDB`, `DOLLARDE`, `DOLLARFR`, `EFFECT`, `FV`, `IPMT`, `IRR`, `ISPMT`, `MIRR`, `NOMINAL`, `NPER`, `NPV`, `PDURATION`, `PMT`, `PPMT`, `PV`, `RATE`, `RRI`, `SLN`, `SYD`, `TBILLEQ`, `TBILLPRICE`, `TBILLYIELD`, `XIRR`, `XNPV`

### Engineering

`BESSELI`, `BESSELJ`, `BESSELK`, `BESSELY`, `BIN2DEC`, `BIN2HEX`, `BIN2OCT`, `BITAND`, `BITLSHIFT`, `BITOR`, `BITRSHIFT`, `BITXOR`, `COMPLEX`, `CONVERT`, `DEC2BIN`, `DEC2HEX`, `DEC2OCT`, `DELTA`, `ERF`, `ERF.PRECISE`, `ERFC`, `ERFC.PRECISE`, `GESTEP`, `HEX2BIN`, `HEX2DEC`, `HEX2OCT`, `IMABS`, `IMAGINARY`, `IMARGUMENT`, `IMCONJUGATE`, `IMCOS`, `IMCOSH`, `IMCOT`, `IMCSC`, `IMCSCH`, `IMDIV`, `IMEXP`, `IMLN`, `IMLOG10`, `IMLOG2`, `IMPOWER`, `IMPRODUCT`, `IMREAL`, `IMSEC`, `IMSECH`, `IMSIN`, `IMSINH`, `IMSQRT`, `IMSUB`, `IMSUM`, `IMTAN`, `OCT2BIN`, `OCT2DEC`, `OCT2HEX`

## Examples

### Totals

```txt
=SUM(B2:D2)
=B2+B3-B4
=SUM(B2:D2)-SUM(B4:D4)
```

### Growth And Percentages

```txt
=(C5-B5)/B5
=IF(B5=0, 0, (C5-B5)/B5)
=ROUND((C5-B5)/B5, 4)
```

Format the result as a percentage with a cell `num_fmt` such as `0.00%`.

### Conditional Logic

```txt
=IF(E5>10000, "On track", "Review")
=IFS(E5>10000, "High", E5>5000, "Medium", TRUE, "Low")
=IFERROR(B5/B4, 0)
```

### Dates

```txt
=TODAY()
=DATE(2026, 6, 15)
=YEAR(TODAY())
=MONTH(TODAY())
```

### Text

```txt
=CONCAT(A2, " - ", B2)
=UPPER(A2)
=TRIM(A2)
=TEXT(B2, "$#,##0.00")
```

### Lookup

```txt
=INDEX(B2:E10, 3, 2)
=MATCH("Revenue", A2:A20, 0)
=VLOOKUP("Revenue", A2:E20, 5, FALSE)
=XLOOKUP("Revenue", A2:A20, E2:E20)
```

### Cross-Sheet Model

```txt
=[[newsletter-revenue]].E5
=SUM(B2:D2)+[[sponsorship-pipeline]].E12
=IF([[business-plan]].$E$12>0, [[business-plan]].$E$12, 0)
=[[launch-brief]].2
```

## IronCalc Function Families

IronCalc documents formulas by category. Use these upstream pages for detailed syntax and examples. The upstream documentation may include newer functions that are not yet present in Ink's bundled IronCalc version.

| Family | Link |
| --- | --- |
| Lookup and reference | [IronCalc lookup and reference](https://docs.ironcalc.com/functions/lookup-and-reference.html) |
| Financial | [IronCalc financial](https://docs.ironcalc.com/functions/financial.html) |
| Engineering | [IronCalc engineering](https://docs.ironcalc.com/functions/engineering.html) |
| Database | [IronCalc database](https://docs.ironcalc.com/functions/database.html) |
| Statistical | [IronCalc statistical](https://docs.ironcalc.com/functions/statistical.html) |
| Text | [IronCalc text](https://docs.ironcalc.com/functions/text.html) |
| Math and trigonometry | [IronCalc math and trigonometry](https://docs.ironcalc.com/functions/math-and-trigonometry.html) |
| Logical | [IronCalc logical](https://docs.ironcalc.com/functions/logical.html) |
| Date and time | [IronCalc date and time](https://docs.ironcalc.com/functions/date-and-time.html) |
| Information | [IronCalc information](https://docs.ironcalc.com/functions/information.html) |

IronCalc also documents [value types](https://docs.ironcalc.com/features/value-types.html), [error types](https://docs.ironcalc.com/features/error-types.html), [optional arguments](https://docs.ironcalc.com/features/optional-arguments.html), and [formatting values](https://docs.ironcalc.com/features/formatting-values.html).

For current upstream gaps, see IronCalc's [unsupported features](https://docs.ironcalc.com/features/unsupported-features.html).

---

# Platform Targets

Source: reference/supported-platforms.md
URL: /reference/supported-platforms

# Platform Targets

Ink is built with Tauri. The repository includes desktop targets for macOS, Windows and Linux, but public Ink installers and an official download service are not configured. A build target is not evidence of a published or fully validated release.

| Target | Current status |
| --- | --- |
| macOS | Main local development environment; source builds use the Ink application identity. |
| Windows | Retained desktop build target; packaging and native behavior need validation for each release. |
| Linux | Retained desktop build target; system dependencies and WebKitGTK behavior vary by distribution. |
| iOS / iPad | Retained development target, minimum iOS 15; requires Apple tooling and device/simulator validation. It is not a public mobile release. |

See [Install Ink](/start/install) for source-build instructions. Desktop Git/CLI-agent workflows should not be assumed available on mobile.

For a platform issue, include the build revision, OS version, CPU architecture, steps to reproduce and whether the folder uses Git. Remove private document contents and credentials from diagnostics.

---

# AI Agent Not Found

Source: troubleshooting/ai-agent-not-found.md
URL: /troubleshooting/ai-agent-not-found

# AI Agent Not Found

Ink can only launch local CLI agents that are installed and discoverable.

## Symptoms

- The AI panel says no supported agent is available.
- Claude Code or another agent works in one shell but not in Ink.

## Checks

Open a terminal and run the agent command directly. For Claude Code:

```bash
claude --version
```

If the command fails, install or repair the agent first.

## Path Issues

Desktop apps can inherit a different `PATH` from your interactive shell. Ink checks common install locations, but shell setup can still vary. Prefer installing CLI tools in standard locations or making them available from your login shell.

---

# Folder Or File Not Loading

Source: troubleshooting/file-or-folder-not-loading.md
URL: /troubleshooting/file-or-folder-not-loading

# Folder Or File Not Loading

Confirm the path still exists and the current user can read it. If it moved, use **Open file…** or **Open folder** to select its new location. Grant the application access through the operating system when required.

Try a small local folder to distinguish a path/permission problem from a content problem. The Files tree is scoped to the selected root; a file outside that root need not appear in the tree even if it is open in a tab.

If changes from another editor are not visible, save your pending edits and use the reload action available in the command palette. Preserve any unsaved buffer before changing folders or restarting.

Git is optional. For a Git-specific failure, inspect `git status` in the repository and see [Sync Conflicts](/troubleshooting/sync-conflicts) or [Git Authentication](/troubleshooting/git-auth).

---

# Git Authentication

Source: troubleshooting/git-auth.md
URL: /troubleshooting/git-auth

# Git Authentication

Ink uses system Git authentication. It does not manage provider passwords directly.

## Symptoms

- Push fails.
- Pull asks for credentials repeatedly.
- Remote fetch works in one terminal but not in Ink.

## Checks

1. Open a terminal.
2. `cd` into the folder.
3. Run `git remote -v`.
4. Run `git fetch`.

If `git fetch` fails in the terminal, fix system Git auth first.

## Common Fixes

- Sign in with GitHub CLI.
- Configure SSH keys.
- Update the remote URL.
- Check your credential helper.

---

# Model Provider Connection

Source: troubleshooting/model-provider-connection.md
URL: /troubleshooting/model-provider-connection

# Model Provider Connection

Use this checklist when a local or API model provider does not connect.

## Local Providers

For Ollama or LM Studio:

1. Start the local model server.
2. Confirm the base URL in Ink matches the server.
3. Confirm the model ID is installed and loaded by the provider.
4. Use the Settings test action again.

## API Providers

For hosted providers:

1. Confirm the provider kind and endpoint.
2. Confirm the model ID exists for your account.
3. Confirm the API key is saved locally or available in the configured environment variable.
4. Avoid storing secrets in document content.

## Chat Mode Boundary

Direct model targets run in chat mode. If you need file-editing tools, use a coding agent target such as Claude Code, Codex, OpenCode, Pi, or Antigravity CLI.

---

# Sync Conflicts

Source: troubleshooting/sync-conflicts.md
URL: /troubleshooting/sync-conflicts

# Sync Conflicts

Sync conflicts happen when local and remote changes touch the same content.

## What To Do

1. Stop editing the conflicted document.
2. Open the conflict resolver if Ink presents it.
3. Review both sides.
4. Choose the correct content or merge manually.
5. Commit the resolved file.
6. Push again.

## Prevent Conflicts

- Pull before starting work on another device.
- Push after meaningful sessions.
- Keep AI-generated edits in small commits.
- Avoid editing the same document on multiple devices at the same time.

---

# Download Ink

Source: download/index.md
URL: /download/

# Download Ink

Ink release downloads are not published yet. For local development, follow the repository's Getting Started guide. Tolaria installers are not Ink installers.