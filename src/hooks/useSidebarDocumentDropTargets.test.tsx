import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearDraggedDocumentPath, writeDocumentDragData } from '../utils/documentDragDrop'
import { useSidebarDocumentDropTargets } from './useSidebarDocumentDropTargets'

const DOCUMENT_PATH = '/vault/notes/alpha.md'

function dataTransfer(options?: { readable?: boolean }): DataTransfer {
  const values = new Map<string, string>()
  return {
    dropEffect: 'none',
    effectAllowed: 'uninitialized',
    getData: vi.fn((type: string) => (options?.readable === false ? '' : (values.get(type) ?? ''))),
    setData: vi.fn((type: string, value: string) => values.set(type, value)),
  } as unknown as DataTransfer
}

function beginDocumentDrag(): DataTransfer {
  const transfer = dataTransfer()
  writeDocumentDragData(transfer, DOCUMENT_PATH)
  return transfer
}

function DropTargets(options: {
  canDropType?: boolean
  canDropFolder?: boolean
  changeDocumentType: (filePath: string, type: string) => Promise<unknown>
  moveDocumentToFolder: (filePath: string, folderPath: string) => Promise<unknown>
}) {
  useSidebarDocumentDropTargets({
    canDropDocumentOnFolder: () => options.canDropFolder ?? true,
    moveDocumentToFolder: options.moveDocumentToFolder,
  })

  return (
    <div data-document-drop-type="Project" data-testid="type-target">
      <span data-testid="type-child">Project</span>
      <div data-document-drop-folder="archive" data-testid="folder-target">
        <span data-testid="folder-child">Archive</span>
      </div>
    </div>
  )
}

describe('useSidebarDocumentDropTargets', () => {
  afterEach(() => clearDraggedDocumentPath())

  it('highlights one valid target without flicker across its child content', () => {
    beginDocumentDrag()
    const changeDocumentType = vi.fn()
    const moveDocumentToFolder = vi.fn()
    const view = render(<DropTargets changeDocumentType={changeDocumentType} moveDocumentToFolder={moveDocumentToFolder} />)
    const lockedTransfer = dataTransfer({ readable: false })
    const target = screen.getByTestId('folder-target')
    const child = screen.getByTestId('folder-child')

    fireEvent.dragEnter(child, { dataTransfer: lockedTransfer })
    view.rerender(<DropTargets changeDocumentType={changeDocumentType} moveDocumentToFolder={moveDocumentToFolder} />)
    fireEvent.dragOver(child, { dataTransfer: lockedTransfer })
    fireEvent.dragLeave(child, {
      dataTransfer: lockedTransfer,
      relatedTarget: target,
    })

    expect(target).toHaveAttribute('data-document-drop-state', 'valid')
    expect(lockedTransfer.dropEffect).toBe('move')
  })

  it('runs only the closest destination mutation and clears hover state', async () => {
    const transfer = beginDocumentDrag()
    const changeDocumentType = vi.fn().mockResolvedValue('updated')
    const moveDocumentToFolder = vi.fn().mockResolvedValue('updated')
    render(<DropTargets changeDocumentType={changeDocumentType} moveDocumentToFolder={moveDocumentToFolder} />)
    const typeTarget = screen.getByTestId('type-target')
    const folderTarget = screen.getByTestId('folder-target')

    fireEvent.dragEnter(folderTarget, { dataTransfer: transfer })
    fireEvent.drop(screen.getByTestId('folder-child'), {
      dataTransfer: transfer,
    })

    await waitFor(() => expect(moveDocumentToFolder).toHaveBeenCalledWith(DOCUMENT_PATH, 'archive'))
    expect(changeDocumentType).not.toHaveBeenCalled()
    expect(typeTarget).not.toHaveAttribute('data-document-drop-state')
    expect(folderTarget).not.toHaveAttribute('data-document-drop-state')
  })

  it('does not highlight or mutate invalid and no-op destinations', () => {
    const transfer = beginDocumentDrag()
    const changeDocumentType = vi.fn()
    render(<DropTargets canDropFolder={false} changeDocumentType={changeDocumentType} moveDocumentToFolder={vi.fn()} />)
    const target = screen.getByTestId('folder-target')

    fireEvent.dragOver(target, { dataTransfer: transfer })
    fireEvent.drop(target, { dataTransfer: transfer })

    expect(target).not.toHaveAttribute('data-document-drop-state')
    expect(transfer.dropEffect).toBe('none')
    expect(changeDocumentType).not.toHaveBeenCalled()
  })

  it('clears the active highlight when the drag is cancelled', () => {
    const transfer = beginDocumentDrag()
    render(<DropTargets changeDocumentType={vi.fn()} moveDocumentToFolder={vi.fn()} />)
    const target = screen.getByTestId('folder-target')

    fireEvent.dragEnter(target, { dataTransfer: transfer })
    expect(target).toHaveAttribute('data-document-drop-state', 'valid')

    fireEvent.dragEnd(document, { dataTransfer: transfer })
    expect(target).not.toHaveAttribute('data-document-drop-state')
  })
})
