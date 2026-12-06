import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { CustomThemeSettings } from './CustomThemeSettings'
import { createTranslator } from '../lib/i18n'
import { refreshThemes } from '../lib/themes/themeRuntime'

const { invoke, openPath } = vi.hoisted(() => ({ invoke: vi.fn(), openPath: vi.fn() }))
vi.mock('@tauri-apps/api/core', () => ({ invoke }))
vi.mock('@tauri-apps/plugin-opener', () => ({ openPath }))
vi.mock('../mock-tauri/index', () => ({ isTauri: () => true }))
vi.mock('../lib/telemetry', () => ({ trackEvent: vi.fn() }))
vi.mock('../lib/themes/themeSync', () => ({ startThemeSync: () => () => {} }))

beforeEach(async () => {
  invoke.mockReset()
  openPath.mockReset()
  invoke.mockImplementation(async (command: string) => {
    if (command === 'get_theme_library') return { selected: 'default', documents: [], rejected: 0 }
    if (command === 'get_theme_directory') return '/example/themes'
  })
  await refreshThemes()
})

it('opens the managed theme directory through the native command without frontend path access', async () => {
  render(<CustomThemeSettings t={createTranslator('en')} />)
  fireEvent.click(screen.getByRole('button', { name: 'Open theme folder' }))
  await waitFor(() => expect(invoke).toHaveBeenCalledWith('open_theme_directory'))
  expect(openPath).not.toHaveBeenCalled()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('reports a native directory opening failure', async () => {
  invoke.mockRejectedValueOnce(new Error('Unable to open directory'))
  render(<CustomThemeSettings t={createTranslator('en')} />)
  fireEvent.click(screen.getByRole('button', { name: 'Open theme folder' }))
  await waitFor(() => expect(screen.getByRole('alert')).toBeVisible())
})
