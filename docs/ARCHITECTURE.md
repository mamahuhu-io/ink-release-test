# Ink architecture

This reference describes the checked-in document application. Read [product boundaries](PRODUCT-BOUNDARIES.md), [terminology](TERMINOLOGY.md) and [abstractions](ABSTRACTIONS.md) alongside it. ADRs record decisions at their original point in time; their implementation status is not automatically current.

## Product and application identity

Ink is a local-first Markdown editor for individual files and explicitly selected folders, with optional Git and AI. User Markdown, YAML and attachments remain ordinary files. Installation state belongs to Ink's configuration and browser storage, not hidden product metadata added to every document folder.

The production identifier is `io.mamahuhu.ink`; development uses `io.mamahuhu.ink.dev`. Rust and Node share [app-config-policy.json](../mcp-server/app-config-policy.json). The policy reads the current Ink namespace only. It does not import upstream application settings, credentials or folder registries. See [ADR-0184](adr/0184-ink-independent-application-identity.md).

Desktop icons use Tauri's automatically merged `tauri.macos.conf.json`, `tauri.windows.conf.json` and `tauri.linux.conf.json`. macOS bundles `icons/icon.icns`, Windows bundles `icons/icon.ico`, and Linux bundles the multi-size PNGs. Each desktop platform has dedicated light/dark runtime PNGs under `src-tauri/icons/{macos,windows,linux}/`; `app_icon.rs` selects them at compile time before the existing theme/accent update. The macOS runtime artwork and ICNS share the same transparent margins, so starting the app does not restore the oversized shared artwork.

iOS uses the legacy opaque AppIcon catalog in `src-tauri/gen/apple/Assets.xcassets/AppIcon.appiconset`, mirrored in `src-tauri/icons/ios`. Android launcher resources in `src-tauri/icons/android` include legacy, adaptive and API 33 monochrome variants; there is no generated Android native project yet. Web favicon and touch icons live in `public/`. Platform icon source artwork is retained; regenerating all targets from one shared PNG would discard these platform-specific margins and masks.

## Runtime composition

| Entry | Responsibility |
| --- | --- |
| `src/main.tsx` | Renderer startup |
| `src/App.tsx` | Main/document window composition and lightweight AI-window routing |
| `src/app/useDocumentNavigation.ts` | Selected folder, settings, root scope, index and navigation composition |
| `src/app/DocumentApplicationSurface.tsx` | Application surface composition |
| `src/app/useDocumentCommands.ts` | Current document command dispatch |
| `src/app/useDocumentFileOperations.ts` | Document file-operation composition |
| `src/app/useDocumentGitWorkflows.ts` | Git workflows and dialog coordination |
| `src-tauri/src/lib.rs` | Native module and Tauri command registration |
| `src/mock-tauri/` | Browser-development command handlers and fixtures |

Browser mode uses fixtures and development adapters; a browser test does not establish native filesystem, window, signing or installation behavior.

The isolated GitHub release-test profile enables the existing updater only in a disposable build checkout, with an independent application/settings identity and Stable feed. Production update configuration remains unchanged. See [release testing](RELEASE-TESTING.md) and [ADR-0222](adr/0222-isolated-release-test-profile.md).

## Documents, roots and permissions

`FileEntry` describes an indexed disk file; an open document has separate editor content, tab and save state. `FolderNode` describes a directory tree. [documentRoots.ts](../src/models/documentRoots.ts) owns `RecentFolder` and `DocumentRoot` independently of UI component types.

`useFolderRegistry` owns recent-folder navigation. `useDocumentRoots` projects the explicitly selected directory and supported presentation metadata. `useDocumentRootScope` derives the selected index/visible roots. An empty selection does not infer a root, and a selected path can be valid without a recent-folder entry. Main-window scope synchronization is separate from document-window state.

Recent-folder membership, Git repository discovery and AI tool permissions are separate authorities. Selecting `project/docs` does not implicitly grant write access to all of `project`. Standalone document access authorizes the selected file rather than its siblings. Native access checks remain authoritative even when the renderer has a path. See [ADR-0195](adr/0195-document-roots-and-recent-folders.md) and [ADR-0198](adr/0198-individual-document-access.md).

