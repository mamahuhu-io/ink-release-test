import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useDeepLinks } from './useDeepLinks'

const native = vi.hoisted(() => ({ getCurrent: vi.fn(), onOpenUrl: vi.fn() }))
vi.mock('../mock-tauri/index', () => ({ isTauri: () => true }))
vi.mock('@tauri-apps/plugin-deep-link', () => native)

describe('document URL separation', () => {
  it('leaves startup and live file URLs to the document queue while still processing Ink links', async () => {
    native.getCurrent.mockResolvedValue(['file:///docs/one.md'])
    let notify: (urls: string[]) => void = () => {}
    native.onOpenUrl.mockImplementation(async callback => { notify = callback; return vi.fn() })
    const setToastMessage = vi.fn()
    const onSelectDocument = vi.fn()
    renderHook(() => useDeepLinks({
      activeEntry: null, currentDocumentRootPath: '/docs', enabled: true, entries: [],
      isDocumentContentLoading: false, onSelectDocument, onSwitchDocumentRoot: vi.fn(),
      reloadDocumentRoot: vi.fn().mockResolvedValue([]), setToastMessage, documentRootListLoaded: true,
      documentRoots: [{ path: '/docs', label: 'Docs' }],
    }))
    await waitFor(() => expect(native.onOpenUrl).toHaveBeenCalled())
    await act(async () => { notify(['file:///other/two.md']) })
    expect(setToastMessage).not.toHaveBeenCalled()
    expect(onSelectDocument).not.toHaveBeenCalled()
    await act(async () => { notify(['ink://unknown/three.md', 'file:///other/four.md']) })
    await waitFor(() => expect(setToastMessage).toHaveBeenCalledOnce())
  })
})
