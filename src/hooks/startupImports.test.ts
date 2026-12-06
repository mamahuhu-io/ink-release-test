import { afterEach, describe, expect, it, vi } from 'vitest'

const imports = vi.hoisted(() => ({ editor: vi.fn(), mocks: vi.fn() }))

vi.mock('@blocknote/core', () => {
  imports.editor()
  return { createExtension: vi.fn() }
})
vi.mock('../mock-tauri/mock-handlers', () => {
  imports.mocks()
  return { mockHandlers: {}, addMockEntry: vi.fn(), updateMockContent: vi.fn(), trackMockChange: vi.fn() }
})

describe('startup imports', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('can check the native runtime without initializing browser fixtures', async () => {
    vi.stubGlobal('isTauri', true)
    const { isTauri } = await import('../mock-tauri/index')
    expect(isTauri()).toBe(true)
    expect(imports.mocks).not.toHaveBeenCalled()
  })

  it('can load title selection helpers without initializing BlockNote', async () => {
    await import('./editorTitleSelection')
    expect(imports.editor).not.toHaveBeenCalled()
  })
})
