import '../App.testSupport'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeAll, describe, expect, it } from 'vitest'
import App from '../App'
import { createSettings, mockCommandResults, mockEntries, registerAppTestSetup, render } from '../App.testSupport'
import { preloadEditor } from '../lib/editorModule'
import type { GitProviderStatus } from '../types'

registerAppTestSetup()
beforeAll(async () => { await preloadEditor() })

async function dispatchCommand(id: string) {
  expect(window.__inkTest?.dispatchBrowserMenuCommand).toBeTypeOf('function')
  await act(async () => { window.__inkTest?.dispatchBrowserMenuCommand?.(id) })
}

async function openDocuments() {
  render(<App />)
  await screen.findByRole('button', { name: 'test.md' })
}

describe('manual folder reload feedback', () => {
  it.each([
    { count: 0, message: 'Folder reloaded (0 entries)' },
    { count: 1, message: 'Folder reloaded (1 entry)' },
    { count: 2, message: 'Folder reloaded (2 entries)' },
  ])('reports $count returned entries in English', async ({ count, message }) => {
    mockCommandResults.get_settings = createSettings({ ui_language: 'en' })
    await openDocuments()
    mockCommandResults.list_document_files = mockEntries.slice(0, count)
    await dispatchCommand('folder-reload')
    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  it('uses the saved interface language', async () => {
    mockCommandResults.get_settings = createSettings({ ui_language: 'zh-CN' })
    await openDocuments()
    await dispatchCommand('folder-reload')
    expect(await screen.findByText('文件夹已重新加载（2 个条目）')).toBeInTheDocument()
  })

  it('uses the changed language on the next reload in the same window', async () => {
    mockCommandResults.get_settings = createSettings({ ui_language: 'en' })
    await openDocuments()
    await dispatchCommand('folder-reload')
    expect(await screen.findByText('Folder reloaded (2 entries)')).toBeInTheDocument()
    mockCommandResults.git_provider_status = {
      selected_provider: 'native',
      selected_wsl_distro: null,
      native: { provider: 'native', label: 'Native Git', available: true, version: '2.0', distro: null, path: null, message: '' },
      wsl_distributions: [],
    } satisfies GitProviderStatus
    await dispatchCommand('app-settings')
    fireEvent.keyDown(await screen.findByTestId('settings-ui-language'), { key: 'ArrowDown', code: 'ArrowDown' })
    fireEvent.click(await screen.findByRole('option', { name: 'Simplified Chinese' }))
    fireEvent.click(screen.getByTestId('settings-save'))
    await waitFor(() => { expect(screen.queryByTestId('settings-save')).not.toBeInTheDocument() })
    await dispatchCommand('folder-reload')
    expect(await screen.findByText('文件夹已重新加载（2 个条目）')).toBeInTheDocument()
  })
})
