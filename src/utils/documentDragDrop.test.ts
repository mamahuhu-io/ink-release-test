import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearDraggedDocumentPath, DOCUMENT_DRAG_MIME_TYPE, readDraggedDocumentPath, writeDocumentDragData } from './documentDragDrop'

function dataTransferWithGetData(getData: (type: string) => unknown): DataTransfer {
  return { getData } as DataTransfer
}

describe('note drag/drop data', () => {
  afterEach(() => clearDraggedDocumentPath())

  it('writes the Ink note path and plain text drag payloads', () => {
    const setData = vi.fn()
    const dataTransfer = { setData } as unknown as DataTransfer

    writeDocumentDragData(dataTransfer, '/vault/notes/alpha.md')

    expect(dataTransfer.effectAllowed).toBe('move')
    expect(setData).toHaveBeenCalledWith(DOCUMENT_DRAG_MIME_TYPE, '/vault/notes/alpha.md')
    expect(setData).toHaveBeenCalledWith('text/plain', '/vault/notes/alpha.md')
  })

  it('trims valid dragged note paths', () => {
    const dataTransfer = dataTransferWithGetData(() => '  /vault/notes/alpha.md  ')

    expect(readDraggedDocumentPath(dataTransfer)).toBe('/vault/notes/alpha.md')
  })

  it('ignores null drag payloads without crashing', () => {
    const dataTransfer = dataTransferWithGetData(() => null)

    expect(readDraggedDocumentPath(dataTransfer)).toBeNull()
  })
})
