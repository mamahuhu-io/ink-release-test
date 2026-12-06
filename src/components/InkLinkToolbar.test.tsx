import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { openAttachment, editLink, deleteLink, toolbar } = vi.hoisted(() => ({
  openAttachment: vi.fn(),
  editLink: vi.fn((props: Record<string, unknown>) => {
    void props
    return null
  }),
  deleteLink: vi.fn((props: Record<string, unknown>) => {
    void props
    return null
  }),
  toolbar: vi.fn(),
}))

vi.mock('./editorAttachmentActions', () => ({
  openEditorAttachmentOrUrl: openAttachment,
}))

vi.mock('@blocknote/react', () => ({
  DeleteLinkButton: deleteLink,
  EditLinkButton: editLink,
  LinkToolbar: (props: { children?: ReactNode }) => {
    toolbar(props)
    return <div>{props.children}</div>
  },
  useComponentsContext: () => ({
    LinkToolbar: {
      Button: ({ label, onClick }: { label: string; onClick: () => void }) => (
        <button type="button" onClick={onClick}>{label}</button>
      ),
    },
  }),
  useDictionary: () => ({ link_toolbar: { open: { tooltip: 'Open link' } } }),
}))

import { InkLinkToolbar } from './InkLinkToolbar'

const range = { from: 1, to: 8 }

describe('InkLinkToolbar document root contract', () => {
  beforeEach(() => vi.clearAllMocks())

  it('forwards the current document root when opening a local attachment', () => {
    const url = 'asset://localhost/%2Fdocuments%2Fattachments%2Freport.pdf'
    render(<InkLinkToolbar url={url} text="Report" range={range} documentRootPath="/documents" />)

    fireEvent.click(screen.getByRole('button', { name: 'Open link' }))

    expect(openAttachment).toHaveBeenCalledExactlyOnceWith({
      url,
      documentRootPath: '/documents',
      source: 'link',
    })
  })

  it('preserves optional root handling for an external link', () => {
    const url = 'https://example.com/reference'
    render(<InkLinkToolbar url={url} text="Reference" range={range} />)

    fireEvent.click(screen.getByRole('button', { name: 'Open link' }))

    expect(openAttachment).toHaveBeenCalledExactlyOnceWith({
      url,
      documentRootPath: undefined,
      source: 'link',
    })
  })

  it('preserves editing and deletion callbacks without forwarding the root to BlockNote', () => {
    const setToolbarOpen = vi.fn()
    const setToolbarPositionFrozen = vi.fn()
    const url = 'https://example.com/reference'
    render(<InkLinkToolbar url={url} text="Reference" range={range} documentRootPath="/documents"
      setToolbarOpen={setToolbarOpen} setToolbarPositionFrozen={setToolbarPositionFrozen} />)

    expect(editLink.mock.calls.at(0)?.at(0)).toEqual({
      url,
      text: 'Reference',
      range,
      setToolbarOpen,
      setToolbarPositionFrozen,
    })
    expect(deleteLink.mock.calls.at(0)?.at(0)).toEqual({ range, setToolbarOpen })
    expect(toolbar.mock.calls.at(0)?.at(0)).not.toHaveProperty('documentRootPath')
  })
})
