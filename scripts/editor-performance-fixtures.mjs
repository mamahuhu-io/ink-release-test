/* global Response, URL, window */

export const scenarios = {
  startup: {
    entryCount: 500,
    fixtureLabel: '500 deterministic file entries',
    kind: 'startup',
    metricNames: ['reactShellMs', 'activeDocumentRootUsableMs', 'appInteractiveMs'],
  },
  list: {
    entryCount: 2_000,
    fixtureLabel: '2,000 deterministic virtualized rows',
    kind: 'list',
    metricNames: ['listScrollReadyMs'],
  },
  small: {
    entryCount: 500,
    fixtureLabel: '5-section note in a folder with 500 entries',
    kind: 'note',
    metricNames: [
      'editorVisibleMs',
      'firstContentMs',
      'fullAppliedMs',
      'editFrameMs',
      'blockResolveMs',
      'blockApplyMs',
      'noteOpenEditorSwapMs',
      'noteOpenTotalMs',
    ],
    sectionCount: 5,
    title: 'Perf Small Note',
  },
  large: {
    entryCount: 500,
    fixtureLabel: '460-section note in a folder with 500 entries',
    kind: 'note',
    metricNames: [
      'editorVisibleMs',
      'firstContentMs',
      'fullAppliedMs',
      'editFrameMs',
      'blockResolveMs',
      'blockApplyMs',
      'noteOpenEditorSwapMs',
      'noteOpenTotalMs',
    ],
    sectionCount: 460,
    title: 'Perf Large Note',
  },
}

export function largeMarkdown(sectionCount, title) {
  const paragraphs = Array.from({ length: sectionCount }, (_, index) => {
    const ordinal = index + 1
    return [
      `## Section ${ordinal}`,
      '',
      `Paragraph ${ordinal} keeps the large editor path realistic with **bold text**, *italic text*, `,
      `a wikilink to [[Build Ink App]], and a [reference link](https://example.com/${ordinal}). `,
      'The text is intentionally long enough to push the source past the worker-backed parser threshold.',
    ].join('')
  })

  return [
    '---',
    `title: ${title}`,
    'type: Note',
    '---',
    '',
    `# ${title}`,
    '',
    ...paragraphs,
  ].join('\n')
}

export function syntheticEntry({ index = 0, markdown = '', title }) {
  const slug = title.toLowerCase().replace(/\s+/g, '-')
  return {
    aliases: [],
    archived: false,
    belongsTo: [],
    color: null,
    createdAt: 1_700_000_000 + index,
    favorite: false,
    favoriteIndex: null,
    fileSize: markdown.length,
    filename: `${slug}.md`,
    hasH1: true,
    icon: null,
    isA: 'Note',
    listPropertiesDisplay: [],
    modifiedAt: 1_710_000_000 + index,
    order: null,
    organized: false,
    outgoingLinks: ['build-ink-app'],
    path: `/performance-fixture/${slug}.md`,
    properties: {},
    relationships: {},
    relatedTo: [],
    sidebarLabel: null,
    snippet: 'Synthetic note for editor performance benchmarking.',
    sort: null,
    status: null,
    template: null,
    title,
    view: null,
    visible: null,
    wordCount: 10 * Math.max(1, Math.floor(markdown.length / 280)),
  }
}

export function syntheticFileEntries(count, primaryEntry = null) {
  const entries = Array.from({ length: count }, (_, index) => {
    const ordinal = index + 1
    return syntheticEntry({
      index,
      markdown: `# Performance Note ${ordinal}\n\nStable fixture body ${ordinal}.`,
      title: `Performance Note ${String(ordinal).padStart(4, '0')}`,
    })
  })
  if (!primaryEntry) return entries
  return [primaryEntry, ...entries.slice(1)]
}

export function installSyntheticHandlers({ syntheticContent, syntheticEntries }) {
  globalThis.__INK_PERFORMANCE_HARNESS__ = true
  globalThis.localStorage.setItem('ink:claude-code-onboarding-dismissed', '1')
  const jsonResponse = value => new Response(JSON.stringify(value), {
    headers: { 'Content-Type': 'application/json' },
    status: 200,
  })
  const requestPath = (input) => {
    const rawUrl = typeof input === 'string'
      ? input
      : input && typeof input === 'object' && 'url' in input
        ? input.url
        : String(input)
    return new URL(rawUrl, window.location.href).pathname
  }
  const originalFetch = window.fetch.bind(window)
  const contentRows = Object.entries(syntheticContent).map(([path, content]) => ({ content, path }))
  const responses = new Map([
    ['/api/documents/all-content', contentRows],
    ['/api/documents/content', { content: contentRows[0]?.content ?? '' }],
    ['/api/documents/entry', syntheticEntries[0]],
    ['/api/documents/list', syntheticEntries],
    ['/api/documents/search', syntheticEntries],
  ])
  const syntheticResponse = (path) => {
    if (path === '/api/documents/ping') return new Response('ok', { status: 200 })
    return responses.has(path) ? jsonResponse(responses.get(path)) : null
  }
  window.fetch = async (input, init) => {
    const response = syntheticResponse(requestPath(input))
    if (response) return response
    return originalFetch(input, init)
  }

  const contentFor = args => syntheticContent[args?.path] ?? ''
  const entryFor = args => (
    syntheticEntries.find(candidate => candidate.path === args?.path)
    ?? syntheticEntries[0]
  )
  const handlerPatches = {
    check_document_root_exists: () => args => args?.path === '/performance-fixture',
    get_all_content: () => () => syntheticContent,
    read_document_source: () => contentFor,
    load_document_locations: () => () => ({
      recent_folders: [{ label: 'performance-fixture', path: '/performance-fixture' }],
      selected_root: '/performance-fixture',
    }),
    list_document_files: () => () => syntheticEntries,
    read_document_index_snapshot: () => () => syntheticEntries,
    refresh_document_index: () => () => syntheticEntries,
    read_file_entry: () => entryFor,
    validate_document_source: () => args => args?.content === contentFor(args),
  }

  const patchHandlers = (handlers) => {
    if (!handlers || handlers.__editorPerformancePatched) return handlers ?? null
    for (const [name, createHandler] of Object.entries(handlerPatches)) {
      Reflect.set(handlers, name, createHandler(Reflect.get(handlers, name)))
    }
    handlers.__editorPerformancePatched = true
    return handlers
  }

  let handlersRef = patchHandlers(window.__mockHandlers)
  Object.defineProperty(window, '__mockHandlers', {
    configurable: true,
    get() {
      return handlersRef ?? undefined
    },
    set(value) {
      handlersRef = patchHandlers(value)
    },
  })
}

export async function installSyntheticDocumentRoot(page, entries, contentByPath) {
  await page.addInitScript(installSyntheticHandlers, {
    syntheticContent: contentByPath, syntheticEntries: entries,
  })
}
