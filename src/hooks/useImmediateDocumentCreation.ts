import type { AppLocale } from '../lib/i18n'
import { useCallback, useEffect, useRef, type MutableRefObject } from 'react'

import type { FileEntry } from '../types'

import { trackEvent } from '../lib/telemetry'
import { cacheDocumentContent } from './useTabManagement'
import { joinDocumentRootPath, normalizeDocumentRelativePath } from '../utils/filePathIdentity'

import { DOCUMENT_FORMAT_TEXT } from '../utils/documentFormat'
import type { DocumentRoot } from '../models/documentRoots'

import { persistOptimistic } from './documentCreationPersistence'
import { createPersistFailureMessage } from './documentCreationPersistence'
import { resolveCreationDocumentRootPath } from './documentCreationPlans'
import { slug_to_title } from './documentCreationContent'
import { buildNewEntry } from './documentCreationContent'
import { workspaceForDocumentRootPath } from './documentCreationPlans'
import { buildDocumentContent } from './documentCreationContent'
import { addEntryWithMock } from './documentCreationPersistence'
import { signalFocusEditor } from './documentCreationPersistence'

// Rapid Cmd+N bursts can outpace the document-list render path on desktop. Keep
// the first create immediate, then serialize the rest so each new document settles
// before the next one is opened.
export const RAPID_CREATE_DOCUMENT_SETTLE_MS = 200

interface ImmediateCreateDeps {
  locale?: AppLocale
  addPendingSave?: (path: string) => void
  preferredCreationRootPath?: string | null
  entries: FileEntry[]
  documentRootPath: string
  documentRoots?: readonly DocumentRoot[]
  pendingSlugs: Set<string>
  openTabWithContent: (entry: FileEntry, content: string) => void
  addEntry: (entry: FileEntry) => void
  onNewDocumentPersisted?: (path: string) => void
  removePendingSave?: (path: string) => void
  setToastMessage: (msg: string | null) => void
}

type ImmediateCreationPath =
  | 'cmd_n'
  | 'folder_command_palette'
  | 'folder_context_menu'
  | 'folder_header'
  | 'sidebar'
  | 'tab_bar'
  | 'document_list'

export interface ImmediateCreateOptions {
  creationPath?: ImmediateCreationPath
  folderPath?: string
  documentRootPath?: string
}

type ImmediateCreateRequest = ImmediateCreateOptions

interface ImmediateCreateQueueConfig {
  locale?: AppLocale
  addPendingSave?: (path: string) => void
  preferredCreationRootPath?: string | null
  entries: FileEntry[]
  documentRootPath: string
  documentRoots?: readonly DocumentRoot[]
  addEntry: (entry: FileEntry) => void
  openTabWithContent: (entry: FileEntry, content: string) => void
  onNewDocumentPersisted?: (path: string) => void
  removePendingSave?: (path: string) => void
  setToastMessage: (msg: string | null) => void
}

/** Generate a unique untitled filename using a timestamp. */
function generateUntitledFilename(entries: FileEntry[], pendingSlugs?: Set<string>): string {
  const ts = Math.floor(Date.now() / 1000)
  const base = `untitled-document-${ts}`
  const existingSlugs = new Set(entries.map((entry) => entry.filename.replace(/\.md$/, '')))

  let candidate = base
  let suffix = 2
  while (existingSlugs.has(candidate) || pendingSlugs?.has(candidate)) {
    candidate = `${base}-${suffix}`
    suffix += 1
  }

  pendingSlugs?.add(candidate)
  return candidate
}

async function persistImmediateEntry(deps: ImmediateCreateDeps, entry: FileEntry, content: string): Promise<boolean> {
  try {
    await persistOptimistic(
      {
      path: entry.path,
      content,
      documentRootPath: entry.workspace?.path,
      },
      {
      onStart: deps.addPendingSave,
      onEnd: deps.removePendingSave,
      onPersisted: deps.onNewDocumentPersisted,
      },
    )
    return true
  } catch (error) {
    deps.setToastMessage(createPersistFailureMessage(entry, error, deps.locale))
    return false
  }
}

/** Create an untitled document and write its backing file before opening it. */
function resolveImmediateCreationDocumentRootPath(deps: ImmediateCreateDeps, request: ImmediateCreateRequest): string {
  return request.documentRootPath ?? resolveCreationDocumentRootPath(deps.documentRootPath, deps.preferredCreationRootPath, deps.documentRoots)
}

function immediateDocumentRelativePath(slug: string, folderPath?: string): string {
  const folder = normalizeDocumentRelativePath(folderPath ?? '')
  return folder ? `${folder}/${slug}.md` : `${slug}.md`
}

