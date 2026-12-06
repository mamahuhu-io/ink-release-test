# Ink abstractions

This is a responsibility map for the current source tree. [Architecture](ARCHITECTURE.md) explains the overall system; [terminology](TERMINOLOGY.md) defines names and preserved external formats. Historical slice-by-slice progress is not the current API specification.

## Model ownership

| Model | Source / owner | Boundary |
| --- | --- | --- |
| `FileEntry`, `FolderNode` | `src/types.ts`; native `src-tauri/src/file_index.rs` | Indexed files and directory trees, not editor-buffer authority |
| `RecentFolder` | `src/models/documentRoots.ts` | Navigation history, not a permission grant |
| `DocumentRoot` | `src/models/documentRoots.ts` | Explicitly selected directory and presentation metadata |
| Open document/tab | `useTabManagement` and document hooks | Path, loaded content, active selection and unsaved lifecycle |
| Document session | `useDocumentSession` | Tab paths/active selection; separate from source recovery |
| Recovery journal | `src/utils/documentDrafts.ts` | Pending source, not an index cache |
| Untitled lifecycle foundation | `src/models/openDocument.ts` | Stable ID, draft/file discriminant and revision acknowledgements; no fake file paths |
| Native draft store | `src-tauri/src/document_drafts/` | App-local source generations, commit pointer, ownership and discard; no renderer IPC or user-directory grants |
| Git repository context | Native `git/` and renderer Git hooks | Real Git work tree and scoped operations, not an alias for DocumentRoot |
| Tool scope | `mcp-server/tool-scope.js` | Canonical allowed/writable paths enforced for each operation |

Retained metadata types and `WorkspaceIdentity` helpers do not establish a mounted knowledge graph. Do not interpret their names as enabled product features.

## Application composition

`App.tsx` selects the lightweight AI route or composes a main/document window. `useDocumentNavigation` gathers navigation/root/index/settings dependencies. `DocumentApplicationSurface` composes sidebar, editor, history, status and overlays. Git, file actions, commands and external changes use the corresponding `src/app/useDocument*.ts` controllers.

Keep controllers responsible for lifecycle and ordering; keep presentation helpers free of new filesystem authority. Private helper extraction does not require a new product abstraction. Existing props must carry the same document scope through every producer and consumer.

`app_icon.rs` owns platform-specific runtime icon selection, theme selection and accent recoloring. Tauri platform configs own static bundle icons; neither path substitutes for the other. macOS uses dedicated padded artwork for both paths, Windows uses its own ICO/PNG artwork, and Linux uses its own PNG family. Mobile icon masking belongs to the native asset catalog/launcher resources rather than the desktop runtime update command.

## Folder selection and index

- `useFolderRegistry`: recent-directory state and explicit selection.
- `useDocumentRoots`: selected-directory projection; no legacy mount/default inference.
- `useDocumentRootScope`: selected visible/indexed root and main-window bridge synchronization.
- `useFileIndex`: facade for state, initial loading, reloads, Git loaders and entry mutation.
- `fileIndexStartup`, `fileIndexReloads`, `fileIndexState`, `fileIndexWorkspaceSync`: delegated index responsibilities.
- `useUnavailableDocumentRootState`: unavailable-root feedback/reconciliation.

An explicitly selected directory can be absent from history. Empty scope cannot authorize arbitrary paths. Root changes invalidate obsolete asynchronous work. Dirty editor source cannot be overwritten by refreshing an index. An external document can have exact-file access without indexing its parent directory.

## Creation, save and rename

`useDocumentActions` composes `useDocumentCreation`, `useDocumentRename`, frontmatter operations and wikilink navigation. Creation plans resolve explicit destination roots before persistence. Plain Markdown remains plain Markdown; knowledge-type creation and automatic template/default inheritance are retired.

`useEditorSave` holds pending content and uses the persistence helpers; its current automatic-save debounce is 1,500 ms. `useAppSave` coordinates flushes, pending writes and rename races. `useSaveDocument` performs the save boundary. Manual save, document switching and mutations must flush the correct path, preserving errors and pending content.

