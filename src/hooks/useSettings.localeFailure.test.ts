import { renderHook, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import * as i18n from '../lib/i18n'
import { useSettings } from './useSettings'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('../mock-tauri/index', () => ({ isTauri: () => true, mockInvoke: vi.fn() }))

it('retains persisted feature preferences if the language chunk fails to load', async () => {
  vi.spyOn(i18n, 'loadLocale').mockRejectedValueOnce(new Error('chunk unavailable'))
  vi.spyOn(globalThis.console, 'warn').mockImplementation(() => {})
  vi.mocked(invoke).mockResolvedValue({ ui_language: 'zh-CN', ai_features_enabled: false, git_enabled: false })
  const { result } = renderHook(() => useSettings())
  await waitFor(() => expect(result.current.loaded).toBe(true))
  expect(result.current.settings.ai_features_enabled).toBe(false)
  expect(result.current.settings.git_enabled).toBe(false)
})
