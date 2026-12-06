import { useCallback, type MutableRefObject } from 'react'
import type { useCreateBlockNote } from '@blocknote/react'




import { serializeRichEditorDocumentToMarkdown } from '../utils/richEditorMarkdown'

import type { EditorContentPathRef } from './editorContentSwapApply'
import { useDebouncedEditorChange } from './editorChangeDebounce'



import { cacheResolvedEditorState, type CachedTabState } from './editorBlockResolution'




import type { Tab } from './useEditorTabSwap'
import type { PendingLocalContent } from './useEditorTabSwap'
import { readEditorScrollTop } from './editorTabSwapShared'



function activeEditorChangePath(options: {
  prevActivePathRef: MutableRefObject<string | null>
  editorContentPathRef: EditorContentPathRef
}): string | null {
  const { prevActivePathRef, editorContentPathRef } = options
  const path = prevActivePathRef.current
  if (!path || editorContentPathRef.current !== path) return null
  return path
}


function previousContentForPath(options: {
  path: string
  tabs: Tab[]
  cache: Map<string, CachedTabState>
}): string | undefined {
  const { path, tabs, cache } = options
  return tabs.find(t => t.entry.path === path)?.content ?? cache.get(path)?.sourceContent
}


function serializedEditorChange(options: {
  editor: ReturnType<typeof useCreateBlockNote>
  path: string
  previousContent: string
  documentRootPath?: string
  blockSnapshot?: string
}): { blocks: CachedTabState['blocks'], content: string, blockSnapshot?: string } | null {
  const { editor, path, previousContent, documentRootPath } = options
  const blocks = editor.document
  try {
    const blockSnapshot = JSON.stringify(blocks)
    if (options.blockSnapshot !== undefined && blockSnapshot === options.blockSnapshot) return null
    return {
      blocks,
      blockSnapshot,
      content: serializeRichEditorDocumentToMarkdown({
        blocks,
        editor,
        filePath: path,
        tabContent: previousContent,
        documentRootPath,
      }),
    }
  } catch (error) {
    console.warn('[editor] Skipped editor change because BlockNote document could not be serialized:', error)
    return null
  }
}


export function useEditorChangeHandler(options: {
  editor: ReturnType<typeof useCreateBlockNote>
  tabsRef: MutableRefObject<Tab[]>
  onContentChangeRef: MutableRefObject<((path: string, content: string) => void) | undefined>
  prevActivePathRef: MutableRefObject<string | null>
  editorContentPathRef: EditorContentPathRef
  suppressChangeRef: MutableRefObject<boolean>
  tabCacheRef: MutableRefObject<Map<string, CachedTabState>>
  pendingLocalContentRef: MutableRefObject<PendingLocalContent | null>
  documentRootPathRef: MutableRefObject<string | undefined>
}) {
  const {
    editor,
    tabsRef,
    onContentChangeRef,
    prevActivePathRef,
    editorContentPathRef,
    suppressChangeRef,
    tabCacheRef,
    pendingLocalContentRef,
    documentRootPathRef,
  } = options

  const propagateEditorChange = useCallback(() => {
    const path = activeEditorChangePath({ prevActivePathRef, editorContentPathRef })
    if (!path) return

    const previousContent = previousContentForPath({
      path,
      tabs: tabsRef.current,
      cache: tabCacheRef.current,
    })
    if (previousContent === undefined) return

    const next = serializedEditorChange({
      editor,
      path,
      previousContent,
      documentRootPath: documentRootPathRef.current,
      blockSnapshot: editorContentPathRef.blockSnapshot?.current,
    })
    if (!next) return

    const blockSnapshotRef = editorContentPathRef.blockSnapshot
    if (blockSnapshotRef) blockSnapshotRef.current = next.blockSnapshot
    pendingLocalContentRef.current = { path, content: next.content }
    cacheResolvedEditorState(tabCacheRef.current, path, {
      blocks: next.blocks,
      scrollTop: readEditorScrollTop(),
      sourceContent: next.content,
    }, documentRootPathRef.current)
    onContentChangeRef.current?.(path, next.content)
  }, [editor, editorContentPathRef, onContentChangeRef, pendingLocalContentRef, prevActivePathRef, tabCacheRef, tabsRef, documentRootPathRef])

  return useDebouncedEditorChange({ onFlush: propagateEditorChange, suppressChangeRef })
}
