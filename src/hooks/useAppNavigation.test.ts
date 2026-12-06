import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useAppNavigation } from './useAppNavigation'
import type { FileEntry } from '../types'

function makeEntry(path: string): FileEntry {
  return { path, filename: path.split('/').pop() ?? '', title: path, isA: null, aliases: [] } as FileEntry
}

describe('useAppNavigation', () => {
  let onSelectDocument: ReturnType<typeof vi.fn>

  beforeEach(() => {
    onSelectDocument = vi.fn()
  })

  function renderNav(overrides: {
    entries?: FileEntry[]
    activeTabPath?: string | null
  } = {}) {
    const entries = overrides.entries ?? [makeEntry('/a.md'), makeEntry('/b.md'), makeEntry('/c.md')]
    const activeTabPath = overrides.activeTabPath ?? null
    return renderHook(() =>
      useAppNavigation({ entries, activeTabPath, onSelectDocument }),
    )
  }

  function renderAfterNavigatingToSecondEntry() {
    const entries = [makeEntry('/a.md'), makeEntry('/b.md')]
    const hook = renderHook(
      ({ activeTabPath }) =>
        useAppNavigation({ entries, activeTabPath, onSelectDocument }),
      { initialProps: { activeTabPath: '/a.md' as string | null } },
    )

    hook.rerender({ activeTabPath: '/b.md' })
    return { entries, ...hook }
  }

  // --- entriesByPath ---

  describe('entriesByPath', () => {
    it('builds a Map from entries for O(1) lookup', () => {
      const entries = [makeEntry('/a.md'), makeEntry('/b.md')]
      const { result } = renderNav({ entries })
      expect(result.current.entriesByPath.get('/a.md')).toBe(entries[0])
      expect(result.current.entriesByPath.get('/b.md')).toBe(entries[1])
      expect(result.current.entriesByPath.get('/missing.md')).toBeUndefined()
    })
  })

  // --- canGoBack / canGoForward initial state ---

  describe('initial state', () => {
    it('starts with canGoBack=false and canGoForward=false', () => {
      const { result } = renderNav()
      expect(result.current.canGoBack).toBe(false)
      expect(result.current.canGoForward).toBe(false)
    })
  })

  // --- navigation history integration ---

  describe('navigation via activeTabPath changes', () => {
    it('pushes to history when activeTabPath changes, enabling goBack', () => {
      const entries = [makeEntry('/a.md'), makeEntry('/b.md')]

      const { result, rerender } = renderHook(
        ({ activeTabPath }) =>
          useAppNavigation({ entries, activeTabPath, onSelectDocument }),
        { initialProps: { activeTabPath: '/a.md' as string | null } },
      )

      // Navigate to /b.md
      rerender({ activeTabPath: '/b.md' })

      expect(result.current.canGoBack).toBe(true)
      expect(result.current.canGoForward).toBe(false)
    })

    it('handleGoBack calls onSelectNote with the previous entry', () => {
      const { entries, result } = renderAfterNavigatingToSecondEntry()

      act(() => { result.current.handleGoBack() })

      expect(onSelectDocument).toHaveBeenCalledWith(entries[0])
    })

    it('handleGoForward works after going back', () => {
      const { entries, result } = renderAfterNavigatingToSecondEntry()
      act(() => { result.current.handleGoBack() })

      expect(result.current.canGoForward).toBe(true)
      act(() => { result.current.handleGoForward() })

      expect(onSelectDocument).toHaveBeenCalledWith(entries[1])
    })
  })
})
