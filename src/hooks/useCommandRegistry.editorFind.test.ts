import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useCommandRegistry } from './useCommandRegistry'

function makeConfig(overrides: Record<string, unknown> = {}) {
  return {
    activeDocumentModified: false,
    activeTabPath: '/vault/a.md',
    entries: [{ path: '/vault/a.md', title: 'A', fileKind: 'markdown' }],
    modifiedCount: 0,
    onArchiveDocument: vi.fn(),
    onCreateDocument: vi.fn(),
    onCreateDocumentOfType: vi.fn(),
    onDeleteDocument: vi.fn(),
    onFindInDocument: vi.fn(),
    onOpenSettings: vi.fn(),
    onQuickOpen: vi.fn(),
    onReplaceInDocument: vi.fn(),
    onSave: vi.fn(),
    onSelect: vi.fn(),
    onSetViewMode: vi.fn(),
    onToggleInspector: vi.fn(),
    onUnarchiveDocument: vi.fn(),
    onZoomIn: vi.fn(),
    onZoomOut: vi.fn(),
    onZoomReset: vi.fn(),
    zoomLevel: 100,
    ...overrides,
  }
}

describe('useCommandRegistry editor find commands', () => {
  it('exposes document find and replace commands', () => {
    const config = makeConfig()
    const { result } = renderHook(() => useCommandRegistry(config))

    const find = result.current.find((command) => command.id === "find-in-document")
    const replace = result.current.find((command) => command.id === "replace-in-document")

    expect(find).toMatchObject({
      enabled: true,
      group: "Document",
      label: 'Find',
      shortcut: 'Ctrl+F',
    })
    expect(replace).toMatchObject({
      enabled: true,
      group: "Document",
      label: 'Replace',
    })

    find?.execute()
    replace?.execute()
    expect(config.onFindInDocument).toHaveBeenCalledOnce()
    expect(config.onReplaceInDocument).toHaveBeenCalledOnce()
  })

  it('disables note find for binary files', () => {
    const config = makeConfig({
      activeTabPath: '/vault/photo.png',
      entries: [{ path: '/vault/photo.png', title: 'photo.png', fileKind: 'binary' }],
    })
    const { result } = renderHook(() => useCommandRegistry(config))

    expect(result.current.find((command) => command.id === "find-in-document")?.enabled).toBe(false)
    expect(result.current.find((command) => command.id === "replace-in-document")?.enabled).toBe(false)
  })

  it('disables note find until a note is active', () => {
    const config = makeConfig({ activeTabPath: null })
    const { result } = renderHook(() => useCommandRegistry(config))

    expect(result.current.find((command) => command.id === "find-in-document")?.enabled).toBe(false)
    expect(result.current.find((command) => command.id === "replace-in-document")?.enabled).toBe(false)
  })
})
