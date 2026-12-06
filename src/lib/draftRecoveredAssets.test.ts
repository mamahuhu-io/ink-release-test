import { beforeEach, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import { prepareRecoveredDraftSource } from './draftRecoveredAssets'
vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('../mock-tauri/index', () => ({ isTauri: () => true }))
beforeEach(() => vi.resetAllMocks())
it('rewrites only owned live resource destinations after native recovery export', async () => {
  vi.mocked(invoke).mockResolvedValue([{ from: 'asset://own', to: 'attachments/copy.png' }])
  const content = '![own](asset://own)\n`![example](asset://own)`'
  expect(await prepareRecoveredDraftSource('/docs/original.md', '/docs/recovered.md', content)).toBe('![own](attachments/copy.png)\n`![example](asset://own)`')
  expect(invoke).toHaveBeenCalledWith('recover_document_draft_assets', { original: '/docs/original.md', destination: '/docs/recovered.md', urls: ['asset://own'] })
})
it('keeps source and fails recovery when private asset export fails', async () => {
  vi.mocked(invoke).mockRejectedValue(new Error('read only'))
  await expect(prepareRecoveredDraftSource('/docs/original.md', '/docs/recovered.md', '![own](asset://own)')).rejects.toThrow('read only')
})
it('leaves ordinary relative attachments and inline data untouched without IPC', async () => {
  const source = '![image](attachments/p.png)'
  expect(await prepareRecoveredDraftSource('/docs/a.md', '/docs/b.md', source)).toBe(source)
  expect(invoke).not.toHaveBeenCalled()
})

it('recovers legacy raw private paths with spaces but preserves examples and YAML', async () => {
  const path = '/Users/test/Library/Application Support/ink/document-drafts/v1/owned/attachments/image.png'
  vi.mocked(invoke).mockResolvedValue([{ from: path, to: 'attachments/recovered.png' }])
  const example = `![image](${path})`
  const source = `---\nexample: ${example}\n---\n${example}\n\n\`${example}\`\n\n\`\`\`md\n${example}\n\`\`\`\n`
  const expected = source.replace(`---\n${example}`, '---\n![image](attachments/recovered.png)')
  expect(await prepareRecoveredDraftSource('/docs/a.md', '/docs/b.md', source)).toBe(expected)
  expect(invoke).toHaveBeenCalledWith('recover_document_draft_assets', { original: '/docs/a.md', destination: '/docs/b.md', urls: [path] })
})
