import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CustomThemeSettings } from './CustomThemeSettings'
import { createTranslator } from '../lib/i18n'
import { refreshThemes, selectTheme } from '../lib/themes/themeRuntime'
vi.mock('../mock-tauri/index', () => ({ isTauri: () => false }))
vi.mock('../lib/telemetry', () => ({ trackEvent: vi.fn() }))

beforeEach(async () => { globalThis.localStorage.clear(); await refreshThemes() })

describe('custom theme settings', () => {
  it('restores default theme through the visible reset button', async () => {
    await selectTheme('ink-paper')
    render(<CustomThemeSettings t={createTranslator('en')} />)
    fireEvent.click(screen.getByRole('button', { name: 'Restore default theme' }))
    await waitFor(() => expect(globalThis.document.documentElement).toHaveAttribute('data-ink-theme', 'default'))
  })
  it('rejects invalid imports without changing the selected theme', async () => {
    render(<CustomThemeSettings t={createTranslator('en')} />)
    const file = new File(['{}'], 'invalid.json', { type: 'application/json' })
    Object.defineProperty(file, 'text', { value: async () => '{}' })
    fireEvent.change(screen.getByTestId('theme-import-file'), { target: { files: [file] } })
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Invalid theme'))
    expect(globalThis.document.documentElement).toHaveAttribute('data-ink-theme', 'default')
  })
})
