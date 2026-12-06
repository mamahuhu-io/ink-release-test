import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useTabManagement, clearPrefetchCache } from './useTabManagement'
import { normalizeFileEntry } from '../utils/fileIndexNormalization'

const invoke = vi.hoisted(() => vi.fn(async () => '# Loaded from disk'))
vi.mock('@tauri-apps/api/core', () => ({ invoke }))
vi.mock('../mock-tauri/index', () => ({ isTauri: () => true, mockInvoke: vi.fn() }))
const entry = (name: string) => normalizeFileEntry({ path: `/docs/${name}.md`, filename: `${name}.md` })

describe('deferred document tabs', () => {
  beforeEach(() => { invoke.mockClear(); clearPrefetchCache() })

  it('restores references without reading or selecting background documents', async () => {
    const { result } = renderHook(() => useTabManagement({ retainOpenTabs: true }))
    await act(async () => { await result.current.openTabWithContent(entry('active'), '# Active buffer') })
    act(() => { result.current.restoreTabEntries([entry('background'), entry('active')]) })
    expect(invoke).not.toHaveBeenCalled()
    expect(result.current.activeTabPath).toBe('/docs/active.md')
    expect(result.current.tabs.map(tab => tab.entry.path)).toEqual(['/docs/background.md', '/docs/active.md'])
    expect(result.current.tabs[1].content).toBe('# Active buffer')
    await act(async () => { await result.current.handleSwitchTab('/docs/background.md') })
    expect(result.current.tabs[0].content).toBe('# Loaded from disk')
    expect(result.current.tabs[0].pendingContent).toBeUndefined()
  })

  it('loads a deferred neighbor when closing the active document', async () => {
    const { result } = renderHook(() => useTabManagement({ retainOpenTabs: true }))
    await act(async () => { await result.current.openTabWithContent(entry('active'), '# Active') })
    act(() => { result.current.restoreTabEntries([entry('active'), entry('background')]) })
    await act(async () => { await result.current.handleCloseTab('/docs/active.md') })
    await waitFor(() => expect(result.current.tabs[0].content).toBe('# Loaded from disk'))
    expect(result.current.activeTabPath).toBe('/docs/background.md')
  })
})
