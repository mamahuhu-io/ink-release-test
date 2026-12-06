import { useEffect, useRef } from 'react'
import type { FileEntry } from '../types'

interface KeyboardNavigationOptions {
  activeTabPath: string | null
  visibleDocumentsRef: React.RefObject<FileEntry[]>
  onReplaceActiveTab: (entry: FileEntry) => void
  onSelectDocument: (entry: FileEntry) => void
}

function navigateDocument(
  visibleDocumentsRef: React.RefObject<FileEntry[]>,
  activeTabPathRef: React.RefObject<string | null>,
  onReplace: React.RefObject<(entry: FileEntry) => void>,
  onSelect: React.RefObject<(entry: FileEntry) => void>,
  direction: 1 | -1,
) {
  const documentEntries = visibleDocumentsRef.current
  if (documentEntries.length === 0) return

  const currentPath = activeTabPathRef.current
  const currentIndex = documentEntries.findIndex((n) => n.path === currentPath)

  const nextIndex = currentIndex === -1
    ? (direction === 1 ? 0 : documentEntries.length - 1)
    : currentIndex + direction

  // Clamp to list bounds — don't wrap around
  if (nextIndex < 0 || nextIndex >= documentEntries.length) return

  const nextDocument = documentEntries.at(nextIndex)
  if (!nextDocument) return
  if (currentPath) {
    onReplace.current(nextDocument)
  } else {
    onSelect.current(nextDocument)
  }
}

function documentNavigationDirection(event: KeyboardEvent): 1 | -1 | null {
  if (!event.altKey || event.shiftKey) return null
  if (event.key === 'ArrowDown') return 1
  if (event.key === 'ArrowUp') return -1
  return null
}

function useLatestRef<T>(value: T): React.RefObject<T> {
  const ref = useRef(value)
  useEffect(() => { ref.current = value })
  return ref
}

export function useKeyboardNavigation({
  activeTabPath, visibleDocumentsRef,
  onReplaceActiveTab, onSelectDocument,
}: KeyboardNavigationOptions) {
  const activeTabPathRef = useLatestRef(activeTabPath)
  const onReplaceRef = useLatestRef(onReplaceActiveTab)
  const onSelectDocumentRef = useLatestRef(onSelectDocument)

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey
      if (!mod) return
      // Cmd+Alt+ArrowUp/Down: navigate notes in the current list
      const direction = documentNavigationDirection(e)
      if (direction === null) return
      e.preventDefault()
      navigateDocument(visibleDocumentsRef, activeTabPathRef, onReplaceRef, onSelectDocumentRef, direction)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [activeTabPathRef, visibleDocumentsRef, onReplaceRef, onSelectDocumentRef])
}
