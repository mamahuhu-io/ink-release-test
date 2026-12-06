
import type { useCreateBlockNote } from '@blocknote/react'

import { compactMarkdown } from '../utils/compact-markdown'
import { finishDocumentOpenTrace } from '../utils/documentOpenPerformance'

import { serializeRichEditorBodyToMarkdown } from '../utils/richEditorMarkdown'



import { extractEditorBody, getH1TextFromBlocks, isUntitledPath, pathStem, slugifyPathStem } from './editorTabContent'
export const EDITOR_SCROLL_SELECTOR = '.editor-scroll-area'
export const editorTabScrollPositions = new Map<string, number>()






import type { Tab } from './useEditorTabSwap'



export function now(): number {
  return globalThis.performance?.now?.() ?? Date.now()
}


export function signalEditorTabSwapped(path: string): void {
  window.dispatchEvent(new CustomEvent('ink:editor-tab-swapped', {
    detail: { path },
  }))
  finishDocumentOpenTrace(path)
}


export function readEditorScrollTop(): number {
  const scrollEl = document.querySelector(EDITOR_SCROLL_SELECTOR)
  return scrollEl?.scrollTop ?? 0
}


export function findActiveTab(options: {
  tabs: Tab[]
  activeTabPath: string | null
}): Tab | undefined {
  const { tabs, activeTabPath } = options
  return activeTabPath
    ? tabs.find(tab => tab.entry.path === activeTabPath)
    : undefined
}


function serializeEditorBody(editor: ReturnType<typeof useCreateBlockNote>): string {
  return serializeRichEditorBodyToMarkdown(editor)
}


export function trySerializeEditorBody(
  editor: ReturnType<typeof useCreateBlockNote>,
  reason: string,
): string | null {
  try {
    return serializeEditorBody(editor)
  } catch (error) {
    console.warn(`[editor] Skipped ${reason} because BlockNote document could not be serialized:`, error)
    return null
  }
}


export function normalizeTabBody(options: { content: string }): string {
  const { content } = options
  return compactMarkdown(extractEditorBody(content))
}


function renameBodiesOverlap(options: {
  currentBody: string
  nextBody: string
}): boolean {
  const { currentBody, nextBody } = options
  const current = currentBody.trimEnd()
  const next = nextBody.trimEnd()
  return current === next
    || current.startsWith(next)
    || next.startsWith(current)
}


export function isUntitledRenameTransition(
  prevPath: string | null,
  nextPath: string | null,
  activeTab: Tab | undefined,
  editor: ReturnType<typeof useCreateBlockNote>,
): boolean {
  if (!prevPath || !nextPath || !activeTab || !isUntitledPath(prevPath)) return false

  const currentHeading = getH1TextFromBlocks(editor.document)
  if (!currentHeading || slugifyPathStem(currentHeading) !== pathStem(nextPath)) return false
  const currentBody = trySerializeEditorBody(editor, 'untitled rename comparison')
  if (currentBody === null) return false

  return renameBodiesOverlap({
    currentBody,
    nextBody: normalizeTabBody({ content: activeTab.content }),
  })
}