Native `document_source` and `filesystem` own source I/O and transactional path changes. Rename recovery treats journals as untrusted paths. Source bytes, collision behavior, linked-path updates and save/rename ordering need behavioral regression coverage when changed.

Changing frontmatter presentation or terminology must not rewrite unknown YAML fields, user titles or note content. `FileEntry.documentWidth` still maps to the serialized `_width` field; source format and internal property names have different stability requirements.

## Session, external changes and windows

The ADR-0215 draft controller coexists with path-based file tab/session controllers. `useDraftWorkspace` serializes creation requests, owns draft buffers and serializers, and prevents delayed creation/restoration from overriding newer selection intent. `DraftBuffer` separates local edit revisions from native backing revisions and retains pending edits after write failure. `DraftEditor` preserves original Markdown until an editor change and maintains independent source/rich state. `useDraftDocumentActions` provides stable adapters that flush drafts before real-file selection. Draft-model backup acknowledgements cannot clear newer revisions; binding to a file preserves the ID and any edits made while that snapshot was saved. Native draft writes use an expected-revision check under the existing cross-process transaction lock. Immutable Markdown/metadata generations are selected by an atomically replaced state record; interrupted unpublished generations are not recovered as current. Corruption, future formats and symlinked paths fail visibly. `draft_commands` resolves the native application directory and verifies window/process liveness, treating uncertainty as live; `DraftSessions` retains leases natively. Renderer IPC accepts IDs, expected revisions and source only. Discard currently persists a tombstone; old published generations can be pruned under the current lease, retaining the previous revision; explicit discard collection and conservative saved-asset retention are implemented by the close/recovery boundary. This store neither migrates nor clears the existing localStorage recovery journal.

`useDocumentSession` stores scope-specific tab paths and active selection. Successful file renames and moves update matching references in inactive folder sessions too, preserving tab order and selection; returning to another scope must not restore the old filename. Session metadata changes grant no filesystem access. `documentDrafts` separately retains unsaved source. Restore the active document first, then other tabs; an unloaded placeholder is never a saveable empty buffer.

`useDocumentChangeBridge`, `useIndividualDocumentUpdates` and document-window refresh helpers coordinate external change notifications with current root/window ownership. Preserve clean-buffer refresh and dirty-buffer protection.

`windowMode.ts`, `openDocumentWindow.ts` and `useDocumentWindowLifecycle` share file/root/title context. Current document routing uses `window=document` and `ink:document-window:`. AI workspace routing is separate. `useDocumentExit` and `src-tauri/src/document_exit.rs` enforce save-before-close/quit, request identity and cancellation on failure.

## Git operations

`useDocumentGitWorkflows` composes commit, sync and conflict surfaces. Native `src-tauri/src/git/` owns repository discovery and Git processes. Document paths and repository roots are distinct inputs; retain scoped pathspec behavior for nested directories.

Generated commit drafts and deterministic fallbacks use file terminology. Preserve explicit user messages and Git history. Commit dialog opening, AI suggestion, local commit and remote push are separate steps. A remote connection result must be localized by its current consumer rather than displayed as raw internal status.

## AI and MCP permissions

Agent process execution, API/local conversation models, session context and filesystem tools are separate boundaries. Context is not a write grant. `mcp-server/documents.js` delegates document operations through `tool-scope.js`; relative paths must resolve unambiguously and writable targets must satisfy explicit write scope.

`mcp-server/app-config-policy.json` is shared with native configuration readers. Namespace and file-key changes must update Rust/Node consumers atomically. Folder registration is navigation state and must not restore retired mount or implicit-write behavior. AI guidance files are installed only through the explicit guidance action.

## Editor and rendering contracts

BlockNote owns rich editing; CodeMirror owns source editing. Their representations meet at the Markdown parse/serialize and save boundaries. Keep pending raw source, rich content replacement, undo history and checklist identity coherent.

