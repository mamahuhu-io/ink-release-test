import type { FolderNode, ModifiedFile } from '../../src/types'
import type { DocumentLocations } from '../../src/utils/documentLocationsStore'

type FixtureCommandArgs = Record<string, unknown> | undefined
type FrontmatterEntry = { key: string; lines: string[] }

export function initializeFixtureDocuments({ dismissedKey, fixtureFolders, fixtureInstalledAiAgents, initialIsGitRepo, resolvedDocumentRootPath, fixtureModifiedFiles = [] }: { dismissedKey: string; fixtureFolders: FolderNode[]; fixtureInstalledAiAgents: string[]; initialIsGitRepo: boolean; resolvedDocumentRootPath: string; fixtureModifiedFiles?: ModifiedFile[] }) {
  const draftState = localStorage.getItem('ink:browser-drafts:v1')
  const draftSession = localStorage.getItem('ink:draft-session:v1')
  localStorage.clear()
  if (draftState) localStorage.setItem('ink:browser-drafts:v1', draftState)
  if (draftSession) localStorage.setItem('ink:draft-session:v1', draftSession)
  localStorage.setItem(dismissedKey, '1')
  let gitRepoReady = initialIsGitRepo
  const installedAiAgentSet = new Set(fixtureInstalledAiAgents)

  const jsonHeaders = { 'Content-Type': 'application/json' }
  const FRONTMATTER_DELIMITER = '---'
  const DEFAULT_FRONTMATTER_LINE_ENDING = '\n'
  const nativeFetch = window.fetch.bind(window)

  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const requestUrl = typeof input === 'string'
      ? input
      : input instanceof Request
        ? input.url
        : input.toString()

    if (requestUrl.endsWith('/api/documents/ping') || requestUrl.includes('/api/documents/ping?')) {
      return Promise.resolve(new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }))
    }

    return nativeFetch(input, init)
  }

  const readJson = async (url: string, init?: RequestInit) => {
    const response = await nativeFetch(url, init)
    if (!response.ok) {
      let message = `HTTP ${response.status}`
      try {
        const body = await response.json() as { error?: string }
        message = body.error ?? message
      } catch {
        // Preserve the HTTP status fallback when the body is not JSON.
      }
      throw new Error(message)
    }
    return response.json()
  }

  const splitFrontmatter = (content: string) => {
    const lineEnding = content.startsWith(`${FRONTMATTER_DELIMITER}\r\n`)
      ? '\r\n'
      : content.startsWith(`${FRONTMATTER_DELIMITER}\n`)
        ? '\n'
        : null
    if (!lineEnding) {
      return { frontmatter: null as string | null, body: content, lineEnding: DEFAULT_FRONTMATTER_LINE_ENDING }
    }

    const afterOpen = content.slice(FRONTMATTER_DELIMITER.length + lineEnding.length)
    if (afterOpen.startsWith(FRONTMATTER_DELIMITER)) {
      return { frontmatter: '', body: afterOpen.slice(FRONTMATTER_DELIMITER.length), lineEnding }
    }

    const closeMarker = `${lineEnding}${FRONTMATTER_DELIMITER}`
    const closeIndex = afterOpen.indexOf(closeMarker)
    if (closeIndex === -1) {
      return { frontmatter: null as string | null, body: content, lineEnding: DEFAULT_FRONTMATTER_LINE_ENDING }
    }

    return {
      frontmatter: afterOpen.slice(0, closeIndex),
      body: afterOpen.slice(closeIndex + closeMarker.length),
      lineEnding,
    }
  }

  function splitFrontmatterEntries(frontmatter: string) {
    const lines = frontmatter.replaceAll('\r\n', '\n').split('\n')
    const entries: FrontmatterEntry[] = []
    let current: FrontmatterEntry | null = null

    for (const line of lines) {
      const separator = line.indexOf(':')
      if (separator > 0 && !line.startsWith(' ')) {
        if (current) entries.push(current)
        current = { key: line.slice(0, separator).trim(), lines: [line] }
        continue
      }

      if (current) {
        current.lines.push(line)
      } else if (line.trim() !== '') {
        current = { key: '', lines: [line] }
      }
    }

    if (current) entries.push(current)
    return entries
  }

  function buildFrontmatterKeys() {
    const FRONTMATTER_ALIAS_GROUPS = {
      aliases: ['aliases'],
      color: ['color'],
      status: ['status'],
      template: ['template'],
      title: ['title'],
      type: ['type', 'is_a', 'is a'],
      view: ['view'],
      visible: ['visible'],
      _archived: ['_archived', 'archived'],
      _favorite: ['_favorite'],
      _favorite_index: ['_favorite_index'],
      _icon: ['_icon', 'icon'],
      _list_properties_display: ['_list_properties_display'],
      _organized: ['_organized'],
      _order: ['_order', 'order'],
      _sidebar_label: ['_sidebar_label', 'sidebar_label', 'sidebar label'],
      _sort: ['_sort', 'sort'],
      _width: ['_width', 'width'],
      belongs_to: ['belongs_to', 'belongs to'],
      related_to: ['related_to', 'related to'],
    } as const
    const canonicalFrontmatterAliases = new Map<string, string>()
    const canonicalWriteKeys = new Set([
      'type',
      '_archived',
      '_favorite',
      '_favorite_index',
      '_icon',
      '_list_properties_display',
      '_organized',
      '_order',
      '_sidebar_label',
      '_sort',
      '_width',
    ])

    for (const [canonicalKey, aliases] of Object.entries(FRONTMATTER_ALIAS_GROUPS)) {
      for (const alias of aliases) {
        canonicalFrontmatterAliases.set(alias, canonicalKey)
      }
    }
    return { canonicalFrontmatterAliases, canonicalWriteKeys }
  }
  const { canonicalFrontmatterAliases, canonicalWriteKeys } = buildFrontmatterKeys()

  const normalizeFrontmatterKey = (key: string) => key
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .replace(/\s+/g, '_')

  const canonicalFrontmatterKey = (key: string) =>
    canonicalFrontmatterAliases.get(normalizeFrontmatterKey(key)) ?? normalizeFrontmatterKey(key)

  const canonicalFrontmatterWriteKey = (key: string) => {
    const canonicalKey = canonicalFrontmatterKey(key)
    return canonicalWriteKeys.has(canonicalKey) ? canonicalKey : key
  }

  const frontmatterKeysMatch = (left: string, right: string) =>
    canonicalFrontmatterKey(left) === canonicalFrontmatterKey(right)

  const serializeFrontmatterValue = (value: unknown): string[] => {
    if (Array.isArray(value)) {
      if (value.length === 0) return ['[]']
      return [''].concat(value.map((item) => `  - ${JSON.stringify(String(item))}`))
    }
    if (typeof value === 'boolean' || typeof value === 'number') {
      return [String(value)]
    }
    return [JSON.stringify(String(value ?? ''))]
  }

  const replaceFrontmatterEntry = (content: string, key: string, value: unknown) => {
    const { frontmatter, body, lineEnding } = splitFrontmatter(content)
    const writeKey = canonicalFrontmatterWriteKey(key)
    const entryLines = serializeFrontmatterValue(value)
    const nextEntryLines =
      entryLines[0] === ''
        ? [`${writeKey}:`, ...entryLines.slice(1)]
        : [`${writeKey}: ${entryLines[0]}`]

    if (frontmatter === null) {
      return `${FRONTMATTER_DELIMITER}\n${nextEntryLines.join('\n')}\n${FRONTMATTER_DELIMITER}\n${body}`
    }

    const nextEntries = splitFrontmatterEntries(frontmatter)
      .filter((entry) => entry.key !== '')
      .map((entry) => (frontmatterKeysMatch(entry.key, key) ? { key: writeKey, lines: nextEntryLines } : entry))

    const hasEntry = nextEntries.some((entry) => frontmatterKeysMatch(entry.key, key))
    if (!hasEntry) {
      nextEntries.push({ key: writeKey, lines: nextEntryLines })
    }

    return `${FRONTMATTER_DELIMITER}${lineEnding}${nextEntries.flatMap((entry) => entry.lines).join(lineEnding)}${lineEnding}${FRONTMATTER_DELIMITER}${body}`
  }

  const removeFrontmatterEntry = (content: string, key: string) => {
    const { frontmatter, body, lineEnding } = splitFrontmatter(content)
    if (frontmatter === null) return content

    const nextEntries = splitFrontmatterEntries(frontmatter)
      .filter((entry) => entry.key !== '' && !frontmatterKeysMatch(entry.key, key))

    if (nextEntries.length === 0) {
      return body
    }

    return `${FRONTMATTER_DELIMITER}${lineEnding}${nextEntries.flatMap((entry) => entry.lines).join(lineEnding)}${lineEnding}${FRONTMATTER_DELIMITER}${body}`
  }

  const persistFrontmatterChange = async (filePath: string, transform: (content: string) => string) => {
    const current = await readJson(
      `/api/documents/content?path=${encodeURIComponent(filePath)}`,
    ) as { content: string }
    const updatedContent = transform(current.content)
    await readJson('/api/documents/save', {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({ path: filePath, content: updatedContent }),
    })
    return updatedContent
  }

  let activeDocumentLocations: DocumentLocations = {
    recent_folders: resolvedDocumentRootPath ? [{ label: 'Test Documents', path: resolvedDocumentRootPath }] : [],
    selected_root: resolvedDocumentRootPath || null,
  }

  const readDocumentEntries = (commandArgs?: Record<string, unknown>, reload = false) => {
    const resolvedPath = String(commandArgs?.path ?? resolvedDocumentRootPath)
    return readJson(
      `/api/documents/list?path=${encodeURIComponent(resolvedPath)}&reload=${reload ? '1' : '0'}`,
    )
  }

  const renameDocumentRequest = (payload: Record<string, unknown>) =>
    readJson('/api/documents/rename', {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify(payload),
    })

  const readNestedCommandArgs = (commandArgs: FixtureCommandArgs) => {
    const nestedArgs = commandArgs?.args
    return nestedArgs && typeof nestedArgs === 'object'
      ? nestedArgs as Record<string, unknown>
      : null
  }

  const readCommandValue = (commandArgs: FixtureCommandArgs, key: string, fallback?: unknown) => {
    const directValue = commandArgs?.[key]
    if (directValue !== undefined) return directValue
    const nestedValue = readNestedCommandArgs(commandArgs)?.[key]
    return nestedValue ?? fallback
  }

  const readCommandString = (commandArgs: FixtureCommandArgs, key: string, fallback = '') =>
    String(readCommandValue(commandArgs, key, fallback))

  const buildFixtureStateHandlers = () => ({
    sync_document_asset_scope: () => null,
    authorize_document_file: (commandArgs?: FixtureCommandArgs) => readCommandString(commandArgs, 'path'),
    load_document_locations: () => activeDocumentLocations,
    check_document_root_exists: (commandArgs?: FixtureCommandArgs) =>
      readCommandString(commandArgs, 'path') === resolvedDocumentRootPath,
    is_git_repo: () => gitRepoReady,
    init_git_repo: () => {
      gitRepoReady = true
      return null
    },
    save_document_locations: (args: { locations: DocumentLocations }) => {
      activeDocumentLocations = structuredClone(args.locations)
      return structuredClone(activeDocumentLocations)
    },
    save_settings: () => null,
    register_mcp_tools: () => null,
    get_mcp_config_snippet: () => JSON.stringify({
      mcpServers: {
        ink: {
          type: 'stdio',
          command: 'node',
          args: ['/fixture/Ink/mcp-server/index.js'],
          env: {
            WS_UI_PORT: '9711',
          },
        },
      },
    }, null, 2),
    reinit_telemetry: () => null,
    update_menu_state: () => null,
    get_settings: () => ({
      auto_pull_interval_minutes: 5,
      telemetry_consent: false,
      crash_reporting_enabled: null,
      analytics_enabled: null,
      anonymous_id: null,
      release_channel: null,
    }),
    get_ai_agents_status: () => {
      const availability = (agentId: string) => ({
        installed: installedAiAgentSet.has(agentId),
        version: installedAiAgentSet.has(agentId) ? 'mock' : null,
      })
      return {
        claude_code: availability('claude_code'),
        codex: availability('codex'),
        copilot: availability('copilot'),
        opencode: availability('opencode'),
        pi: availability('pi'),
        antigravity: availability('antigravity'),
        kiro: availability('kiro'),
        hermes: availability('hermes'),
      }
    },
  })

  const buildFixtureReadHandlers = () => ({
    list_document_files: (commandArgs?: FixtureCommandArgs) => readDocumentEntries(commandArgs),
    refresh_document_index: (commandArgs?: FixtureCommandArgs) => readDocumentEntries(commandArgs, true),
    list_document_folders: () => fixtureFolders,
    list_views: () => [],
    get_modified_files: () => fixtureModifiedFiles,
    detect_renames: () => [],
    read_file_entry: (commandArgs?: FixtureCommandArgs) =>
      readJson(`/api/documents/entry?path=${encodeURIComponent(readCommandString(commandArgs, 'path'))}`),
    read_document_source: async (commandArgs?: FixtureCommandArgs) => {
      const data = await readJson(
        `/api/documents/content?path=${encodeURIComponent(readCommandString(commandArgs, 'path'))}`,
      ) as { content: string }
      return data.content
    },
    validate_document_source: async (commandArgs?: FixtureCommandArgs) => {
      const data = await readJson(
        `/api/documents/content?path=${encodeURIComponent(readCommandString(commandArgs, 'path'))}`,
      ) as { content: string }
      return data.content === readCommandString(commandArgs, 'content')
    },
    get_all_content: (commandArgs?: FixtureCommandArgs) =>
      readJson(
        `/api/documents/all-content?path=${encodeURIComponent(readCommandString(commandArgs, 'path', resolvedDocumentRootPath))}`,
      ),
    search_document_files: (commandArgs?: FixtureCommandArgs) => {
      const resolvedPath = readCommandString(
        commandArgs,
        'path',
        readCommandValue(commandArgs, 'documentRootPath', resolvedDocumentRootPath),
      )
      const query = encodeURIComponent(readCommandString(commandArgs, 'query'))
      const mode = encodeURIComponent(readCommandString(commandArgs, 'mode', 'all'))
      const excludeFrontmatter = readCommandValue(commandArgs, 'excludeFrontmatter') === true
        ? '&exclude_frontmatter=1'
        : ''
      return readJson(
        `/api/documents/search?document_root_path=${encodeURIComponent(resolvedPath)}&query=${query}&mode=${mode}${excludeFrontmatter}`,
      )
    },
  })

  const buildFixtureWriteHandlers = () => ({
    save_document_source: (commandArgs?: FixtureCommandArgs) =>
      readJson('/api/documents/save', {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({
          path: readCommandValue(commandArgs, 'path'),
          content: readCommandValue(commandArgs, 'content'),
        }),
      }),
    batch_delete_documents_async: async (commandArgs?: FixtureCommandArgs) => {
      const paths = readCommandValue(commandArgs, 'paths')
      if (!Array.isArray(paths)) throw new Error('Missing deletion paths')
      return Promise.all(paths.map(filePath => readJson('/api/documents/delete', {
        method: 'POST', headers: jsonHeaders, body: JSON.stringify({ path: filePath }),
      })))
    },
    create_document_source: async (commandArgs?: FixtureCommandArgs) => {
      const filePath = readCommandString(commandArgs, 'path')
      const existing = await nativeFetch(`/api/documents/content?path=${encodeURIComponent(filePath)}`)
      if (existing.ok) throw new Error(`File already exists: ${filePath}`)
      return readJson('/api/documents/save', {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({
          path: filePath,
          content: readCommandValue(commandArgs, 'content'),
        }),
      })
    },
    update_frontmatter: (commandArgs?: FixtureCommandArgs) =>
      persistFrontmatterChange(readCommandString(commandArgs, 'path'), (content) =>
        replaceFrontmatterEntry(
          content,
          readCommandString(commandArgs, 'key'),
          readCommandValue(commandArgs, 'value'),
        ),
      ),
    delete_frontmatter_property: (commandArgs?: FixtureCommandArgs) =>
      persistFrontmatterChange(
        readCommandString(commandArgs, 'path'),
        (content) => removeFrontmatterEntry(content, readCommandString(commandArgs, 'key')),
      ),
    rename_document: (commandArgs?: FixtureCommandArgs) =>
      renameDocumentRequest({
        document_root_path: readCommandValue(commandArgs, 'documentRootPath', resolvedDocumentRootPath),
        old_path: readCommandValue(commandArgs, 'oldPath'),
        new_title: readCommandValue(commandArgs, 'newTitle'),
        old_title: readCommandValue(commandArgs, 'oldTitle', null),
      }),
    rename_document_filename: (commandArgs?: FixtureCommandArgs) =>
      readJson('/api/documents/rename-filename', {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({
          document_root_path: readCommandValue(commandArgs, 'documentRootPath', resolvedDocumentRootPath),
          old_path: readCommandValue(commandArgs, 'oldPath'),
          new_filename_stem: readCommandValue(commandArgs, 'newFilenameStem'),
        }),
      }),
  })

  const applyFixtureDocumentOverrides = (
    handlers: Record<string, ((args?: unknown) => unknown)> | null | undefined,
  ) => {
    if (!handlers) return handlers
    Object.assign(
      handlers,
      buildFixtureStateHandlers(),
      buildFixtureReadHandlers(),
      buildFixtureWriteHandlers(),
    )
    return handlers
  }

  let ref = applyFixtureDocumentOverrides(
    (window.__mockHandlers as Record<string, ((args?: unknown) => unknown)> | undefined),
  ) ?? null

  Object.defineProperty(window, '__mockHandlers', {
    configurable: true,
    set(value) {
      ref = applyFixtureDocumentOverrides(
        value as Record<string, ((args?: unknown) => unknown)> | undefined,
      ) ?? null
    },
    get() {
      return applyFixtureDocumentOverrides(ref) ?? ref
    },
  })
}
