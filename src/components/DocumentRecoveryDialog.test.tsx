import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { DocumentRecoveryDialog } from './DocumentRecoveryDialog'
import { listDocumentDrafts, saveDocumentDraft } from '../utils/documentDrafts'

beforeEach(() => localStorage.clear())

it('offers recovery copies and retains drafts when creation fails', async () => {
  saveDocumentDraft('/docs/a.md', 'unsaved')
  const recover = vi.fn().mockRejectedValue(new Error('Read-only folder'))
  render(<DocumentRecoveryDialog roots={['/docs']} ready locale="en" read={async () => 'original'} recover={recover} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Recover copies' }))
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Read-only folder'))
  expect(listDocumentDrafts(['/docs'])).toHaveLength(1)
})

it('does not offer a draft already persisted before the interruption', async () => {
  saveDocumentDraft('/docs/a.md', 'saved')
  render(<DocumentRecoveryDialog roots={['/docs']} ready locale="en" read={async () => 'saved'} recover={vi.fn()} />)
  await waitFor(() => expect(listDocumentDrafts(['/docs'])).toEqual([]))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})