Diagram source is fenced Markdown. `src/components/diagrams/renderDiagram.ts` is the sole renderer adapter; it owns Pele invocation, source normalization and render limits, while `MermaidDiagram` owns visibility, width measurement, the render queue and fallback UI. Theme colors cross that boundary as `--pele-*` CSS variables, not renderer options. The same palette is applied to portaled lightboxes. Timeline normalization preserves YAML preambles; SVG insertion rejects HTML, foreignObject and style elements while preserving safe inline style attributes.

Retained YAML, expressions, wikilinks, sheets, diagrams and other format renderers are current file-format capabilities. They do not enable old Inbox, type creation, relationship-editing or knowledge-template controls. Command availability is determined by `appCommandManifest.json`, `documentCommandPolicy.ts`, `documentExcludedCommands.json` and actual UI/native registration together.

`deepLinks.ts` resolves document navigation. A deep link does not create a missing file or grant access. Theme adapters translate approved public presentation selectors; untrusted theme CSS cannot target arbitrary application controls.

## Themes, localization and telemetry

Theme contracts and tokens live under `src/lib/themes/`, with native validation under `src-tauri/src/themes/`. [Custom themes](CUSTOM-THEMES.md) describes version 1; [theme packages](THEME-PACKAGES.md) describes version 2. Keep `docs/themes/` examples and bundled font licenses with their test consumers.

UI copy lives in `src/lib/locales/en.json` and target catalogues. A key rename must preserve translations, placeholders and lock identity. Existing stable analytics names are not free-form prose to rename. New events use safe metadata without paths, source text or other PII.

## Development adapters and documentation

`src/mock-tauri/` and `scripts/dev/` provide browser fixtures and document HTTP routes under `/api/documents`. They are development/test infrastructure, not a native authorization substitute. `tests/fixtures/document-folder/` is copied for isolated tests; `demo-documents/` is the manual QA fixture and must remain clean.

`scripts/build-agent-docs.mjs` reads `site/` and generates `src-tauri/resources/agent-docs/`. `website/` has its own content and build configuration. Keep formal documentation independent of private task reports. See [Getting Started](GETTING-STARTED.md) and [documentation maintenance](README.md).

### Retired organization defaults and AI context

The unused explicit-organization default-selection helper is removed; document-mode navigation continues to own its existing selection policy. `useAiWorkspacePublishedContext` returns `documentList` and `documentListFilter`, without a separate unused Inbox counter. The current application no longer carries an Inbox period or writes Inbox column preferences. AI context uses the ordinary selected-document list; AI-disabled state publishes no document data. Low-level metadata/filter readers remain independent of the retired workflow and do not grant broader roots.


## Retired knowledge operations

The document application no longer constructs knowledge-type creation/customization or archive/favorite/organization action controllers. `DocumentSidebarProps` is owned by the document tree and uses `onCreateDocument`; it does not inherit the retired knowledge Sidebar API. Ordinary buttons, commands and wikilinks create documents without type templates or inherited type-default properties. Metadata already present in user files remains readable and is not removed.

The old knowledge Sidebar, its dedicated FolderTree/section helpers, saved-view editing/filter dialogs and their dialog state are retired. Shared folder rename/menu controls and layout constants live in `components/document-tree/`; the table of contents reuses the same layout contract. The inspector receives history/navigation context instead of unused relationship/property-edit callbacks. AI file opening and refresh remain; its former knowledge-type filter callback is no longer wired by the document application.

Collection/metadata parsing, displayed property chips and ordinary list-column preferences remain shared file capabilities. List sorting reads existing metadata without migrating local preferences into documents or saving changes to type/view definitions. User changes remain in the existing local sort-preferences store, with a distinct key for an explicit type/view selection so sorting one does not override another. This is a local preference, not a document schema migration.

Old command exclusions and negative-protocol tests remain protections against reintroducing retired actions. Their identifier strings are not compatibility aliases or enabled product capabilities. Plain folder initialization, Markdown/YAML source editing, unknown-field preservation, Git/history/recovery, links and extended renderers remain supported by the existing contracts.