## Source, buffers and recovery

Three representations serve different purposes:

1. Disk source is the persisted Markdown/YAML authority.
2. Rich/source editor buffers own unsaved edits.
3. The file index and content caches are derived read models.

`useDocumentActions` composes creation, rename, frontmatter and wikilink actions. `useEditorSave` buffers changes and schedules persistence; `useAppSave` coordinates application-level saves and path changes. Manual save and file mutations flush the relevant editor state before proceeding. Save failures must remain visible and must not clear recoverable content. Pathless wikilink creation without a selected destination asks for a folder for a simple target, or a final file through the existing Save As panel for a qualified target. The panel exposes the requested path and lets the user create/select its parent. Ink grants only the final file and keeps folder history unchanged. Successful creation dismisses welcome before handing selection to the file; cancellation or write failure retains the source draft.

`useDocumentSession` persists tab paths and active selection. `documentDrafts.ts` journals unsaved source separately. Startup restores the active document before filling other tabs. An unloaded tab is not an empty document to save. Index refresh, external changes and root switches must preserve dirty-buffer ownership and reject obsolete asynchronous results.

Draft session metadata records active identity and relative tab order independently of the native source snapshots. Recovery filters metadata against recovered identities and retains unknown recovered drafts. Backup failures are isolated per buffer so one unavailable draft cannot prevent later drafts from committing; failed sources remain pending for retry.

Creation and rename use explicit paths and roots. Plain Markdown creation does not inject the old knowledge-template workflow. Existing user fields are preserved; terminology cleanup is not a user-data migration.

Startup offers existing documents, existing folders and empty-folder creation. The retired Starter download callback, environment setting and native command are removed. Ordinary Git cloning and directory availability checks retain their separate owners. Folder label presentation lives in `utils/folderLabels.ts`.

## Diagrams

Fenced `mermaid` blocks remain Markdown source owned by the editor pipeline. `renderDiagram` is the only Pele boundary: it normalizes timeline period labels, applies the measured width and fonts, and returns sanitized-by-contract SVG. `MermaidDiagram` measures its figure in width buckets, renders only while visible, and serializes renders through the diagram queue. The theme runtime publishes `--pele-*` variables on both inline figures and portaled lightboxes; `classDef` and `style` directives inside a note remain local overrides. Pele output has no `<style>` or `foreignObject`, so the DOMPurify `SafeSvgDiv` path uses SVG-only profiles and rejects style elements and HTML/foreignObject before insertion. Timeline normalization skips complete YAML frontmatter and preserves its original bytes. See [ADR-0220](adr/0220-pele-mermaid-renderer.md).

## Document PDF export

`useEditorPdfExport` prepares the active document's rendered view before `documentPdfExport` opens the platform print/save path. The current native capability reports direct PDF saving as unavailable, so desktop export uses the native print panel. Its IPC acknowledgement only starts printing; it does not signal that the panel has closed.

Print-media rules in `Editor.css` isolate the existing `data-document-pdf-export-root` and hide application chrome for the entire print lifecycle. They do not depend on a timed body class or a JavaScript completion event. Returning to screen media restores the normal application layout, including after cancellation or repeated export; user Markdown is unchanged.

## Native filesystem and index

Untitled documents use `models/openDocument.ts`, `useDraftWorkspace`, `DraftBuffer` and native `document_drafts/` (ADR-0215). Generic creation is pathless; explicit folder creation retains the real-file flow. Native app-local backups use leased revisions independently of selected folders, indexed files and legacy recovery journals. First save retains the editor identity and binds an authorized file (ADR-0216). `useDraftCloseLifecycle` prepares Save/Discard/Cancel decisions for tab, window and application exit; discard markers precede private cleanup. Native application quit serializes editor preparation and commits only after every window agrees (ADR-0217). Canceled pickers, changed revisions and failed writes keep uncommitted documents open.

