import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FileEntry } from '../types'
import { DraftBuffer } from './draftBuffer'
import { draftBackend } from './draftBackend'
import { firstSaveDraft } from './draftFirstSave'

vi.mock('./draftBackend', () => ({ draftBackend: { hint: vi.fn(), prepare: vi.fn(), export: vi.fn(), commit: vi.fn(), finish: vi.fn(), stage: vi.fn() } }))
const entry = { path: '/docs/saved.md', filename: 'saved.md' } as FileEntry
function setup() {
  const buffer = new DraftBuffer({ id: crypto.randomUUID(), revision: 1, source: { content: 'initial', suggestedName: null, suggestedDirectory: null } })
  buffer.edit('captured')
  return { buffer, capture: vi.fn(), report: vi.fn(), pick: vi.fn().mockResolvedValue(entry.path), confirm: vi.fn().mockResolvedValue(true) }
}
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(draftBackend.hint).mockResolvedValue(null)
  vi.mocked(draftBackend.prepare).mockResolvedValue({ path: entry.path, token: 'token', replace: false })
  vi.mocked(draftBackend.export).mockResolvedValue([])
  vi.mocked(draftBackend.finish).mockResolvedValue(entry)
})
describe('first draft save', () => {
  it('stages data resources in angle and reference destinations before publishing portable Markdown', async () => {
    const options = setup()
    const picture = 'data:image/png;base64,iVBORw0KGgo='
    const pdf = 'data:application/pdf;base64,JVBERi0xLjQ='
    const original = `![p](<${picture}>)\n\n[Manual][pdf]\n\n[pdf]: <${pdf}> "Download"`
    options.buffer.edit(original)
    vi.mocked(draftBackend.stage).mockResolvedValueOnce('asset://picture').mockResolvedValueOnce('asset://manual')
    vi.mocked(draftBackend.export).mockResolvedValue([{ from: 'asset://picture', to: 'attachments/p.png' }, { from: 'asset://manual', to: 'attachments/manual.pdf' }])
    await firstSaveDraft(options)
    expect(draftBackend.stage).toHaveBeenCalledWith(options.buffer.document.id, picture)
    expect(draftBackend.stage).toHaveBeenCalledWith(options.buffer.document.id, pdf)
    expect(draftBackend.export).toHaveBeenCalledWith(options.buffer.document.id, ['asset://picture', 'asset://manual'])
    const htmlLikeMarkdownFixtures = [
      '![p](<attachments/p.png>)\n\n[Manual][pdf]\n\n[pdf]: <attachments/manual.pdf> "Download"',
      '![p](<asset://picture>)\n\n[Manual][pdf]\n\n[pdf]: <asset://manual> "Download"',
    ]
    expect(draftBackend.commit).toHaveBeenCalledWith(options.buffer.document.id, expect.anything(), 1,
      htmlLikeMarkdownFixtures.at(0), htmlLikeMarkdownFixtures.at(1))
  })
  it('canceling the picker leaves the draft and source untouched', async () => {
    const options = setup(); options.pick.mockResolvedValue(null)
    expect(await firstSaveDraft(options)).toBeNull()
    expect(options.buffer.document.kind).toBe('draft')
    expect(options.buffer.document.content).toBe('captured')
    expect(draftBackend.prepare).not.toHaveBeenCalled()
    expect(draftBackend.commit).not.toHaveBeenCalled()
  })
  it('requires explicit replacement confirmation before exporting or writing', async () => {
    const options = setup(); options.confirm.mockResolvedValue(false)
    vi.mocked(draftBackend.prepare).mockResolvedValue({ path: entry.path, token: 'token', replace: true })
    expect(await firstSaveDraft(options)).toBeNull()
    expect(options.confirm).toHaveBeenCalledWith(entry.path)
    expect(draftBackend.export).not.toHaveBeenCalled()
    expect(options.buffer.document.kind).toBe('draft')
  })
  it('keeps the latest pending draft when publishing fails', async () => {
    const options = setup()
    vi.mocked(draftBackend.commit).mockRejectedValue(new Error('disk full'))
    await expect(firstSaveDraft(options)).rejects.toThrow('disk full')
    expect(draftBackend.finish).not.toHaveBeenCalled()
    expect(options.buffer.document.kind).toBe('draft')
    expect(options.buffer.pending).toBe(true)
    expect(options.buffer.document.content).toBe('captured')
  })
  it('binds the same identity and preserves input entered during native publication', async () => {
    const options = setup(); const id = options.buffer.document.id
    vi.mocked(draftBackend.commit).mockImplementation(async () => { options.buffer.edit('newer during write') })
    vi.mocked(draftBackend.finish).mockImplementation(async () => { options.buffer.edit('newer during finish'); return entry })
    expect(await firstSaveDraft(options)).toEqual(entry)
    expect(draftBackend.commit).toHaveBeenCalledWith(id, expect.anything(), 1, 'captured', 'captured')
    expect(options.buffer.document).toMatchObject({ id, kind: 'file', content: 'newer during finish' })
    expect(options.buffer.pending).toBe(true)
  })
  it('exports staged resource links while preserving examples and newer edits', async () => {
    const options = setup(); options.buffer.edit('![p](asset://owned)\n`![example](asset://owned)`')
    vi.mocked(draftBackend.export).mockResolvedValue([{ from: 'asset://owned', to: 'attachments/p.png' }])
    await firstSaveDraft(options)
    expect(draftBackend.commit).toHaveBeenCalledWith(expect.anything(), expect.anything(), 1, '![p](attachments/p.png)\n`![example](asset://owned)`', '![p](asset://owned)\n`![example](asset://owned)`')
    expect(options.buffer.document.content).toContain('![p](attachments/p.png)')
    expect(options.buffer.pending).toBe(false)
  })
  it('retains inline source and draft ownership if private attachment staging fails', async () => {
    const options = setup(); const content = '![p](data:image/png;base64,iVBORw0KGgo=)'
    options.buffer.edit(content)
    vi.mocked(draftBackend.stage).mockRejectedValue(new Error('disk full'))
    await expect(firstSaveDraft(options)).rejects.toThrow('DRAFT_ATTACHMENT_STAGE_FAILED')
    expect(options.buffer.document).toMatchObject({ kind: 'draft', content })
    expect(draftBackend.commit).not.toHaveBeenCalled()
  })

  it.each([false, true])('settles an in-flight backup before publishing the latest source (failed: %s)', async failed => {
    const options = setup()
    let finishBackup!: () => void
    let failBackup!: (error: Error) => void
    const pending = new Promise<void>((resolve, reject) => { finishBackup = resolve; failBackup = reject })
    const backup = options.buffer.flush(async (revision, source) => {
      await pending
      return { id: options.buffer.document.id, revision: revision + 1, source }
    })
    const settled = backup.catch(error => error)
    const save = firstSaveDraft(options)
    await vi.waitFor(() => expect(draftBackend.prepare).toHaveBeenCalled())
    expect(draftBackend.commit).not.toHaveBeenCalled()
    options.buffer.edit('edited while backup was running')
    const error = new Error('backup unavailable')
    if (failed) failBackup(error)
    else finishBackup()
    await settled
    expect(await save).toEqual(entry)
    expect(draftBackend.commit).toHaveBeenCalledWith(expect.anything(), expect.anything(), failed ? 1 : 2, 'edited while backup was running', 'edited while backup was running')
    expect(options.report.mock.calls).toEqual(failed ? [[error]] : [])
    expect(options.buffer.document).toMatchObject({ kind: 'file', content: 'edited while backup was running' })
    expect(options.buffer.pending).toBe(false)
  })

})