Current editor/list props and menus no longer offer document favorite/organization/archive or relationship-view callbacks. The bulk bar offers deletion and clear selection; modifier opening retains ordinary document/deleted-preview behavior. Navigation does not construct Inbox/archive destinations, and the unused type-command generator and callback chain are removed. The corresponding hidden sidebar-pluralization and H1-autorename settings are neither drafted nor saved; manual filename rename and source recovery remain unchanged. AI conversation archiving is independent and retained.

The document retargeting controller and dialog accept folder destinations only. Retired type-reassignment callbacks, dormant H1/icon command builders and Neighborhood selection/history helpers are removed; file previews use the shared `documentListFocus` helper for Escape focus restoration. Existing `_width` metadata is read, while per-document width changes remain local preferences and do not rewrite source. The path registry retains manual-rename redirection without H1 timers or native auto-rename calls.

The list-column picker opens through its current button and keyboard interaction; its unused programmatic window-event channel is removed. Current list-column preferences and source metadata readers remain. The orphan metadata-type command discovery/Journal-filter helpers and Inbox count/column-eligibility helpers are retired without narrowing the retained collection selection model.

## Navigation and retained queries

`DocumentNavigationSelection` represents current folder navigation and the All/Changes/History routes. `MetadataQuerySelection` belongs to retained metadata/query readers, including shared list fixtures; it cannot add a sidebar destination. Inbox preferences and dedicated batch-archive writers are retired. Current `allNotes` column settings and generic source/frontmatter operations remain supported. See [ADR-0211](adr/0211-navigation-and-metadata-query-boundaries.md).

The default AI selection has one persisted authority, `Settings.default_ai_target`. Agent readiness and labels are derived, and an agent field cannot override an explicit target. MCP registration/removal owns only supported client entries, never another client's settings as a compatibility cleanup. See [ADR-0210](adr/0210-canonical-ai-target-settings.md).

The document-history menu contract is `viewToggleDocumentHistory` / `view-toggle-document-history`, including native menu state and renderer shortcuts. The retired Properties identifier is rejected. Command producers omit the excluded sheet-creation and palette deep-link actions; existing sheet rendering, deep-link navigation and preview copying remain separate capabilities.

Rich-editor suggestion setup computes only the mounted slash and emoji menus. It does not build the retired `[[`/`@` suggestion providers or their metadata maps. Source-editor and spreadsheet autocomplete, existing wikilink rendering/activation and metadata readers remain intact. Unused legacy autocomplete and view creation/reordering utilities are removed.

The document shell does not construct Starter repository downloads, the old typed-creation dialog or icon-property editing events. `EmptyMessage` is the shared list empty-state renderer; the unused deleted-documents banner is retired. Current AI onboarding, document-session recovery, property/icon display and structured AI context retain their existing owners.

Current list hooks, Git workflows and AI publication use DocumentNavigationSelection; MetadataQuerySelection stays in independent format/query readers and their tests. List presentation has no Inbox period, entity/group selection, type/view column editor or archive pills. Local __list__ sorting, ordinary All Documents column preferences, property chips and current keyboard/Changes behavior remain supported. WorkspaceIdentity no longer emits/normalizes mounted or defaultForNewNotes; the removed creationRootPath index parameter never selected an actual write root. Actual preferredCreationRootPath behavior and explicit grants remain intact. See [ADR-0213](adr/0213-document-list-presentation-and-provenance.md).

`useDocumentListModel` composes current content, interaction and layout state. Search/keyboard bindings, menu state, rendering and presentation/Git defaults have separate small helpers. Deleted previews share ordinary row rendering while suppressing prefetch; Git diff hunk collection remains separate from source reconstruction.

## Auxiliary retirement closeout

The retained query/filter and current sorting/preferences readers are independent of the retired Inbox period and archive counters. Their unused standalone counters and frontmatter sort-string converters are removed; current __list__ and per-selection local preferences keep their existing identities and behavior.

