import { act, renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useDocumentWidthMode } from './useDocumentWidthMode'
import { normalizeFileEntry } from '../utils/fileIndexNormalization'

vi.mock('../mock-tauri/index', () => ({ isTauri: () => false, mockInvoke: vi.fn(async () => '---\nauthor: Alice\n---\n# Text') }))
vi.mock('../lib/telemetry', () => ({ trackEvent: vi.fn() }))

it('keeps document width outside Markdown even when user frontmatter exists', async () => {
  const { result } = renderHook(() => useDocumentWidthMode({
    tabs: [{ entry: normalizeFileEntry({ path: '/docs/a.md', filename: 'a.md' }), content: '---\nauthor: Alice\n---\n# Text' }],
    activeTabPath: '/docs/a.md', settings: {}, saveSettings: vi.fn(),
  }))
  await act(async () => { await result.current.setDocumentWidth('wide') })
  expect(result.current.documentWidth).toBe('wide')
  expect(result.current.activeTab?.content).toBe('---\nauthor: Alice\n---\n# Text')
})