| Module | Responsibility |
| --- | --- |
| `src-tauri/src/file_index.rs`, `file_index/` | File/folder models, scanning, parsing, filtering and derived cache |
| `src-tauri/src/document_source.rs` | Document source I/O |
| `src-tauri/src/filesystem.rs`, `filesystem/` | File/folder operations, rename transactions and recovery |
| `src-tauri/src/document_access.rs` | Individual-document authorization |
| `src-tauri/src/document_assets.rs`, `asset_scope.rs` | Referenced asset access |
| `src-tauri/src/document_locations.rs` and related owner/lock modules | Shared recent-folder persistence and transactions |
| `src-tauri/src/individual_document_watcher.rs` | Individual-file change observation |
| `src/hooks/useFileIndex.ts` | Renderer index lifecycle and mutation facade |
| `src/hooks/useDocumentChangeBridge.ts` | Document change coordination |

Current source commands include `read_document_source`, `validate_document_source`, `create_document_source` and `save_document_source`; check native registration and all consumers together when changing IPC. The old vault module/command aliases are not the current provider contract. `metadata_views.rs` retains read-only format support without enabling a knowledge-management interface. Only `list_views` is registered; dedicated view save/delete commands are removed. Reading views never creates a destination directory or migrates `.ink/views` files. Ordinary source/file operations remain independent. See [ADR-0205](adr/0205-file-index-model-ownership.md).

## Windows and shutdown

`windowMode.ts` recognizes `window=document` and the current `ink:document-window:` cache. Document windows have explicit file/root/title context. The AI workspace uses `window=ai-workspace` and its separate state. Neither window context grants filesystem permissions.

`useDocumentExit` and native `document_exit.rs` coordinate pending saves. Application quit waits for the main window and `document-*` editor windows; failed saves cancel exit. Closing one window and quitting the application are distinct flows. Do not restore old `note-*` routing during terminology maintenance.

## Git

Git is optional. A document directory is not necessarily a repository root; `src-tauri/src/git/` resolves repository context and scoped operations. Parent-repository discovery must not widen document operation scope. Renderer Git workflows coordinate modified files, commit drafts, remote status, sync and conflict handling.

User commit messages and historical Git commits are user data. Generated fallback wording uses file terminology. Adding a remote, committing locally, pushing and resolving conflicts are distinct actions; a local commit is not remote delivery proof.

## AI and MCP

CLI agent orchestration, direct models, conversation state and MCP tooling have separate responsibilities. Native process/runtime modules live under `src-tauri/src/`; the standalone MCP implementation lives in `mcp-server/`.

The MCP implementation is installed through the root pnpm workspace and root lockfile. Its bundled Node resources remain separate runtime processes; workspace installation does not merge their permissions or process ownership. The separate website retains its own npm installation. See [dependency sources](DEPENDENCY-SOURCES.md) for package-manager and patch ownership.

`mcp-server/tool-scope.js` validates allowed and writable roots at operation time, resolves canonical targets and rejects missing/ambiguous relative paths. Recent folders and conversation context do not silently grant access. Direct conversation models do not acquire CLI filesystem tools just by sharing UI. AI guidance installation is an explicit action, not an implicit write to every opened folder.

`site/` is the input for `scripts/build-agent-docs.mjs`, which generates `src-tauri/resources/agent-docs/`. Keep user and agent documentation aligned with enabled commands.

## Presentation and themes

React/TypeScript, BlockNote and CodeMirror provide the renderer; Tauri/Rust owns native services. Use existing shadcn/ui controls and Ink design tokens. User-visible copy belongs in the locale catalogues.

Light/Dark/System appearance and writing-theme selection are separate. Version 1 JSON themes provide validated colors/typography; version 2 folders add validated local fonts and constrained editor CSS. They do not accept arbitrary application CSS or network resources. See [custom themes](CUSTOM-THEMES.md) and [theme packages](THEME-PACKAGES.md). Keep the examples and their licenses in `docs/themes/`: tests import these resources directly.

## Validation, distribution and documentation

`AGENTS.md` defines development requirements. Local hooks implement commit/push checks; `.chunk/` provides sidecar lanes; `.circleci/config.yml` owns the outer-loop pipeline. CodeScene is optional; local Codacy/security checks remain required. See [ADR-0208](adr/0208-local-quality-gates-and-main-branch.md).