Editor content derivation exposes only rendered visibility/path/word-count state. It keeps its fresh indexed entry internally for preview and format resolution, without exporting unused archive/H1/provenance state or depending on document save status. FileEntry metadata and source/title readers remain unchanged.

The contribution dialog supports configured Ink feedback/discussion/contribution links and local sanitized diagnostics. The permanently unconfigured upstream newsletter, sponsor-logo cards and development-article branches are retired. Current contribution_action_clicked event/surface/action identifiers remain stable. Copyright, asset provenance, optional CodeScene feedback and mandatory local Codacy checks remain independent of this product UI cleanup.

## Retired generic controls and engineering scope

The unused AccentColorPicker, EmojiPicker and BreadcrumbOverflowMenuTrigger are removed. The current editor still consumes searchEmojis/ALL_EMOJIS/EmojiEntry, and documentIcon still consumes isEmoji; unicode-emoji-json remains a live dependency. Only picker category UI constants/grouping are retired. Workspace colors import their canonical workspaceColors contract directly, while metadata color readers remain.

The example_flag hook and its exclusive telemetry flag/default/channel mirror are removed. useTelemetry continues to own consent, normalized release-channel analytics identity, Sentry/PostHog setup and teardown; event identities and privacy scrubbing remain unchanged.

The hook classifier is a pure path policy with a small stdin CLI. It parses Git NUL output, rejects malformed framing, and emits validated boolean scope fields without shell evaluation. Review data does not bypass Codacy; executable/validation/unknown inputs stay in application checks. The pre-push receive-side base is verified before classification, with no fallback to the last local commit. Trivy partial/error log validation applies to both baseline and current scans. See ADR-0214.

## Shared conversation utilities and reference suggestions

The conversation utility module owns token estimation, message IDs, bounded history and history formatting. It no longer exposes a standalone Claude transport, installation probe or unused selected-metadata prompt builder. Current providers use the unified agent/model streams and retain their existing safe metadata and telemetry identities.

Inline reference suggestions render only when matching entries exist. Palette empty-state content belongs to the palette caller; the unused lower-level empty-label default/prop chain is removed, with no replacement user copy. DOM event adapters derive their argument types from the existing handler signatures; they do not pass HTML strings.

Only the unused collections wrapper is retired; document selection, metadata query evaluation, sorting, view/relationship parsing and user Markdown/YAML remain separate retained contracts under ADR-0211/0213. Historical ADRs and persisted source formats are not rewritten.

Command builders omit the retired Backlinks action directly; the command policy still rejects its old identifiers. History keeps its current action and callback. Relationship-group search adapters and unconsumed view identity/selection/root helpers are removed, while ordinary document-list search, `viewMatchesSelection` and independent relationship/view query readers retain their responsibilities.

Product analytics no longer exports the uncalled type-sidebar pluralization and Properties date-entry events. Document retargeting accepts folder destinations only. Existing event identifiers, payload values and privacy boundaries for current actions remain unchanged.

Document creation accepts destination/root and creation-source options, without a knowledge-type argument. It generates the final ordinary Markdown source directly: empty for immediate creation and a heading for named/wikilink creation. The unused type-specific YAML/scaffolding path and title/entry-match wrappers are removed. Existing file metadata and sheet readers remain separate. Application tab retention uses explicit `retainOpenTabs`, independent of source generation.

The existing `note_created` event reports `has_type: 0` for ordinary documents. Known Sidebar, tab-bar and document-list actions identify their actual creation source; command, folder and named/wikilink origins retain their current event contract. No title, source text or path is added to telemetry.

Compiled package theme selectors use stable editor structure with their existing specificity, without a retired PDF body-state class. The compiler retains its `@media screen` boundary and theme/content scoping; print isolation continues to use actual print media and the document export root.

