# Ink terminology and migration boundaries

Use these names for current application contracts. Names describe responsibility; they are not instructions to rewrite user files or historical records.

| Term | Meaning | Does not imply |
| --- | --- | --- |
| File / `FileEntry` | Disk file / its indexed metadata | An editor buffer or a knowledge entity |
| Folder / `FolderNode` | Filesystem directory / directory-tree model | A Git repository or permission grant |
| Document / document tab | Open file with editor/session/save state | A required YAML schema |
| `DocumentRoot` | Explicitly selected document directory | Every recent folder, a parent Git root or AI write authority |
| `RecentFolder` | Remembered navigation entry | An active index or mounted graph |
| Document session | Restored tab paths and active selection | Recovery source or disk content authority |
| Recovery journal | Pending unsaved source | A rebuildable index cache |
| Git repository | Actual Git work tree | The same path as the selected document root |
| AI context | Material/context selected for a conversation | Permission to read/write every related path |
| `allowedRoots` / `writableRoots` | Canonical operation-time tool grants | Authority inferred from history or prompt text |

## Current contract names

Native source I/O uses `read_document_source`, `validate_document_source`, `create_document_source` and `save_document_source`. Source/file-entry requests use explicit document-root/path fields; verify exact casing at each Tauri/HTTP boundary. Current document windows use `window=document`, `document-*` labels and `ink:document-window:` state. Browser document HTTP routes use `/api/documents`.

Change producers, consumers, mocks and regressions together. Do not introduce retired vault/note command aliases, old root-field fallback or dual writes as a naming shortcut. Existing current-format restoration is distinct from adding an upstream compatibility reader.

## Names and data that remain stable

- Preserve user Markdown/YAML, unknown frontmatter, explicit titles, attachments and paths. Fields such as `type: Note`, `allNotes`, `defaultForNewNotes` and `_width` are retained data formats; the internal `documentWidth` name does not change `_width` on disk.
- Preserve third-party names such as BlockNote, release-note wording and Mermaid `Note` syntax.
- Preserve existing stable analytics event identifiers, persisted keys and timing identities unless a separately designed migration explicitly changes them. A terminology search hit alone is not sufficient authority.
- Keep historical ADRs, original attribution, licenses, Git commits and user-written commit messages intact. Newly generated application wording follows current document/file terminology.
- Negative tests may intentionally contain rejected old identifiers. Removing their fixtures can remove regression protection.

## Scope and acceptance

Term unification must preserve source bytes, save ordering, collision protection, root authorization and recovery behavior. Selecting `project/docs` must not grant tools access to all of `project`; opening one external file must not authorize sibling files. Retained parsing/rendering is not evidence that old knowledge-management UI is enabled.

Use the command manifest, exclusion policy, actual UI entry and native registration together to assess availability. Test relevant behavior, not only string absence. New code follows [AGENTS.md](../AGENTS.md); a full-text scan is an inventory, not proof of product-wide migration completion.

## Closeout and separately scoped work

The current terminology closeout covers contributor wording, the supported-locale maintenance contract and a durable follow-up register. Current model/command contracts above remain authoritative; old task slices in the private archive are historical evidence.

The exact next steps for local quality gates, dependency remediation and legacy knowledge-feature removal are independent work in [development status](DEVELOPMENT-STATUS.md), not conditions that silently expand terminology unification. Retained format readers and excluded command identifiers are not grounds for deleting shared code or rewriting user files. New findings require concrete source/consumer evidence and separately agreed scope.