The current delivery branch is `main`. Configured build jobs do not prove successful cross-platform releases. Update UI is disabled by `src/shared/documentEdition.json`; signing, hosting and publication remain separate setup and validation work. Linux builds also need access to the pinned dependency described in [dependency sources](DEPENDENCY-SOURCES.md).

Native updates use Tauri v2 payloads and detached signatures: macOS `.app.tar.gz`, Linux `.AppImage` with the existing native `.deb` fallback, and Windows NSIS `.exe` or `.msi`. The updater keeps Rustls transport but disables its unused v1 ZIP compatibility feature. CircleCI enables v2 artifact generation only in release build configuration and rejects missing/empty signatures or payloads before publishing metadata. See [ADR-0212](adr/0212-native-v2-updater-artifacts.md).

Formal documentation lives in `docs/`, user-guide sources in `site/`, and the separate website in `website/`. Private development evidence is excluded from future public export. See [documentation maintenance](README.md), [development status](DEVELOPMENT-STATUS.md) and [brand assets](brand-identity.md).

## Complete local security baselines

[ADR-0209](adr/0209-complete-file-security-baselines.md) strengthens the local safety net. The Codacy gate resolves one verified comparison commit, prepares a disposable local checkout and applies current analysis configuration to both revisions. Complete SARIF results compare touched files and dependency lockfiles, including file-level/no-line findings, by counted identities while retaining added-line blocking. ESLint matches existing diagnostics only against unchanged original source statements. New files, missing output/locations or inconsistent analyzers fail closed. Baseline worktrees are removed after analysis; product files and user data are not migrated. Rust coverage commands retain the 85% floor with full project-source scope.

Document retargeting supports ordinary folder destinations only; knowledge-type reassignment and type drag/drop are retired. Saving never renames a document from its H1: manual rename owns path changes, and the path registry redirects later saves to the current filename. The retired native `auto_rename_untitled` command is unregistered and removed.

Current app navigation and retained metadata queries use separate types; see [ADR-0211](adr/0211-navigation-and-metadata-query-boundaries.md). File moves and folder operations update document/tab paths without creating entity navigation. Per-directory preferences write only current known UI fields. Window frame persistence requires an explicit logical coordinate marker; runtime OS DPI conversion and screen fitting remain intact.

AI defaults persist only the canonical target identifier across native settings, renderer and browser mocks. Registration and removal of MCP entries touches supported clients only; Gemini CLI settings are not a migration target. See [ADR-0210](adr/0210-canonical-ai-target-settings.md).

Document-history command identity is shared by the manifest, native menu state and renderer as `view-toggle-document-history`. UI labels remain localized; no Properties alias is kept. The command registry no longer constructs excluded sheet-creation or palette deep-link commands. Preview copying and inbound deep-link routing retain their current owners.

`SingleEditorView` supplies only slash/emoji suggestion callbacks to `EditorInteractionControllers`; it avoids constructing unmounted knowledge suggestion providers. This cleanup leaves document link activation, source/sheet autocomplete and read-only metadata/view parsing unchanged.

The document list now accepts only current navigation selections, matching its application owner. It does not construct entity/relationship-group presentation, saved-view/type editing or archive-filter controls. Independent metadata query readers remain available for supported file formats. Derived WorkspaceIdentity carries path/display/availability information without mount/default-creation flags; actual preferred creation roots and operation grants remain separate. See [ADR-0213](adr/0213-document-list-presentation-and-provenance.md).

Current contribution UI owns only configured Ink channels and sanitized local diagnostics; inherited upstream marketing cards are removed. Editor content state no longer exports unused archive/H1 fields, while shared metadata queries, indexed source formats and actual document-status owners remain unchanged. This is auxiliary code retirement under existing boundaries, with no new dependency, storage strategy or architecture decision.

Git hooks share a NUL-safe check-scope classifier for private review artifacts. Normal differential security scanning always precedes heavy-check selection; scanner/hook/CI changes and executable/unknown inputs retain full checks. The receive-side base owns push classification, and site builds remain independent for mixed changes. Expired terminology Trivy modes are removed; ordinary Opengrep/Trivy and complete baseline/report checks remain. See [ADR-0214](adr/0214-review-artifact-check-scope.md).

