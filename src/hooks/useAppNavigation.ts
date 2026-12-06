import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useNavigationHistory } from './useNavigationHistory'
import { useNavigationGestures } from './useNavigationGestures'
import type { FileEntry } from '../types'

interface UseAppNavigationParams {
  entries: FileEntry[]
  activeTabPath: string | null
  onSelectDocument: (entry: FileEntry) => void
}

/**
 * Encapsulates browser-style back/forward navigation for the app:
 * - Navigation history (push on document change, back/forward traversal)
 * - Mouse button & trackpad gesture bindings
 * - O(1) path->entry lookup map
 */
export function useAppNavigation({
  entries,
  activeTabPath,
  onSelectDocument,
}: UseAppNavigationParams) {
  const navHistory = useNavigationHistory()
  const { push } = navHistory

  // Push to navigation history whenever the active document changes (user-initiated)
  const navFromHistoryRef = useRef(false)
  useEffect(() => {
    if (activeTabPath && !navFromHistoryRef.current) {
      push(activeTabPath)
    }
    navFromHistoryRef.current = false
  }, [activeTabPath, push])

  const isEntryExists = useCallback(
    (path: string) => entries.some(e => e.path === path),
    [entries],
  )

  const handleGoBack = useCallback(() => {
    const target = navHistory.goBack(isEntryExists)
    if (target) {
      navFromHistoryRef.current = true
      const entry = entries.find(e => e.path === target)
      if (entry) onSelectDocument(entry)
    }
  }, [navHistory, isEntryExists, entries, onSelectDocument])

  const handleGoForward = useCallback(() => {
    const target = navHistory.goForward(isEntryExists)
    if (target) {
      navFromHistoryRef.current = true
      const entry = entries.find(e => e.path === target)
      if (entry) onSelectDocument(entry)
    }
  }, [navHistory, isEntryExists, entries, onSelectDocument])

  useNavigationGestures({ onGoBack: handleGoBack, onGoForward: handleGoForward })

  // O(1) path lookup map — rebuilt only when entries change
  const entriesByPath = useMemo(() => {
    const map = new Map<string, FileEntry>()
    for (const e of entries) map.set(e.path, e)
    return map
  }, [entries])

  return {
    handleGoBack,
    handleGoForward,
    canGoBack: navHistory.canGoBack,
    canGoForward: navHistory.canGoForward,
    entriesByPath,
  }
}
