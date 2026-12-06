import type { MutableRefObject } from 'react'
import type { useCreateBlockNote } from '@blocknote/react'


import { failDocumentOpenTrace } from '../utils/documentOpenPerformance'



import {
  applyBlankStateToEditor,
  applyBlocksToEditor,
  type EditorContentPathRef,
} from './editorContentSwapApply'

import { blankParagraphBlocks, isUntitledPath } from './editorTabContent'
import { clearEditorDomSelection } from './editorDomSelection'
import { editorDocumentSignature, isBlankEditorDocument } from './editorDocumentState'
import { cacheEditorState, cacheParsedEditorState, isBlankBodyContent, resolveEmptyHeadingBlocks, startsWithEmptyHeading, type CachedTabState } from './editorBlockResolution'
import { createSwapToken, shouldAbortSwap, type SwapToken } from './editorSwapToken'

import { scheduleParsedBlockSwap } from './editorParsedBlockSwap'

import { signalEditorTabSwapped } from './editorTabSwapShared'

import type { Tab } from './useEditorTabSwap'



function signalTabSwap(options: { path: string }) {
  const { path } = options
  requestNextFrame(() => signalEditorTabSwapped(path))
}


export function requestNextFrame(callback: FrameRequestCallback): void {
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    window.requestAnimationFrame(callback)
    return
  }

  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(callback)
    return
  }

  setTimeout(() => callback(Date.now()), 0)
}


function schedulePostPaint(callback: () => void): void {
  if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
    setTimeout(callback, 0)
    return
  }

  window.requestAnimationFrame(() => {
    window.setTimeout(callback, 0)
  })
}


function clearStaleSwap(options: {
  targetPath: string
  prevActivePathRef: MutableRefObject<string | null>,
  suppressChangeRef: MutableRefObject<boolean>,
}): boolean {
  const {
    targetPath,
    prevActivePathRef,
    suppressChangeRef,
  } = options
  if (prevActivePathRef.current === targetPath) return false
  suppressChangeRef.current = false
  return true
}


function applyBlankTabState(options: {
  cache: Map<string, CachedTabState>
  targetPath: string
  content: string
  editor: ReturnType<typeof useCreateBlockNote>
  suppressChangeRef: MutableRefObject<boolean>
  editorContentPathRef: EditorContentPathRef
}): boolean {
  const {
    cache,
    targetPath,
    content,
    editor,
    suppressChangeRef,
    editorContentPathRef,
  } = options

  cacheEditorState(cache, targetPath, {
    blocks: blankParagraphBlocks(),
    scrollTop: 0,
    sourceContent: content,
  })
  if (!applyBlankStateToEditor({ editor, suppressChangeRef, editorContentPathRef, targetPath })) {
    return false
  }

  signalTabSwap({ path: targetPath })
  return true
}


function editorChangedDuringUntitledEmptyHeadingParse(
  editor: ReturnType<typeof useCreateBlockNote>,
  targetPath: string,
  documentBeforeParseSignature: string,
): boolean {
  return isUntitledPath(targetPath)
    && editorDocumentSignature(editor.document) !== documentBeforeParseSignature
    && !isBlankEditorDocument(editor.document)
}


function scheduleEmptyHeadingSwap(options: {
  editor: ReturnType<typeof useCreateBlockNote>
  targetPath: string
  content: string
  prevActivePathRef: MutableRefObject<string | null>
  suppressChangeRef: MutableRefObject<boolean>
  editorContentPathRef: EditorContentPathRef
  swapSeqRef: MutableRefObject<number>
  tabsRef: MutableRefObject<Tab[]>
  token: SwapToken
  documentRootPath?: string
}) {
  const {
    editor,
    targetPath,
    content,
    prevActivePathRef,
    suppressChangeRef,
    editorContentPathRef,
    swapSeqRef,
    tabsRef,
    token,
    documentRootPath,
  } = options

  if (!startsWithEmptyHeading({ content })) return false

  const documentBeforeParseSignature = editorDocumentSignature(editor.document)
  void resolveEmptyHeadingBlocks(editor, content, documentRootPath, targetPath)
    .then((blocks) => {
      if (!blocks) return
      if (shouldAbortSwap({ prevActivePathRef, suppressChangeRef, swapSeqRef, tabsRef, token })) return
      if (editorChangedDuringUntitledEmptyHeadingParse(editor, targetPath, documentBeforeParseSignature)) {
        suppressChangeRef.current = false
        return
      }
      cacheParsedEditorState(targetPath, { blocks, scrollTop: 0, sourceContent: content }, documentRootPath)
      if (!applyBlocksToEditor({ editor, blocks, scrollTop: 0, suppressChangeRef, editorContentPathRef, targetPath })) return
      signalTabSwap({ path: targetPath })
    })
    .catch((err: unknown) => {
      if (swapSeqRef.current === token.seq) suppressChangeRef.current = false
      console.error('Failed to render empty heading state:', err)
      failDocumentOpenTrace(targetPath, 'empty-heading-swap-failed')
    })

  return true
}


export function scheduleTabSwap(options: {
  editor: ReturnType<typeof useCreateBlockNote>
  cache: Map<string, CachedTabState>
  targetPath: string
  activeTab: Tab
  clearDomSelection: boolean
  pendingSwapRef: MutableRefObject<(() => void) | null>
  swapSeqRef: MutableRefObject<number>
  tabsRef: MutableRefObject<Tab[]>
  prevActivePathRef: MutableRefObject<string | null>
  rawSwapPendingRef: MutableRefObject<boolean>
  suppressChangeRef: MutableRefObject<boolean>
  editorContentPathRef: EditorContentPathRef
  documentRootPath?: string
}) {
  const {
    editor,
    cache,
    targetPath,
    activeTab,
    clearDomSelection,
    pendingSwapRef,
    swapSeqRef,
    tabsRef,
    prevActivePathRef,
    rawSwapPendingRef,
    suppressChangeRef,
    editorContentPathRef,
    documentRootPath,
  } = options

  const token = createSwapToken(swapSeqRef, targetPath, activeTab.content)
  suppressChangeRef.current = true

  const doSwap = () => {
    if (shouldAbortSwap({ prevActivePathRef, suppressChangeRef, swapSeqRef, tabsRef, token })) return
    if (clearStaleSwap({ targetPath, prevActivePathRef, suppressChangeRef })) return
    rawSwapPendingRef.current = false
    if (clearDomSelection) clearEditorDomSelection()

    if (isBlankBodyContent({ content: activeTab.content })) {
      applyBlankTabState({
        cache,
        targetPath,
        content: activeTab.content,
        editor,
        suppressChangeRef,
        editorContentPathRef,
      })
      return
    }

    if (scheduleEmptyHeadingSwap({
      editor,
      targetPath,
      content: activeTab.content,
      prevActivePathRef,
      suppressChangeRef,
      editorContentPathRef,
      swapSeqRef,
      tabsRef,
      token,
      documentRootPath,
    })) {
      return
    }

    scheduleParsedBlockSwap({
      editor,
      cache,
      targetPath,
      content: activeTab.content,
      prevActivePathRef,
      suppressChangeRef,
      editorContentPathRef,
      swapSeqRef,
      tabsRef,
      token,
      signalTabSwap,
      documentRootPath,
    })
  }

  if (editor.prosemirrorView) {
    schedulePostPaint(doSwap)
    return
  }
  pendingSwapRef.current = doSwap
}