Orphan generic accent/emoji/breadcrumb controls and the example feature-flag API are retired. Current editor emoji search/insertion, icon detection, workspace colors and explicit analytics/crash-reporting controls retain their existing contracts. Release channels still label analytics identity; they do not enable an unused all-features flag mirror.

## Unused transport and adapter retirement

The current AI surface uses get_ai_agents_status, stream_ai_agent and stream_ai_model. The unused standalone check_claude_cli/stream_claude_chat IPC registrations, renderer transport/prompt helpers and exclusive invocation builders are retired. Shared Claude discovery, agent execution, subprocess fallback behavior, stream ownership/cancellation and allowed/writable-root enforcement remain current. Model streaming still owns its shared event channel independently.

Current metadata queries use filterEntries and retained source/view/relationship readers directly. The unconsumed CollectionDefinition/presentation/resolve adapter layer is removed; MetadataQuerySelection and query fixtures for actual readers remain. Current document outline uses TableOfContentsPanel, tableOfContentsModel and its worker; the duplicate unused utils extractor is removed.

The retired Backlinks palette action is omitted at its producer as well as rejected by command policy. Uncalled knowledge-interface analytics and unused group-search/view-routing helpers are removed; current History, document search, metadata queries and folder-move telemetry stay independent. Package metadata identifies Ink as a local-first Markdown document editor, with upstream authorship and licensing preserved.

Creation directly builds ordinary Markdown and accepts explicit destination/root and source options; it does not construct knowledge-type YAML and overwrite it in a later layer. `retainOpenTabs` owns document-tab retention independently of content generation. The current `note_created` event identifies known creation surfaces with safe metadata. Existing source parsing, sheet rendering, root authorization, collision protection and serialized rapid creation retain their owners.

Directory-theme CSS keeps its screen-only compilation and selector specificity through stable editor structure. The removed PDF body-state class is not a theme dependency; native/browser export still follows the actual print-media lifecycle.

Document PDF printing excludes only empty BlockNote inline placeholder pseudo-elements inside the export root, regardless of focus. Screen editing hints, real document text, list markers and source bytes retain their existing behavior.

Document printing renders unordered markers as foreground glyphs, preserving nested marker shapes without requiring background graphics. The app-owned status footer is removed from print layout so hidden chrome cannot add a trailing page; document content and deliberate pagination remain intact.

### First save of an untitled document

`useDraftWorkspace` retains an `OpenDocument` buffer and the same `DraftEditor` instance as it changes from `DraftDocument` to `FileDocument`. `draftFirstSave` coordinates the picker, explicit replacement confirmation, native backup, owned attachment export, source publication and binding. Captured local and native revisions prevent an old save from acknowledging newer input. Managed file entries are added to session persistence; selecting their indexed path returns to the existing managed editor rather than opening a second writer.

`DraftFiles` holds native window-scoped destination plans and bound file capabilities. Renderer IPC cannot supply a replacement path for subsequent writes. First save requires an existing exact-file authorization, a live draft lease and expected native revision. `draft_file_io` stages complete bytes, publishes new files exclusively and guards replacements against changed bytes. `draft_attachments` stages owned uploads in application data and exports collision-safe copies beside the selected file without granting general renderer access to that directory. Save/export journals retain recovery bytes for partial retries. See ADR-0216 for publication and ADR-0217 for close/recovery; explicit file-controller capabilities use the transfer boundary in ADR-0218.

### Prepared close and recovery

`useDocumentExit` binds window close and native prepare/commit events, blocks input and command mutations, and acknowledges request-scoped results. `document_exit_sequence` orders participants and phases; `document_exit` targets one window per event, drains Git before committing and refuses implicit approval for newly opened editors. Discard decisions remain in memory until every window prepares. The same `draftClosePlan` checks captured revisions before tab/window commits.

