import { syncWindowContent, writeMockContent, handleRenameDocument, handleRenameDocumentFilename, handleMoveDocumentToFolder, handleMoveDocumentToRoot } from './mockFileOperations'
/**
 * Mock command handlers for Tauri invoke calls.
 * Each handler simulates a Tauri backend command.
 */

import type {
  FileEntry,
  ModifiedFile,
  Settings,
  GitProviderProbe,
  GitProviderStatus,
  GitAddRemoteResult,
  GitPullResult,
  GitPushResult,
  GitRemoteStatus,
  LastCommitInfo,
  PulseCommit,
} from '../types'
import { normalizeMockSettings } from './mockSettings'
import { createMockDocumentLocations } from './mockDocumentLocations'
import { MOCK_CONTENT } from './mock-content'
import { MOCK_ENTRIES } from './mock-entries'

function mockFileHistory(path: string) {
  const filename = path.split('/').pop()?.replace('.md', '') ?? 'unknown'
  const ts = Math.floor(Date.now() / 1000)
  return [
    { hash: 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0', shortHash: 'a1b2c3d', message: `Update ${filename} with latest changes`, author: 'Luca Rossi', date: ts - 86400 * 2 },
    { hash: 'e4f5g6h7i8j9k0l1m2n3o4p5q6r7s8t9u0v1w2x3', shortHash: 'e4f5g6h', message: `Add new section to ${filename}`, author: 'Luca Rossi', date: ts - 86400 * 5 },
    { hash: 'i7j8k9l0m1n2o3p4q5r6s7t8u9v0w1x2y3z4a5b6', shortHash: 'i7j8k9l', message: `Fix formatting in ${filename}`, author: 'Luca Rossi', date: ts - 86400 * 12 },
    { hash: 'm0n1o2p3q4r5s6t7u8v9w0x1y2z3a4b5c6d7e8f9', shortHash: 'm0n1o2p', message: `Create ${filename}`, author: 'Luca Rossi', date: ts - 86400 * 30 },
  ]
}

function stripMockFrontmatter(content: string): string {
  const lineEnding = content.startsWith('---\r\n')
    ? '\r\n'
    : content.startsWith('---\n') ? '\n' : null
  if (!lineEnding) return content

  const afterOpen = content.slice(3 + lineEnding.length)
  const closeIndex = afterOpen.indexOf(`${lineEnding}---`)
  if (closeIndex === -1) return content

  return afterOpen.slice(closeIndex + lineEnding.length + 3).trimStart()
}

function mockSearchContent(content: string, excludeFrontmatter?: boolean): string {
  return excludeFrontmatter ? stripMockFrontmatter(content) : content
}

function mockModifiedFiles(): ModifiedFile[] {
  return [
    { path: '/Users/example/Ink/26q1-ink-app.md', relativePath: '26q1-ink-app.md', status: 'modified' },
    { path: '/Users/example/Ink/facebook-ads-strategy.md', relativePath: 'facebook-ads-strategy.md', status: 'modified' },
    { path: '/Users/example/Ink/ai-agents-primer.md', relativePath: 'ai-agents-primer.md', status: 'added' },
    { path: '/Users/example/Ink/old-draft.md', relativePath: 'old-draft.md', status: 'deleted' },
  ]
}

function mockFileDiff(path: string): string {
  const filename = path.split('/').pop() ?? 'unknown'
  if (filename === 'old-draft.md') {
    return `diff --git a/${filename} b/${filename}
deleted file mode 100644
index abc1234..0000000
--- a/${filename}
+++ /dev/null
@@ -1,7 +0,0 @@
----
-title: Old Draft
-type: Note
----
-
-# Old Draft
-
-This note was deleted.`
  }
  return `diff --git a/${filename} b/${filename}
index abc1234..def5678 100644
--- a/${filename}
+++ b/${filename}
@@ -1,8 +1,10 @@
 ---
 title: Example Note
 type: Note
+status: Active
 ---

 # Example Note

-This is the original content.
+This is the updated content.
+
+A new paragraph has been added.`
}

function mockFileDiffAtCommit(path: string, commitHash: string): string {
  const filename = path.split('/').pop() ?? 'unknown'
  const shortHash = commitHash.slice(0, 7)
  return `diff --git a/${filename} b/${filename}
index abc1234..${shortHash} 100644
--- a/${filename}
+++ b/${filename}
@@ -5,3 +5,5 @@
 ---

 # Example Note
-Old paragraph from before ${shortHash}.
+Updated paragraph at commit ${shortHash}.
+
+New content added in this commit.`
}

let mockHasChanges = true
const mockSavedSinceCommit = new Set<string>()

let mockSettings: Settings = {
  auto_pull_interval_minutes: 5,
  git_enabled: null,
  git_path: null,
  git_provider: null,
  git_wsl_distro: null,
  autogit_enabled: false,
  autogit_use_ai_commit_messages: false,
  autogit_idle_threshold_seconds: 90,
  autogit_inactive_threshold_seconds: 30,
  telemetry_consent: false,
  crash_reporting_enabled: null,
  analytics_enabled: null,
  anonymous_id: null,
  release_channel: null,
  automatic_update_checks_enabled: null,
  theme_mode: null,
  ui_language: null,
  date_display_format: null,
  document_width_mode: null,
  ai_features_enabled: null,
  default_ai_target: null,
  ai_model_providers: null,
  ai_workspace_conversations: null,
  hide_gitignored_files: null,
  all_documents_show_pdfs: null,
  all_documents_show_images: null,
  all_documents_show_unsupported: null,
  multi_workspace_enabled: null,
}

const DEFAULT_MOCK_DOCUMENT_ROOT_PATH = '/Users/mock/demo-documents'
const DEFAULT_MOCK_FOLDER = {
  label: 'demo-documents',
  path: DEFAULT_MOCK_DOCUMENT_ROOT_PATH,
}

const mockRemoteStateByRoot = new Map<string, boolean>([[DEFAULT_MOCK_DOCUMENT_ROOT_PATH, true]])

const documentLocations = createMockDocumentLocations({
  recent_folders: [DEFAULT_MOCK_FOLDER],
  selected_root: DEFAULT_MOCK_DOCUMENT_ROOT_PATH,
})

let mockAiGuidanceStatus = {
  agents_state: 'managed',
  claude_state: 'managed',
  gemini_state: 'managed',
  can_restore: false,
} as const

function normalizeMockDocumentRootPath(path: string | null | undefined): string | null {
  const trimmed = path?.trim()
  return trimmed ? trimmed : null
}

function setMockRemoteState(path: string | null | undefined, hasRemote: boolean): void {
  const normalizedPath = normalizeMockDocumentRootPath(path)
  if (!normalizedPath) return
  mockRemoteStateByRoot.set(normalizedPath, hasRemote)
}

function getMockRemoteState(path: string | null | undefined): boolean {
  const normalizedPath = normalizeMockDocumentRootPath(path)
  if (!normalizedPath) return true
  return mockRemoteStateByRoot.get(normalizedPath) ?? true
}

export const mockHandlers = {
  read_document_index_snapshot: () => MOCK_ENTRIES,
  record_startup_milestone: ({ name, detail }: { name: string; detail?: number | null }) => ({
    name,
    detail: detail ?? null,
    elapsed_ms: 0,
  }),
  get_startup_trace: () => [],
  list_document_files: () => MOCK_ENTRIES,
  list_document_folders: () => [],
  list_views: () => [],
  refresh_document_index: () => MOCK_ENTRIES,
  read_file_entry: (args: { path: string }) => MOCK_ENTRIES.find(e => e.path === args.path) ?? { path: args.path, title: 'Unknown', filename: 'unknown.md', aliases: [], belongsTo: [], relatedTo: [], archived: false, snippet: '', wordCount: 0, fileSize: 0, relationships: {}, outgoingLinks: [], properties: {} },
  read_document_source: (args: { path: string }) => MOCK_CONTENT[args.path] ?? '',
  validate_document_source: (args: { path: string; content: string }) => (MOCK_CONTENT[args.path] ?? '') === args.content,
  get_all_content: () => MOCK_CONTENT,
  get_file_history: (args: { filePath: string }) => mockFileHistory(args.filePath),
  get_modified_files: () => {
    const base = mockHasChanges ? mockModifiedFiles() : []
    const basePaths = new Set(base.map(f => f.path))
    const extra: ModifiedFile[] = [...mockSavedSinceCommit]
      .filter(p => !basePaths.has(p))
      .map(p => ({ path: p, relativePath: p.replace(/^.*?\/Ink\//, ''), status: 'modified' as const }))
    return [...base, ...extra]
  },
  get_file_diff: (args: { filePath: string }) => mockFileDiff(args.filePath),
  get_file_diff_at_commit: (args: { filePath: string; commitHash: string }) => mockFileDiffAtCommit(args.filePath, args.commitHash),
  git_discard_file: () => {},
  git_commit: (args: { message: string }) => {
    const count = (mockHasChanges ? mockModifiedFiles().length : 0) + mockSavedSinceCommit.size
    mockHasChanges = false
    mockSavedSinceCommit.clear()
    return `[main abc1234] ${args.message}\n ${count} files changed`
  },
  git_author_identity: () => ({
    name: 'Demo User',
    email: 'demo@example.com',
    source: 'global',
    warning: null,
  }),
  get_build_number: () => 'bDEV',
  should_use_external_media_preview: () => false,
  get_last_commit_info: (): LastCommitInfo => ({ shortHash: 'a1b2c3d', commitUrl: 'https://example.com/ink-documents/commit/a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0' }),
  is_git_repo: () => true,
  get_git_document_context: ({ documentRootPath }: { documentRootPath?: string } = {}) => ({
    documentRootPath: documentRootPath ?? '/mock-documents',
    repositoryRoot: documentRootPath ?? '/mock-documents',
    relativePathspec: '',
    rootRelation: 'same',
    resolutionFailure: null,
  }),
  init_git_repo: () => null,
  git_pull: (): GitPullResult => ({ status: 'up_to_date', message: 'Already up to date', updatedFiles: [], conflictFiles: [] }),
  git_push: (): GitPushResult => ({ status: 'ok', message: 'Pushed to remote' }),
  git_remote_status: (args?: { documentRootPath?: string }): GitRemoteStatus => {
    const documentRootPath = args?.documentRootPath ?? DEFAULT_MOCK_DOCUMENT_ROOT_PATH
    return { branch: 'main', ahead: 0, behind: 0, hasRemote: getMockRemoteState(documentRootPath) }
  },
  git_file_url: (args?: { documentRootPath?: string; filePath?: string }): string | null => {
    const documentRootPath = args?.documentRootPath ?? DEFAULT_MOCK_DOCUMENT_ROOT_PATH
    if (!getMockRemoteState(documentRootPath)) return null
    const filePath = args?.filePath?.replace(/^.*?\/Ink\//, '') ?? 'note.md'
    return `https://example.com/ink-documents/blob/main/${encodeURI(filePath)}`
  },
  git_provider_status: (): GitProviderStatus => ({
    selected_provider: mockSettings.git_provider ?? 'native',
    selected_wsl_distro: mockSettings.git_wsl_distro ?? null,
    native: {
      provider: 'native',
      label: 'Native Git',
      available: true,
      version: 'git version 2.45.0',
      distro: null,
      path: null,
      message: 'Native Git is available: git version 2.45.0',
    },
    wsl_distributions: [{
      provider: 'wsl',
      label: 'WSL2 Git',
      available: true,
      version: 'git version 2.43.0',
      distro: 'Ubuntu',
      path: null,
      message: 'WSL2 Git is available: git version 2.43.0',
    }],
  }),
  test_git_provider: (args?: { provider?: string; distro?: string | null }): GitProviderProbe => {
    const provider = args?.provider === 'wsl' ? 'wsl' : 'native'
    return provider === 'wsl'
      ? {
          provider,
          label: 'WSL2 Git',
          available: true,
          version: 'git version 2.43.0',
          distro: args?.distro ?? 'Ubuntu',
          path: null,
          message: 'WSL2 Git is available: git version 2.43.0',
        }
      : {
          provider,
          label: 'Native Git',
          available: true,
          version: 'git version 2.45.0',
          distro: null,
          path: null,
          message: 'Native Git is available: git version 2.45.0',
        }
  },
  git_add_remote: (args: {
    request: { repositoryPath: string; remoteUrl: string }
  }): GitAddRemoteResult => {
    setMockRemoteState(args.request.repositoryPath, true)
    return {
      status: 'connected',
      message: 'ink:i18n-error:{"key":"git.connect.connectedTracking","values":{"branch":"origin/main"}}',
    }
  },
  get_git_activity: (args: { limit?: number }): PulseCommit[] => {
    const limit = args.limit ?? 30
    const ts = Math.floor(Date.now() / 1000)
    const commits: PulseCommit[] = [
      { hash: 'a1b2c3d4e5f6', shortHash: 'a1b2c3d', message: 'Update project notes and add new experiment', date: ts - 3600, githubUrl: 'https://example.com/ink-documents/commit/a1b2c3d4e5f6', files: [{ path: '26q1-ink-app.md', status: 'modified', title: '26q1 ink app' }, { path: 'ai-search.md', status: 'added', title: 'ai search' }], added: 1, modified: 1, deleted: 0 },
      { hash: 'b2c3d4e5f6g7', shortHash: 'b2c3d4e', message: 'Reorganize people notes', date: ts - 86400, githubUrl: 'https://example.com/ink-documents/commit/b2c3d4e5f6g7', files: [{ path: 'alice-johnson.md', status: 'modified', title: 'alice johnson' }, { path: 'bob-smith.md', status: 'modified', title: 'bob smith' }, { path: 'old-contact.md', status: 'deleted', title: 'old contact' }], added: 0, modified: 2, deleted: 1 },
      { hash: 'c3d4e5f6g7h8', shortHash: 'c3d4e5f', message: 'Add daily journal entry', date: ts - 172800, githubUrl: null, files: [{ path: '2026-03-03.md', status: 'added', title: '2026 03 03' }], added: 1, modified: 0, deleted: 0 },
    ]
    return commits.slice(0, limit)
  },
  get_conflict_files: (): string[] => [],
  get_conflict_mode: () => 'none',
  get_ai_agents_status: () => ({
    claude_code: { installed: false, version: null },
    codex: { installed: false, version: null },
    copilot: { installed: false, version: null },
    opencode: { installed: false, version: null },
    pi: { installed: false, version: null },
    antigravity: { installed: false, version: null },
    kiro: { installed: false, version: null },
    hermes: { installed: false, version: null },
  }),
  get_ai_agent_model_catalog: () => ([
    {
      agent: 'claude_code',
      models: [
        { id: 'sonnet', label: 'Sonnet' },
        { id: 'opus', label: 'Opus' },
        { id: 'haiku', label: 'Haiku' },
      ],
    },
    {
      agent: 'codex',
      models: [
        { id: 'gpt-5.6-sol', label: 'GPT-5.6 Sol' },
        { id: 'gpt-5.6-terra', label: 'GPT-5.6 Terra' },
      ],
    },
  ]),
  get_agent_docs_path: () => '/mock/Ink/resources/agent-docs',
  get_ai_guidance_status: () => ({ ...mockAiGuidanceStatus }),
  restore_ai_guidance: () => {
    mockAiGuidanceStatus = {
      agents_state: 'managed',
      claude_state: 'managed',
      gemini_state: 'managed',
      can_restore: false,
    }
    return { ...mockAiGuidanceStatus }
  },
  stream_ai_agent: () => null,
  abort_ai_agent_stream: () => false,
  save_document_source: (args: { path: string; content: string }) => {
    MOCK_CONTENT[args.path] = args.content
    mockSavedSinceCommit.add(args.path)
    syncWindowContent()
    return null
  },
  save_image: (args: { documentRootPath?: string; filename: string; data: string }) => {
    const documentRootPath = args.documentRootPath ?? '/Users/example/Ink'
    return `${documentRootPath}/attachments/${Date.now()}-${args.filename}`
  },
  copy_image_to_document_root: (args: { documentRootPath?: string; sourcePath: string }) => {
    const documentRootPath = args.documentRootPath ?? '/Users/example/Ink'
    const filename = args.sourcePath.split('/').pop() ?? 'image.png'
    return `${documentRootPath}/attachments/${Date.now()}-${filename}`
  },
  download_remote_image_to_document_root: (args: { documentRootPath?: string; url: string }) => {
    const documentRootPath = args.documentRootPath ?? '/Users/example/Ink'
    const filename = new URL(args.url).pathname.split('/').pop() || 'remote-image.png'
    return `${documentRootPath}/attachments/${Date.now()}-${filename}`
  },
  get_settings: () => ({ ...mockSettings }),
  save_settings: (args: { settings: Settings }) => {
    const s = args.settings
    mockSettings = normalizeMockSettings(s)
    return null
  },
  authorize_document_file: (args: { path: string }) => args.path,
  load_document_locations: documentLocations.load,
  save_document_locations: documentLocations.save,
  rename_document: handleRenameDocument,
  rename_document_filename: handleRenameDocumentFilename,
  move_document_to_folder: handleMoveDocumentToFolder,
  move_document_to_root: handleMoveDocumentToRoot,
  clone_git_repo: (args: { url: string; localPath?: string; local_path?: string }) => {
    const localPath = args.localPath ?? args.local_path ?? ''
    setMockRemoteState(localPath, true)
    return `Cloned to ${localPath}`
  },
  delete_document: (args: { path: string }) => args.path,
  batch_delete_documents: (args: { paths: string[] }) => args.paths,
  search_document_files: (args: { query: string; mode: string; excludeFrontmatter?: boolean }) => {
    const q = (args.query ?? '').toLowerCase()
    if (!q) return { results: [], elapsed_ms: 0, query: q, mode: args.mode }
    const matches = MOCK_ENTRIES
      .filter(e => {
        const content = mockSearchContent(MOCK_CONTENT[e.path] ?? '', args.excludeFrontmatter)
        return e.title.toLowerCase().includes(q) || content.toLowerCase().includes(q)
      })
      .slice(0, 20)
      .map((e, i) => ({
        title: e.title,
        path: e.path,
        snippet: e.snippet || '',
        score: 1.0 - i * 0.05,
        metadata_type: e.isA,
      }))
    return { results: matches, elapsed_ms: 42, query: q, mode: args.mode }
  },
  check_document_root_exists: (args: { path: string }) => {
    // In mock mode, the demo-documents path always "exists"
    return args.path.includes('demo-documents')
  },
  create_document_folder: (args: { targetPath?: string; target_path?: string }) => {
    const targetPath = args.targetPath || args.target_path || '/Users/mock/Documents/My Documents'
    setMockRemoteState(targetPath, false)
    return targetPath
  },
  register_mcp_tools: () => 'registered',
  check_mcp_status: () => 'installed',
  get_mcp_config_snippet: () => JSON.stringify({
    mcpServers: {
      ink: {
        type: 'stdio',
        command: 'node',
        args: ['/mock/Ink/mcp-server/index.js'],
        env: {
          WS_UI_PORT: '9711',
        },
      },
    },
  }, null, 2),
  get_opencode_mcp_config_snippet: () => JSON.stringify({
    $schema: 'https://opencode.ai/config.json',
    mcp: {
      ink: {
        type: 'local',
        command: ['node', '/mock/Ink/mcp-server/index.js'],
        enabled: true,
        environment: {
          WS_UI_PORT: '9711',
        },
      },
    },
  }, null, 2),
  copy_text_to_clipboard: () => null,
  read_text_from_clipboard: () => '',
  sync_document_root_mcp_bridge: (args: { documentRootPath?: string | null }) => args.documentRootPath ? 'started' : 'stopped',
  reinit_telemetry: (): null => null,
} satisfies Record<string, (...args: never[]) => unknown>

export function addMockEntry(_entry: FileEntry, content: string): void {
  writeMockContent({ path: _entry.path, content })
  syncWindowContent()
}

export function updateMockContent(path: string, content: string): void {
  writeMockContent({ path, content })
  syncWindowContent()
}

export function trackMockChange(path: string): void {
  mockSavedSinceCommit.add(path)
}