async function createDocumentImmediate(deps: ImmediateCreateDeps, request: ImmediateCreateRequest): Promise<boolean> {
  const slug = generateUntitledFilename(deps.entries, deps.pendingSlugs)
  const title = slug_to_title(slug)
  const creationDocumentRootPath = resolveImmediateCreationDocumentRootPath(deps, request)
  const relativePath = immediateDocumentRelativePath(slug, request.folderPath)
  const entry = {
    ...buildNewEntry({
      path: joinDocumentRootPath(creationDocumentRootPath, relativePath),
      slug,
      title,
    }),
    workspace: workspaceForDocumentRootPath(creationDocumentRootPath, deps.documentRoots),
  }
  const resolved = {
    entry,
    content: buildDocumentContent({
      title: null,
    }),
  }
  const didPersist = await persistImmediateEntry(deps, resolved.entry, resolved.content)
  if (!didPersist) return false

  cacheDocumentContent(resolved.entry.path, resolved.content, resolved.entry)
  deps.openTabWithContent(resolved.entry, resolved.content)
  addEntryWithMock(resolved.entry, resolved.content, deps.addEntry)
  signalFocusEditor({ path: resolved.entry.path, selectTitle: true })
  return true
}

function trackImmediateCreate(request: ImmediateCreateRequest, didCreate: boolean): void {
  if (!didCreate) return
  trackEvent('note_created', {
    has_type: 0,
    creation_path: request.creationPath ?? 'cmd_n',
    format: DOCUMENT_FORMAT_TEXT,
  })
}

function useLatestImmediateCreateDeps(
  config: ImmediateCreateQueueConfig,
  pendingSlugsRef: MutableRefObject<Set<string>>,
) {
  const {
    preferredCreationRootPath,
    entries,
    documentRootPath,
    documentRoots,
    openTabWithContent,
    addEntry,
    addPendingSave,
    onNewDocumentPersisted,
    removePendingSave,
    setToastMessage,
  } = config
  const latestDepsRef = useRef<ImmediateCreateDeps | null>(null)
  const syncDeps = useCallback(() => {
    latestDepsRef.current = {
      locale: config.locale,
      entries,
      preferredCreationRootPath,
      documentRootPath,
      documentRoots,
      pendingSlugs: pendingSlugsRef.current,
      openTabWithContent,
      addEntry,
      addPendingSave,
      onNewDocumentPersisted,
      removePendingSave,
      setToastMessage,
    }
  }, [
    entries,
    preferredCreationRootPath,
    documentRootPath,
    documentRoots,
    openTabWithContent,
    addEntry,
    addPendingSave,
    onNewDocumentPersisted,
    removePendingSave,
    setToastMessage,
    pendingSlugsRef,
    config.locale,
  ])

  useEffect(() => {
    syncDeps()
  }, [syncDeps])

  return { latestDepsRef, syncDeps }
}

export function useImmediateCreateQueue(
  config: ImmediateCreateQueueConfig,
): (options?: ImmediateCreateOptions) => void {
  const pendingSlugsRef = useRef<Set<string>>(new Set())
  const queuedImmediateCreatesRef = useRef<ImmediateCreateRequest[]>([])
  const immediateCreateLockedRef = useRef(false)
  const immediateCreateTimerRef = useRef<number | null>(null)
  const queueMountedRef = useRef(true)
  const { latestDepsRef, syncDeps } = useLatestImmediateCreateDeps(config, pendingSlugsRef)

  const executeRequest = useCallback(
    async (request: ImmediateCreateRequest): Promise<void> => {
    const deps = latestDepsRef.current
    if (!deps) return

    try {
      const didCreate = await createDocumentImmediate(deps, request)
      trackImmediateCreate(request, didCreate)
    } catch (error) {
      console.warn('Failed to create immediate document:', error)
    }
    },
    [latestDepsRef],
  )

  const scheduleQueuedBurst = useCallback(
    function scheduleQueuedBurst() {
    if (!queueMountedRef.current) return
    if (immediateCreateTimerRef.current !== null) return

    immediateCreateTimerRef.current = window.setTimeout(async () => {
      immediateCreateTimerRef.current = null
      const next = queuedImmediateCreatesRef.current.shift()
      if (!next) {
        immediateCreateLockedRef.current = false
        return
      }

      await executeRequest(next)
      scheduleQueuedBurst()
    }, RAPID_CREATE_DOCUMENT_SETTLE_MS)
    },
    [executeRequest],
  )

  useEffect(() => {
    queueMountedRef.current = true
    return () => {
      queueMountedRef.current = false
      if (immediateCreateTimerRef.current !== null) {
        window.clearTimeout(immediateCreateTimerRef.current)
      }
    }
  }, [])

  return useCallback(
    (options: ImmediateCreateOptions = {}) => {
    syncDeps()
    const request = { ...options }
    if (immediateCreateLockedRef.current) {
      queuedImmediateCreatesRef.current.push(request)
      return
    }

    immediateCreateLockedRef.current = true
    void executeRequest(request).then(scheduleQueuedBurst)
    },
    [syncDeps, executeRequest, scheduleQueuedBurst],
  )
}
