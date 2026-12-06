import { useState } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DocumentList } from './DocumentList'
import {
  allSelection,
  makeIndexedEntry,
  mockEntries,
} from '../test-utils/documentListTestUtils'
import type { DocumentNavigationSelection, FileEntry } from '../types'
import * as tabManagement from '../hooks/useTabManagement'
import { isMac } from '../utils/platform'

function DocumentListKeyboardHarness({
  entries = mockEntries,
  initialSelectedDocument = null,
  onOpen,
  selectedDocumentOverride,
  selection = allSelection,
}: {
  entries?: FileEntry[]
  initialSelectedDocument?: FileEntry | null
  onOpen: (entry: FileEntry) => void
  selectedDocumentOverride?: FileEntry
  selection?: DocumentNavigationSelection
}) {
  const [selectedDocument, setSelectedDocument] = useState<FileEntry | null>(initialSelectedDocument)
  const visibleSelectedDocument = selectedDocumentOverride ?? selectedDocument

  const handleOpen = (entry: FileEntry) => {
    setSelectedDocument(entry)
    onOpen(entry)
  }

  return (
    <DocumentList
      entries={entries}
      selection={selection}
      selectedDocument={visibleSelectedDocument}
      onSelectDocument={handleOpen}
      onReplaceActiveTab={handleOpen}
      onCreateDocument={() => {}}
    />
  )
}

describe('DocumentList keyboard activation', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('focuses the list on click and continues arrow navigation from the clicked note', async () => {
    const onOpen = vi.fn()
    render(<DocumentListKeyboardHarness onOpen={onOpen} />)

    fireEvent.click(screen.getByText('Facebook Ads Strategy'))

    const container = screen.getByTestId("document-list-container")
    await waitFor(() => {
      expect(document.activeElement).toBe(container)
      expect(
        container.querySelector('[data-highlighted="true"]')?.getAttribute("data-document-path"),
      ).toBe(mockEntries[1].path)
    })

    fireEvent.keyDown(container, { key: 'ArrowDown' })

    await waitFor(() => {
      expect(onOpen).toHaveBeenNthCalledWith(1, mockEntries[1])
      expect(onOpen).toHaveBeenNthCalledWith(2, mockEntries[2])
    })
  })

  it('navigates from global arrow keys when the editor is not focused', async () => {
    const onOpen = vi.fn()
    render(
      <>
        <button type="button">Outside</button>
        <DocumentListKeyboardHarness onOpen={onOpen} />
      </>,
    )

    screen.getByText('Outside').focus()
    fireEvent.keyDown(window, { key: 'ArrowDown' })

    await waitFor(() => {
      expect(onOpen).toHaveBeenCalledWith(mockEntries[0])
    })
  })

  it('opens the highlighted document with the platform primary modifier and Enter', async () => {
    const onOpen = vi.fn()
    render(
      <DocumentListKeyboardHarness
        onOpen={onOpen}
        entries={[makeIndexedEntry(0), makeIndexedEntry(1), makeIndexedEntry(2)]}
      />,
    )

    const container = screen.getByTestId("document-list-container")
    fireEvent.keyDown(container, { key: 'ArrowDown' })
    fireEvent.keyDown(container, { key: 'ArrowDown' })
    fireEvent.keyDown(container, { key: 'Enter', ...(isMac() ? { metaKey: true } : { ctrlKey: true }) })

    await waitFor(() => {
      expect(onOpen).toHaveBeenLastCalledWith(makeIndexedEntry(1))
    })
  })

  it('prefetches note content on hover so click opens can use the warm path', () => {
    const prefetchSpy = vi.spyOn(tabManagement, "prefetchDocumentContent").mockImplementation(() => {})
    render(<DocumentListKeyboardHarness onOpen={vi.fn()} />)

    const documentRow = screen.getByText('Facebook Ads Strategy').closest("[data-document-path]")
    expect(documentRow).not.toBeNull()

    if (!documentRow) throw new Error('Expected document row')
    fireEvent.mouseEnter(documentRow)

    expect(prefetchSpy).toHaveBeenCalledWith(mockEntries[1])
  })

  it('keeps repeated large-note navigation broad for raw prefetch but narrow for parsed warmup', async () => {
    vi.useFakeTimers()
    try {
      const largeEntries = Array.from({ length: 20 }, (_, index) => makeIndexedEntry(index, {
        fileSize: 40 * 1024,
      }))
      const onOpen = vi.fn()
      const prefetchSpy = vi.spyOn(tabManagement, "prefetchDocumentContent").mockImplementation(() => {})
      const { rerender } = render(
        <DocumentListKeyboardHarness
          entries={largeEntries}
          onOpen={onOpen}
          selectedDocumentOverride={largeEntries[8]}
        />,
      )

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1_500)
      })

      expect(prefetchSpy).toHaveBeenCalledTimes(6)
      expect(prefetchSpy.mock.calls[0][1]).toEqual({ parsedBlockPreload: true })
      for (const call of prefetchSpy.mock.calls.slice(1)) {
        expect(call[1]).toEqual({ parsedBlockPreload: false })
      }

      prefetchSpy.mockClear()
      rerender(
        <DocumentListKeyboardHarness
          entries={largeEntries}
          onOpen={onOpen}
          selectedDocumentOverride={largeEntries[9]}
        />,
      )

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1_500)
      })

      expect(prefetchSpy).toHaveBeenCalledTimes(6)
      expect(prefetchSpy.mock.calls[0][1]).toEqual({ parsedBlockPreload: true })
      for (const call of prefetchSpy.mock.calls.slice(1)) {
        expect(call[1]).toEqual({ parsedBlockPreload: false })
      }
    } finally {
      vi.useRealTimers()
    }
  })
})
