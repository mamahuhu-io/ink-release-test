import type { FileEntry } from '../types'

/**
 * Detects whether the current window is a secondary "document window" (opened via
 * "Open in New Window") by inspecting URL query parameters.
 */

export interface DocumentWindowParams {
  filePath: string
  documentRootPath: string
  documentTitle: string
}

type DocumentWindowPathContext = Pick<DocumentWindowParams, 'filePath' | 'documentRootPath'>

interface TauriWindowInternals {
  metadata?: { currentWindow?: { label?: string } }
}

const DOCUMENT_WINDOW_STORAGE_PREFIX = "ink:document-window:"
const AI_WORKSPACE_WINDOW_STORAGE_PREFIX = 'ink:ai-workspace-window:'
const AI_WORKSPACE_WINDOW_LABEL = 'ai-workspace'
const AI_WORKSPACE_WINDOW_STORAGE_KEY = `${AI_WORKSPACE_WINDOW_STORAGE_PREFIX}${AI_WORKSPACE_WINDOW_LABEL}`

function getCurrentWindowLabel(): string | null {
  const internals = (window as Window & { __TAURI_INTERNALS__?: TauriWindowInternals }).__TAURI_INTERNALS__
  const label = internals?.metadata?.currentWindow?.label
  return typeof label === 'string' && label.length > 0 ? label : null
}

function documentWindowStorageKey(label: string): string {
  return `${DOCUMENT_WINDOW_STORAGE_PREFIX}${label}`
}

function isStoredDocumentWindowParams(value: Partial<DocumentWindowParams>): value is DocumentWindowParams {
  if (typeof value.filePath !== 'string') return false
  if (typeof value.documentRootPath !== 'string') return false
  return typeof value.documentTitle === 'string'
}

function parseStoredDocumentWindowParams(raw: string | null): DocumentWindowParams | null {
  if (!raw) return null

  try {
    const parsed = JSON.parse(raw) as Partial<DocumentWindowParams>
    if (isStoredDocumentWindowParams(parsed)) {
      return {
        filePath: parsed.filePath,
        documentRootPath: parsed.documentRootPath,
        documentTitle: parsed.documentTitle,
      }
    }
  } catch {
    return null
  }

  return null
}

function getStoredDocumentWindowParams(label: string | null): DocumentWindowParams | null {
  if (!label) return null

  try {
    return parseStoredDocumentWindowParams(localStorage.getItem(documentWindowStorageKey(label)))
  } catch {
    return null
  }
}

function getDocumentWindowLabel(params: URLSearchParams): string | null {
  return params.get('windowLabel') ?? getCurrentWindowLabel()
}

export function rememberDocumentWindowParams(label: string, params: DocumentWindowParams): void {
  try {
    localStorage.setItem(documentWindowStorageKey(label), JSON.stringify(params))
  } catch {
    // Best-effort fallback for Tauri windows that lose their initial URL params.
  }
}

export function rememberAiWorkspaceWindow(): void {
  try {
    localStorage.setItem(AI_WORKSPACE_WINDOW_STORAGE_KEY, 'true')
  } catch {
    // Best-effort fallback for Tauri windows that lose their initial URL params.
  }
}

export function isDocumentWindow(): boolean {
  const params = new URLSearchParams(window.location.search)
  if (params.get('window') === "document") return true
  return getStoredDocumentWindowParams(getCurrentWindowLabel()) !== null
}

export function isAiWorkspaceWindow(): boolean {
  const params = new URLSearchParams(window.location.search)
  if (params.get('window') === 'ai-workspace') return true

  if (getCurrentWindowLabel() !== AI_WORKSPACE_WINDOW_LABEL) return false

  try {
    return localStorage.getItem(AI_WORKSPACE_WINDOW_STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

export function getDocumentWindowParams(): DocumentWindowParams | null {
  const params = new URLSearchParams(window.location.search)
  if (params.get('window') !== "document") return getStoredDocumentWindowParams(getCurrentWindowLabel())
  const filePath = params.get('path')
  const documentRootPath = params.get('documentRootPath')
  const documentTitle = params.get('title') ?? 'Untitled'
  if (!filePath || !documentRootPath) return getStoredDocumentWindowParams(getDocumentWindowLabel(params))
  return { filePath, documentRootPath, documentTitle }
}

function trimTrailingSlash(path: string): string {
  return path.replace(/\/+$/, '')
}

function stripKnownDocumentRootPrefix({ filePath, documentRootPath }: DocumentWindowPathContext): string {
  const normalizedPath = trimTrailingSlash(filePath)
  const normalizedDocumentRootPath = trimTrailingSlash(documentRootPath)
  const rootPrefix = `${normalizedDocumentRootPath}/`

  if (normalizedDocumentRootPath && normalizedPath.startsWith(rootPrefix)) {
    return normalizedPath.slice(rootPrefix.length)
  }

  const rootName = normalizedDocumentRootPath.split('/').pop()
  if (rootName && normalizedPath.startsWith(`${rootName}/`)) {
    return normalizedPath.slice(rootName.length + 1)
  }
  if (rootName) {
    const embeddedRootPrefix = `/${rootName}/`
    const embeddedRootIndex = normalizedPath.indexOf(embeddedRootPrefix)
    if (embeddedRootIndex !== -1) {
      return normalizedPath.slice(embeddedRootIndex + embeddedRootPrefix.length)
    }
  }

  return normalizedPath.replace(/^\/+/, '')
}

function getRootRelativeCandidate(rootName: string | undefined, relativePath: string): string | null {
  if (!rootName) return null
  if (!relativePath) return null
  if (relativePath.startsWith(`${rootName}/`)) return null
  return `${rootName}/${relativePath}`
}

export function getDocumentWindowPathCandidates({ filePath, documentRootPath }: DocumentWindowPathContext): string[] {
  const normalizedPath = trimTrailingSlash(filePath)
  const normalizedDocumentRootPath = trimTrailingSlash(documentRootPath)
  const relativePath = stripKnownDocumentRootPrefix({ filePath: normalizedPath, documentRootPath: normalizedDocumentRootPath })
  const candidates = new Set<string>([normalizedPath])

  if (normalizedDocumentRootPath) {
    candidates.add(`${normalizedDocumentRootPath}/${relativePath}`)
  }
  if (relativePath !== normalizedPath) {
    candidates.add(relativePath)
  }
  const rootName = normalizedDocumentRootPath.split('/').pop()
  const rootRelativeCandidate = getRootRelativeCandidate(rootName, relativePath)
  if (rootRelativeCandidate) candidates.add(rootRelativeCandidate)
  const withoutLeadingSlash = normalizedPath.replace(/^\/+/, '')
  if (withoutLeadingSlash !== normalizedPath) {
    candidates.add(withoutLeadingSlash)
  }

  return [...candidates]
}

function pathsMatch(leftPath: string, rightPath: string): boolean {
  return leftPath === rightPath
}

function variantsOverlap(left: Set<string>, right: Set<string>): boolean {
  for (const leftVariant of left) {
    for (const rightVariant of right) {
      if (pathsMatch(leftVariant, rightVariant)) {
        return true
      }
    }
  }

  return false
}

export function findDocumentWindowEntry(
  entries: FileEntry[],
  pathContext: DocumentWindowPathContext,
): FileEntry | undefined {
  const targetVariants = new Set(getDocumentWindowPathCandidates(pathContext))

  return entries.find((entry) => variantsOverlap(targetVariants, new Set(getDocumentWindowPathCandidates({
    filePath: entry.path,
    documentRootPath: pathContext.documentRootPath,
  }))))
}