Empty-block placeholder text comes from Ink’s UI locale and belongs to editor presentation, not Markdown source. The shared rich editor applies the copy to BlockNote’s empty-block markers without recreating the editor when the language changes. Print CSS suppresses that inline pseudo-element only inside the document export root; it does not remove empty source blocks, actual text or list-marker pseudo-elements, and screen styling resumes without content mutation after printing.

Print-only list marker styling belongs to the document presentation boundary. App footer exclusion targets the application shell, without removing document blocks or generic HTML footers. Pagination follows document content and authored print breaks; no source trimming or page deletion is performed.

### Managed first-save boundary

- `DraftBuffer`: stable document ID, independent local/native revisions, link aliases and acknowledgment of only the captured edit revision. Binding does not remount the editor.
- `draftFirstSave`: captures current source, obtains destination/replace decisions and coordinates settlement of an existing backup → owned assets → journaled publish → finish → bind. Manual save does not require creating a new backup generation; a failed in-flight backup is reported, while native publication still requires a readable owned snapshot, matching revision and durable save journal. Cancellation leaves the draft intact; failure leaves recoverable data.
- `DraftFiles`: native `(window, document ID)` capability and save-token registry. `prepare` snapshots an authorized target; `commit` checks lease/revision/expected target bytes; `finish` verifies publication before retiring the draft. Bound writes check revision and expected file bytes.
- `draft_attachments`: UUID-named private uploads and registered preview aliases; exports only owned resources, journals destinations before copying and preserves conflicting files.
- `draft_file_io`: full-byte staging and exclusive publication. Replacement retains original bytes and refuses a changed target; failed rollback retains an explicit recovery location. It does not promise a cross-file atomic transaction.
- `draftAssetLinks`: Markdown AST destination edits, preserving YAML, inline/fenced code and unrelated source bytes. No source parse/serialize round trip.

### Draft recovery session

`useDraftWorkspace` keeps an optional ordered ID list alongside the active draft in `ink:draft-session:v1`. Native snapshots remain the source authority. Recovery uses only IDs present in returned snapshots, deduplicates remembered IDs and appends unlisted recovered drafts; old active-only or damaged metadata never deletes source. Auxiliary workspaces with `restoreDrafts: false` do not replace the main recovery metadata. An explicit selection made during asynchronous restoration wins over startup activation.

A backup batch attempts each eligible buffer independently. A failed write retains its source and native expected revision, rejects the batch and reports failures, while other buffers can commit. Successful progress updates the rendered backup state; a batch with only failures does not republish and continuously rearm the debounce timer. A subsequent edit or explicit flush can retry. Recovery after abrupt termination guarantees committed generations, not edits still inside the debounce window or a failed write.

### Prepared close decisions

- `draftClosePlan`: prepare immutable content/revision decisions without discard; commit rechecks every participant before irreversible operations. A canceled picker never becomes a successful close.
- `useDraftCloseLifecycle`: one local decision queue, per-document close deduplication, pending upload/write settlement and a deferred global exit plan.
- `useDocumentExit` / `documentExitGuard`: native request identity, idempotent phase handling, input/menu blocking and cancellation cleanup. UI entry points share the workspace planner.
- `document_exit_sequence`: native ordered participants and phase validation; no stale, duplicate or foreign acknowledgment can approve another editor.
- Native draft collection: write discard marker first; collect private regular files/directories without following symlinks; retain the marker and retain bytes on uncertain saved-file/asset verification.
- `legacyDraftResourceLinks`: bounded compatibility for old raw private attachment destinations, excluding YAML and code examples; ownership remains native.
- `draftRecoveredAssets`: export only staged resources whose native save journal matches the authorized original. Recovery copy content becomes portable before journal acknowledgment; existing snapshot comparisons remain against the unmodified original recovery record.

### Active buffer and explicit file commands

