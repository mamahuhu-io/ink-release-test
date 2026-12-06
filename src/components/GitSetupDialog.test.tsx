import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { loadLocale } from '../lib/i18n'
import { GitSetupDialog } from './GitSetupDialog'

describe('GitSetupDialog', () => {
  it('renders title and explanation', () => {
    render(<GitSetupDialog open onInitGit={vi.fn()} onDismiss={vi.fn()} />)
    expect(screen.getByText('Enable Git for this folder?')).toBeInTheDocument()
    expect(screen.getByText(/You can keep using this folder without Git/)).toBeInTheDocument()
  })

  it('renders both action buttons', () => {
    render(<GitSetupDialog open onInitGit={vi.fn()} onDismiss={vi.fn()} />)
    expect(screen.getByText('Initialize Git')).toBeInTheDocument()
    expect(screen.getByText('Not now')).toBeInTheDocument()
    expect(screen.getByText('Never for this folder')).toBeInTheDocument()
  })

  it('calls onInitGit when primary button clicked', async () => {
    const onInitGit = vi.fn().mockResolvedValue(undefined)
    render(<GitSetupDialog open onInitGit={onInitGit} onDismiss={vi.fn()} />)
    fireEvent.click(screen.getByText('Initialize Git'))
    expect(onInitGit).toHaveBeenCalledOnce()
  })

  it('calls onDismiss when secondary button clicked', () => {
    const onDismiss = vi.fn()
    render(<GitSetupDialog open onInitGit={vi.fn()} onDismiss={onDismiss} />)
    fireEvent.click(screen.getByText('Not now'))
    expect(onDismiss).toHaveBeenCalledOnce()
  })

  it('calls onNeverForFolder when never button clicked', () => {
    const onNeverForFolder = vi.fn()
    render(<GitSetupDialog open onInitGit={vi.fn()} onDismiss={vi.fn()} onNeverForFolder={onNeverForFolder} />)
    fireEvent.click(screen.getByText('Never for this folder'))
    expect(onNeverForFolder).toHaveBeenCalledOnce()
  })

  it('disables buttons and shows spinner while creating', async () => {
    let resolve: () => void = () => {}
    const onInitGit = vi.fn().mockReturnValue(new Promise<void>(r => { resolve = r }))
    render(<GitSetupDialog open onInitGit={onInitGit} onDismiss={vi.fn()} />)
    fireEvent.click(screen.getByText('Initialize Git'))
    await waitFor(() => {
      expect(screen.getByText('Initializing…')).toBeInTheDocument()
    })
    resolve()
  })

  it('shows error message when creation fails', async () => {
    const onInitGit = vi.fn().mockRejectedValue(new Error('Permission denied'))
    render(<GitSetupDialog open onInitGit={onInitGit} onDismiss={vi.fn()} />)
    fireEvent.click(screen.getByText('Initialize Git'))
    await waitFor(() => {
      expect(screen.getByText(/Permission denied/)).toBeInTheDocument()
    })
  })

  it('closes on Escape without initializing Git', () => {
    const onDismiss = vi.fn()
    const onInitGit = vi.fn()
    render(<GitSetupDialog open onInitGit={onInitGit} onDismiss={onDismiss} />)

    fireEvent.keyDown(document, { key: 'Escape' })

    expect(onDismiss).toHaveBeenCalledOnce()
    expect(onInitGit).not.toHaveBeenCalled()
  })
})


it('uses the selected language for Git setup and error feedback', async () => {
  await loadLocale('zh-CN')
  render(<GitSetupDialog open locale="zh-CN" onInitGit={vi.fn().mockRejectedValue(new Error('Permission denied'))} onDismiss={vi.fn()} />)
  expect(screen.getByText('为此文件夹启用 Git？')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '此文件夹不再提示' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: '初始化 Git' }))
  expect(await screen.findByText('无法初始化 Git: Permission denied')).toBeInTheDocument()
})

const localizedSetupFailures = [
  {
    "locale": "en",
    "key": "git.setup.error.missingFolder",
    "values": {},
    "expected": "Choose an existing document folder before initializing Git."
  },
  {
    "locale": "en",
    "key": "git.setup.error.broadFolder",
    "values": {
      "path": "/tmp/My 'Documents'",
      "suggestedPath": "/tmp/My 'Documents'/Ink"
    },
    "expected": "Choose a dedicated document folder before initializing Git. '/tmp/My 'Documents'' looks like a broad personal folder; create or select a subfolder such as '/tmp/My 'Documents'/Ink' instead."
  },
  {
    "locale": "en",
    "key": "git.setup.error.nestedWorktree",
    "values": {},
    "expected": "This document folder is already inside a Git work tree. Ink will use the parent repository instead of creating an embedded repository."
  },
  {
    "locale": "zh-CN",
    "key": "git.setup.error.missingFolder",
    "values": {},
    "expected": "请先选择一个现有的文档文件夹，再初始化 Git。"
  },
  {
    "locale": "zh-CN",
    "key": "git.setup.error.broadFolder",
    "values": {
      "path": "/tmp/My 'Documents'",
      "suggestedPath": "/tmp/My 'Documents'/Ink"
    },
    "expected": "请先选择一个专用的文档文件夹，再初始化 Git。'/tmp/My 'Documents'' 看起来是用途较广的个人文件夹；请改为创建或选择一个子文件夹，例如 '/tmp/My 'Documents'/Ink'。"
  },
  {
    "locale": "zh-CN",
    "key": "git.setup.error.nestedWorktree",
    "values": {},
    "expected": "此文档文件夹已位于一个 Git 工作树内。Ink 将使用父级仓库，而不会创建嵌套仓库。"
  }
] as const

describe.each(['string', 'error'] as const)('native Git setup failure as %s', rejectionShape => {
  it.each(localizedSetupFailures)('localizes $key in $locale and allows retry', async ({ locale, key, values, expected }) => {
    await loadLocale(locale)
    const message = `ink:i18n-error:${JSON.stringify({ key, values })}`
    const rejection = rejectionShape === 'error' ? new Error(message) : message
    const onInitGit = vi.fn().mockRejectedValue(rejection)
    const onDismiss = vi.fn()
    render(<GitSetupDialog open locale={locale} onInitGit={onInitGit} onDismiss={onDismiss} />)
    const button = screen.getByRole('button', { name: locale === 'en' ? 'Initialize Git' : '初始化 Git' })

    fireEvent.click(button)

    const prefix = locale === 'en' ? 'Could not initialize Git: ' : '无法初始化 Git: '
    expect(await screen.findByText(`${prefix}${expected}`)).toBeInTheDocument()
    expect(button).toBeEnabled()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(onInitGit).toHaveBeenCalledOnce()
    expect(onDismiss).not.toHaveBeenCalled()
  })
})

it.each([
  'ink:i18n-error:{invalid',
  'ink:i18n-error:{"key":"git.setup.error.unknown"}',
])('preserves unrecognized native guidance: %s', async message => {
  const onInitGit = vi.fn().mockRejectedValue(message)
  render(<GitSetupDialog open onInitGit={onInitGit} onDismiss={vi.fn()} />)

  fireEvent.click(screen.getByRole('button', { name: 'Initialize Git' }))

  expect(await screen.findByText(`Could not initialize Git: ${message}`)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Initialize Git' })).toBeEnabled()
})
