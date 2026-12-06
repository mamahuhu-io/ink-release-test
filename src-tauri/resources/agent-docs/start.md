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