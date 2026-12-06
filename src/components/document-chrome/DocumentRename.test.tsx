import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { assert, describe, expect, it, vi } from 'vitest'
import { DocumentListRenameDialog } from '../document-list/DocumentListContextMenuView'
import { normalizeFileEntry } from '../../utils/fileIndexNormalization'

const entry = normalizeFileEntry({ path: '/docs/old.md', filename: 'old.md' })

describe('document rename confirmation', () => {
  it('keeps the proposed name after a rejected rename so the user can retry', async () => {
    const rename = vi.fn().mockResolvedValue(false), close = vi.fn()
    render(<DocumentListRenameDialog entry={entry} locale="en" onClose={close} onRename={rename} />)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'existing' } })
    const form = screen.getByRole('textbox').closest('form')
    assert.isNotNull(form, 'Document rename input must belong to a form')
    fireEvent.submit(form)
    await waitFor(() => expect(screen.getByRole('alert')).toBeVisible())
    expect(screen.getByRole('textbox')).toHaveValue('existing')
    expect(close).not.toHaveBeenCalled()
    rename.mockResolvedValue(true)
    const retryForm = screen.getByRole('textbox').closest('form')
    assert.isNotNull(retryForm, 'Document rename input must retain its form for retry')
    fireEvent.submit(retryForm)
    await waitFor(() => expect(close).toHaveBeenCalledOnce())
  })

  it('rejects names that would escape the containing directory', () => {
    const rename = vi.fn()
    render(<DocumentListRenameDialog entry={entry} locale="en" onClose={vi.fn()} onRename={rename} />)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '../other' } })
    const form = screen.getByRole('textbox').closest('form')
    assert.isNotNull(form, 'Document rename input must belong to a form')
    fireEvent.submit(form)
    expect(rename).not.toHaveBeenCalled()
  })
})