- `DocumentMenuContext.hasBuffer` / command `hasActiveBuffer`: enables Save, Close and rich/source actions without inventing a file path; file delete/reveal/history remain path-gated.
- `useManagedFileCommands`: serializes a requested saved-file transfer, saves/releases the existing managed writer, opens the real file, verifies actual navigation, then runs the file-owned action. It never authorizes a suggested folder.
- `DocumentEditorMenuBridge`: reused by the active managed editor for formatting and source state. Background legacy editors cannot override active menu state.
- `document_draft_file_actions_opened`: reports the safe action category after verified transfer; file mutations retain their existing instrumentation. First save alone does not transfer or emit this event.

Managed document wikilink activation supplies the actual file entry, or an explicit null source for a pathless draft, to `useDocumentActions`. Null prevents an inactive legacy file from determining the target folder. Existing indexed targets use managed document selection; when a managed draft links to a target outside the index, the adapter also checks already open file tabs and managed file writers before considering creation. It reuses the existing writer without indexing its parent. Missing targets retain the explicit creation-root resolver. Without a resolved root, an unqualified target uses the folder picker, while a qualified target uses the existing Save As panel with the requested relative path as context. The user explicitly selects the final file and can create its parent in that panel; Ink does not create or grant a directory on their behalf. Cancellation writes nothing. Qualified creation uses the canonical path returned by the exact-file native grant; the chosen parent is not registered, selected or indexed. A missing parent or changed symlink still fails the native grant boundary; a save panel confirmation does not bypass exclusive creation or overwrite an existing file. `useDraftDocumentActions` flushes the source before navigation, and only successful file creation transfers selection and dismisses the welcome state; the source draft remains recoverable.

Successful draft publication also dismisses the welcome state, including when no folder is selected. This keeps the saved editor and subsequent file-command dialogs visible after writer transfer; it does not register or select a directory.

After releasing a managed file writer, file commands open the saved file through the underlying file actions directly. They do not re-enter the draft-selection adapter, whose last rendered document list can still contain the retired writer. The active-path check remains mandatory before running a mutation.

Exit start/cancel notifications use application-wide listeners. Prepare/commit requests use the current Tauri window’s scoped listener: a global Any-target listener can also receive requests directed at another editor, and must not prepare or commit for it. Starting an already active request is idempotent and preserves its prepared state, including when the start notification arrives after preparation. Native request/window/phase validation remains unchanged.

The save-target journal optionally retains the original captured draft source as well as the portable published Markdown. Native restore reads it only under the owning lease and at the same native revision; a newer backup supersedes it. This prevents an interrupted unbacked manual save from restoring older text or losing private attachment aliases. See [ADR-0219](adr/0219-recover-manual-save-source-from-journal.md).

`EditorContentPathRef` also holds a mutable snapshot of applied/serialized blocks. `editorContentSwapApply` captures actual editor blocks at commit; `useEditorChangeHandler` ignores identical later notifications and updates the snapshot after serializing real changes. Equality uses block content rather than array identity, so cloned blocks are ignored while in-place edits are detected. Failed snapshot capture falls back to the existing guarded serializer; it never blocks completing a content swap.

Folder-removal commands receive a handler only while a document root is explicitly selected. Settings-command enablement uses that capability instead of a two-folder history threshold. The existing folder save boundary and registry continue to own save-before-navigation, failed-save retention and selected-root clearing; recent history alone cannot enable removal or select the next directory.

`draftAssetLinks` includes reference-definition URL nodes and treats angle brackets as Markdown syntax around the destination. URL discovery supplies the unwrapped address to staging/export, while replacement preserves the original outer syntax and unrelated source bytes. It does not parse or rewrite raw HTML resource attributes; native export remains limited to registered owned assets.

Tab reading positions use the actual `.editor-scroll-area` scroll host rather than the inner BlockNote container. A window-local per-path reading-position map survives the lazy editor loading fallback; rich document swaps consult it before the parsed-content cache so a late content swap cannot reset a restored viewport. Source tabs retain CodeMirror scroll snapshots in the mounted editor surface and supply them when recreating a view. Retained managed editors preserve their scroll offset around activation focus; this is window-local view state and never changes document Markdown.
