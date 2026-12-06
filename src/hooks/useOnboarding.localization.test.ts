import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loadLocale, type AppLocale } from '../lib/i18n'
import { NativeFolderPickerBlockedError, pickFolder } from '../utils/folderPicker'
import { useOnboarding } from './useOnboarding'

const commands = vi.hoisted(() => vi.fn())
vi.mock('../mock-tauri/index', () => ({ isTauri: () => false, mockInvoke: commands }))
vi.mock('../utils/folderPicker', async (original) => ({
  ...await original<typeof import('../utils/folderPicker')>(), pickFolder: vi.fn(),
}))

async function setup(locale: AppLocale = 'zh-CN', registrationError?: Error) {
  await loadLocale(locale)
  const registerFolder = vi.fn(async () => { if (registrationError) throw registrationError })
  const hook = renderHook(({ language }) => useOnboarding('', { locale: language, registerFolder }), {
    initialProps: { language: locale },
  })
  await waitFor(() => expect(hook.result.current.state.status).toBe('welcome'))
  return hook
}

describe('onboarding folder language', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    commands.mockImplementation(async (command: string) => command === 'create_document_folder' ? '/documents/new' : false)
    vi.mocked(pickFolder).mockResolvedValue(null)
  })

  it('uses the selected language for both system picker titles', async () => {
    const { result } = await setup()
    await act(() => result.current.handleOpenFolder())
    expect(pickFolder).toHaveBeenLastCalledWith('打开文件夹')
    await act(() => result.current.handleCreateFolder())
    expect(pickFolder).toHaveBeenLastCalledWith('新建文件夹')
  })

  it('uses the new language after a settings change', async () => {
    const { result, rerender } = await setup('en')
    await act(() => result.current.handleOpenFolder())
    expect(pickFolder).toHaveBeenLastCalledWith('Open folder')
    await loadLocale('zh-CN')
    rerender({ language: 'zh-CN' })
    await act(() => result.current.handleOpenFolder())
    expect(pickFolder).toHaveBeenLastCalledWith('打开文件夹')
  })

  it('localizes folder selection failures and keeps their diagnostic detail', async () => {
    const { result } = await setup()
    vi.mocked(pickFolder).mockRejectedValue(new Error('picker unavailable'))
    await act(() => result.current.handleCreateFolder())
    expect(result.current.error).toBe('无法选择文件夹: picker unavailable')
    expect(result.current.state.status).toBe('welcome')
    expect(result.current.creating).toBe(false)
  })

  it('localizes open registration failure without dismissing welcome', async () => {
    const { result } = await setup('zh-CN', new Error('read only'))
    vi.mocked(pickFolder).mockResolvedValue('/documents')
    await act(() => result.current.handleOpenFolder())
    expect(result.current.error).toBe('无法打开文件夹: read only')
    expect(result.current.state.status).toBe('welcome')
  })

  it('localizes new folder registration failure and clears busy state', async () => {
    const { result } = await setup('zh-CN', new Error('disk full'))
    vi.mocked(pickFolder).mockResolvedValue('/documents/new')
    await act(() => result.current.handleCreateFolder())
    expect(result.current.error).toBe('无法登记新文件夹: disk full')
    expect(result.current.creating).toBe(false)
    expect(result.current.state.status).toBe('welcome')
  })

  it.each([new Error('permission denied'), 'permission denied'])(
    'localizes native create failures while preserving the cause (%s)', async (error) => {
      const { result } = await setup()
      vi.mocked(pickFolder).mockResolvedValue('/documents/new')
      commands.mockRejectedValue(error)
      await act(() => result.current.handleCreateFolder())
      expect(result.current.error).toBe('无法创建文件夹: permission denied')
      expect(result.current.creating).toBe(false)
      expect(result.current.state.status).toBe('welcome')
    },
  )

  it('localizes the native restart requirement', async () => {
    const { result } = await setup()
    vi.mocked(pickFolder).mockRejectedValue(new NativeFolderPickerBlockedError())
    await act(() => result.current.handleOpenFolder())
    expect(result.current.error).toBe('Ink 需要重启后，macOS 才能再次打开文件夹选择器。请重启以应用已下载的更新，然后重试。')
    expect(result.current.state.status).toBe('welcome')
  })
})
