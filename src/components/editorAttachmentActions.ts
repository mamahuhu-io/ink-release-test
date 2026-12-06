import type { MouseEvent as ReactMouseEvent } from 'react'
import { normalizeExternalUrl, openExternalUrl, openLocalFile } from '../utils/url'
import {
  isAttachmentUrl,
  resolveAttachmentPath,
} from '../utils/attachmentPaths'

const FILE_BLOCK_ACTION_SELECTOR = [
  '[data-file-block] .bn-file-name-with-icon',
  '[data-file-block] a[href]',
].join(', ')
const FILE_BLOCK_CONTAINER_SELECTOR = '[data-node-type="blockContainer"][data-id]'
const FILE_BLOCK_TYPES = new Set(['audio', 'file', 'image', 'video'])

type FileBlockCandidate = {
  type?: unknown
  props?: {
    url?: unknown
  }
}

type EditorBlockLookup = {
  getBlock?: (id: string) => FileBlockCandidate | null | undefined
}

type EditorUrlOpenRequest = {
  url: string
  documentRootPath?: string
  source: 'file' | 'link'
}

type FileBlockClickRequest = {
  event: ReactMouseEvent<HTMLDivElement>
  editor: EditorBlockLookup
  documentRootPath?: string
}

function blockContainerFor(target: HTMLElement): HTMLElement | null {
  return target.closest<HTMLElement>(FILE_BLOCK_CONTAINER_SELECTOR)
}

function blockFromContainer(options: {
  blockContainer: HTMLElement | null
  editor: EditorBlockLookup
}): FileBlockCandidate | null {
  const blockId = options.blockContainer?.dataset.id
  const getBlock = options.editor.getBlock
  if (!blockId || typeof getBlock !== 'function') return null

  try {
    return getBlock(blockId) ?? null
  } catch (error) {
    console.warn('[file] Ignored stale file block click:', error)
    return null
  }
}

function fileBlockUrl(block: FileBlockCandidate | null): string | null {
  if (!FILE_BLOCK_TYPES.has(String(block?.type))) return null

  const url = block?.props?.url
  return typeof url === 'string' && url.trim().length > 0 ? url : null
}

function fileBlockUrlFromTarget(options: {
  target: HTMLElement
  editor: EditorBlockLookup
}): string | null {
  if (!options.target.closest(FILE_BLOCK_ACTION_SELECTOR)) return null

  return fileBlockUrl(
    blockFromContainer({
      blockContainer: blockContainerFor(options.target),
      editor: options.editor,
    }),
  )
}

function openLocalAttachment(options: {
  localPath: string
  source: EditorUrlOpenRequest['source']
  documentRootPath?: string
}) {
  void openLocalFile(options.localPath, options.documentRootPath).catch((error) => {
    console.warn(`[${options.source}] Failed to open attachment:`, error)
  })
}

function openExternalLink(options: EditorUrlOpenRequest) {
  const normalized = normalizeExternalUrl(options.url)
  if (!normalized) return

  void openExternalUrl(normalized).catch((error) => {
    console.warn(`[${options.source}] Failed to open URL:`, error)
  })
}

export function openEditorAttachmentOrUrl(options: EditorUrlOpenRequest) {
  const localPath = resolveAttachmentPath({ url: options.url, documentRootPath: options.documentRootPath })
  if (localPath) {
    openLocalAttachment({ ...options, localPath })
    return
  }

  if (isAttachmentUrl(options)) {
    console.warn(`[${options.source}] Ignored attachment outside the active document folder:`, options.url)
    return
  }

  openExternalLink(options)
}

export function handleEditorFileBlockClick(options: FileBlockClickRequest): boolean {
  const target = options.event.target
  if (!(target instanceof HTMLElement)) return false
  if (!target.closest(FILE_BLOCK_ACTION_SELECTOR)) return false

  options.event.preventDefault()
  options.event.stopPropagation()

  const url = fileBlockUrlFromTarget({ target, editor: options.editor })
  if (!url) return true

  openEditorAttachmentOrUrl({ url, documentRootPath: options.documentRootPath, source: 'file' })
  return true
}