Explicit discard checks the native lease/revision, writes a tombstone, then attempts symlink-safe collection inside that private draft directory. Saved close verifies the document and exported attachments; changed or recovery-exported resources retain private bytes. `draftRecoveredAssets` and the native recovery command copy owned staged assets associated with an authorized original file to an authorized recovery destination. `DraftEditor` preserves staged asset URIs during rich serialization; `DraftBuffer` makes only selected-directory assets portable. Legacy journals containing raw private absolute paths are recognized outside YAML/code examples, and native export accepts only exact registered paths. `DocumentRecoverySurface` creates the exclusive file copy before acknowledging the old journal, and passes portable content to tab adoption without changing the original snapshot used for conflict checks.

### Managed editor file commands

`useManagedFileCommands` keeps first save in the managed editor. After successful first-save publication, the old path-based tab for the same destination is retired without writing its stale buffer; the current managed editor retains its identity. An explicit mutation/Save As/history/new-window request saves and closes its native writer, opens the authorized real file through the existing file adapter, waits for the active-path update, then executes the command. Pathless documents never take this route. Failure to save retains the managed buffer; failed or changed navigation cannot mutate another file. The active buffer and actual file path are separate command/menu inputs. `DraftEditor` reuses `DocumentEditorMenuBridge` for rich/source state and formatting; hidden file editors do not publish their menu state over the active managed editor. Path-only controllers remain the owners of full file views and mutations.

AI publication still consumes only legacy file tabs and the real active file, not managed draft buffers or suggested folders. MCP path grants and directory indexing are unchanged. A pathless backup continues to display the translated unsaved label; the user guide distinguishes app-data recovery backups from explicit file publication.

Native acceptance for the managed-file transfer must include Save As, rename, delete, move/history and a destination outside the currently selected folder. Headless fixtures validate renderer behavior, not OS dialogs or native permission grants. Pending native cases remain acceptance work even when local renderer tests and scans pass; a foreground-stability request pauses interactive QA without granting implicit approval for those cases.

Application-exit preparation and commit notifications are consumed only by their addressed editor window. Renderers use window-scoped Tauri listeners for those phases and application-wide listeners only for start/cancel broadcasts. Duplicate or delayed start broadcasts cannot clear a window’s completed preparation. This preserves ADR-0217’s ordered acknowledgment contract without relaxing native validation.

Manual draft save settles any backup already in flight, then captures the current source using the last acknowledged native revision. It does not require a fresh automatic-backup generation. The existing native save transaction writes the captured source and destination journal before publishing the file, rechecks ownership/revision/target bytes, and verifies publication before retiring the draft. A failed running backup remains reportable; failed journal, ownership, attachment export or file publication keeps the document unbound and its latest source in memory. This allows manual saving when backup-generation writes fail but the save journal remains writable; an unreadable or wholly unwritable application data store is not bypassed. See [ADR-0216](adr/0216-draft-first-save-capabilities.md).

Manual-save commit requests also carry the original, unrewritten draft content. It is included in the atomic save-target journal before file publication. After native ownership is established, restore prefers that source only for a matching backup revision; it never reads a renderer-chosen recovery path or replaces a newer backup. Old journals without the optional field keep their existing snapshot behavior. See [ADR-0219](adr/0219-recover-manual-save-source-from-journal.md).

Rich-editor content application records the actual applied block snapshot before releasing change suppression. A delayed notification with the same block content cannot serialize or dirty the original Markdown. Real edits still serialize through the existing source-preserving pipeline; no blanket trimming of trailing newlines is used. The snapshot follows the shared editor content-path ownership and is refreshed after a successful local serialization.

The selected-folder removal capability is available even when it is the last recent folder. Command availability follows an actual selected-root handler, not the recent-folder count. Removing the selected folder saves legacy file buffers before clearing selection and closing their tabs; save failure keeps the folder and pending source. Pathless drafts remain owned by their workspace and can save to an explicitly chosen destination without selecting or registering its parent. Removing history does not delete the directory or choose another recent root.

Draft resource rewriting recognizes inline image/link destinations and Markdown reference definitions. Angle-delimited destinations are looked up without their surrounding brackets, and edits replace only the inner URL bytes, retaining brackets, titles, YAML and code examples. Native ownership/export checks remain unchanged; ordinary relative resources without an owned mapping are preserved. PNG/PDF fixture exports have separate independent-reader checks, not a dependency on the Ink preview cache.
