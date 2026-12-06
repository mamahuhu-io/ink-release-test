import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AddRemoteModal } from './AddRemoteModal'
import { loadLocale } from '../lib/i18n'

vi.mock('../mock-tauri/index', () => ({
  isTauri: () => false,
  mockInvoke: vi.fn(),
}))

import { mockInvoke } from '../mock-tauri/index'

const mockInvokeFn = vi.mocked(mockInvoke)

describe('AddRemoteModal', () => {
  const onClose = vi.fn()
  const onRemoteConnected = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    mockInvokeFn.mockResolvedValue({
      status: 'connected',
      message: 'Remote connected. This local repository now tracks origin/main.',
    })
  })

  it('renders the add-remote form when open', async () => {
    render(
      <AddRemoteModal
        open={true}
        repositoryPath="/vault"
        onClose={onClose}
        onRemoteConnected={onRemoteConnected}
      />
    )

    expect(screen.getByText('Add Remote')).toBeInTheDocument()
    const input = screen.getByTestId('add-remote-url')
    await waitFor(() => expect(input).toHaveFocus())
  })

  it('submits the repository URL to git_add_remote', async () => {
    render(
      <AddRemoteModal
        open={true}
        repositoryPath="/vault"
        onClose={onClose}
        onRemoteConnected={onRemoteConnected}
      />
    )

    fireEvent.change(screen.getByTestId('add-remote-url'), {
      target: { value: 'git@github.com:user/my-vault.git' },
    })
    fireEvent.click(screen.getByTestId('add-remote-submit'))

    await waitFor(() => {
      expect(mockInvokeFn).toHaveBeenCalledWith('git_add_remote', {
        request: {
          repositoryPath: '/vault',
          remoteUrl: 'git@github.com:user/my-vault.git',
        },
      })
    })

    expect(onRemoteConnected).toHaveBeenCalledWith('Remote connected. This local repository now tracks origin/main.')
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('shows backend validation errors without closing the modal', async () => {
    mockInvokeFn.mockResolvedValueOnce({
      status: 'incompatible_history',
      message: 'This repository has unrelated history.',
    })

    render(
      <AddRemoteModal
        open={true}
        repositoryPath="/vault"
        onClose={onClose}
        onRemoteConnected={onRemoteConnected}
      />
    )

    fireEvent.change(screen.getByTestId('add-remote-url'), {
      target: { value: 'https://example.com/repo.git' },
    })
    fireEvent.click(screen.getByTestId('add-remote-submit'))

    await waitFor(() => {
      expect(screen.getByTestId('add-remote-error')).toHaveTextContent('This repository has unrelated history.')
    })

    expect(onRemoteConnected).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })
  it('updates repository explanations for the current language without clearing the URL', () => {
    const props = { open: true, repositoryPath: '/repository', onClose, onRemoteConnected }
    const { rerender } = render(<AddRemoteModal {...props} locale="en" />)
    const input = screen.getByTestId('add-remote-url')
    fireEvent.change(input, { target: { value: 'https://example.com/repo.git' } })
    expect(screen.getByText(/Connect this local repository to a Git remote/)).toBeInTheDocument()
    rerender(<AddRemoteModal {...props} locale="zh-CN" />)
    expect(screen.getByText(/将此本地仓库连接到 Git 远程仓库/)).toBeInTheDocument()
    expect(screen.getByText(/请使用空仓库或从此仓库创建的仓库/)).toBeInTheDocument()
    expect(input).toHaveValue('https://example.com/repo.git')
  })

})

const localizedRemoteResults = [
  {
    "locale": "en",
    "key": "git.connect.connectedTracking",
    "values": {
      "remoteBranch": "origin/feature/docs"
    },
    "expected": "Remote connected. This local repository now tracks origin/feature/docs.",
    "status": "connected",
    "closes": true
  },
  {
    "locale": "en",
    "key": "git.connect.alreadyConfigured",
    "values": {},
    "expected": "This local repository already has a remote configured.",
    "status": "already_configured",
    "closes": true
  },
  {
    "locale": "en",
    "key": "git.connect.branchUnavailable",
    "values": {},
    "expected": "Ink could not determine the current branch for this local repository.",
    "status": "error",
    "closes": false
  },
  {
    "locale": "en",
    "key": "git.connect.missingRemoteBranch",
    "values": {
      "branch": "feature/docs"
    },
    "expected": "The remote repository already has Git branches, but not 'feature/docs'. Use an empty remote repository or one created from this local repository.",
    "status": "incompatible_history",
    "closes": false
  },
  {
    "locale": "en",
    "key": "git.connect.unrelatedHistory",
    "values": {},
    "expected": "The remote repository has unrelated history. Use an empty remote repository or one created from this local repository.",
    "status": "incompatible_history",
    "closes": false
  },
  {
    "locale": "en",
    "key": "git.connect.remoteAhead",
    "values": {
      "branch": "feature/docs"
    },
    "expected": "The remote repository already has commits on 'feature/docs' that are not in this local repository. Ink will not connect it automatically.",
    "status": "incompatible_history",
    "closes": false
  },
  {
    "locale": "zh-CN",
    "key": "git.connect.connectedTracking",
    "values": {
      "remoteBranch": "origin/feature/docs"
    },
    "expected": "远程仓库已连接。此本地仓库现跟踪 origin/feature/docs。",
    "status": "connected",
    "closes": true
  },
  {
    "locale": "zh-CN",
    "key": "git.connect.alreadyConfigured",
    "values": {},
    "expected": "此本地仓库已经配置了远程仓库。",
    "status": "already_configured",
    "closes": true
  },
  {
    "locale": "zh-CN",
    "key": "git.connect.branchUnavailable",
    "values": {},
    "expected": "Ink 无法确定此本地仓库的当前分支。",
    "status": "error",
    "closes": false
  },
  {
    "locale": "zh-CN",
    "key": "git.connect.missingRemoteBranch",
    "values": {
      "branch": "feature/docs"
    },
    "expected": "远程仓库中已有 Git 分支，但没有 'feature/docs'。请使用空的远程仓库，或从此本地仓库创建的远程仓库。",
    "status": "incompatible_history",
    "closes": false
  },
  {
    "locale": "zh-CN",
    "key": "git.connect.unrelatedHistory",
    "values": {},
    "expected": "远程仓库的历史与此本地仓库无关。请使用空的远程仓库，或从此本地仓库创建的远程仓库。",
    "status": "incompatible_history",
    "closes": false
  },
  {
    "locale": "zh-CN",
    "key": "git.connect.remoteAhead",
    "values": {
      "branch": "feature/docs"
    },
    "expected": "远程仓库的 'feature/docs' 分支中已有此本地仓库没有的提交。Ink 不会自动连接该仓库。",
    "status": "incompatible_history",
    "closes": false
  }
] as const

it.each(localizedRemoteResults)('localizes $key in $locale without changing the result action', async ({ locale, key, values, expected, status, closes }) => {
  await loadLocale(locale)
  const onClose = vi.fn()
  const onRemoteConnected = vi.fn()
  const message = `ink:i18n-error:${JSON.stringify({ key, values })}`
  mockInvokeFn.mockResolvedValueOnce({ status, message })
  render(<AddRemoteModal open locale={locale} repositoryPath="/repository" onClose={onClose} onRemoteConnected={onRemoteConnected} />)
  fireEvent.change(screen.getByTestId('add-remote-url'), { target: { value: 'https://example.com/repo.git' } })

  fireEvent.click(screen.getByTestId('add-remote-submit'))

  if (closes) {
    await waitFor(() => expect(onRemoteConnected).toHaveBeenCalledWith(expected))
    expect(onClose).toHaveBeenCalledOnce()
    expect(screen.queryByTestId('add-remote-error')).not.toBeInTheDocument()
  } else {
    expect(await screen.findByTestId('add-remote-error')).toHaveTextContent(expected)
    expect(onRemoteConnected).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByTestId('add-remote-submit')).toBeEnabled()
    expect(screen.getByTestId('add-remote-url')).toHaveValue('https://example.com/repo.git')
  }
})

it.each([
  'ink:i18n-error:{invalid',
  'ink:i18n-error:{"key":"git.connect.unknown"}',
  'Unknown remote problem',
])('preserves unrecognized result text: %s', async message => {
  mockInvokeFn.mockResolvedValueOnce({ status: 'error', message })
  const onClose = vi.fn()
  render(<AddRemoteModal open repositoryPath="/repository" onClose={onClose} onRemoteConnected={vi.fn()} />)
  fireEvent.change(screen.getByTestId('add-remote-url'), { target: { value: 'https://example.com/repo.git' } })

  fireEvent.click(screen.getByTestId('add-remote-submit'))

  expect(await screen.findByTestId('add-remote-error')).toHaveTextContent(message)
  expect(onClose).not.toHaveBeenCalled()
  expect(screen.getByTestId('add-remote-submit')).toBeEnabled()
})

it('uses the latest locale after rerender without clearing the entered remote', async () => {
  await loadLocale('zh-CN')
  const props = { open: true, repositoryPath: '/repository', onClose: vi.fn(), onRemoteConnected: vi.fn() }
  const { rerender } = render(<AddRemoteModal {...props} locale="en" />)
  const input = screen.getByTestId('add-remote-url')
  fireEvent.change(input, { target: { value: 'https://example.com/repo.git' } })
  rerender(<AddRemoteModal {...props} locale="zh-CN" />)
  mockInvokeFn.mockResolvedValueOnce({ status: 'incompatible_history', message: 'ink:i18n-error:{"key":"git.connect.unrelatedHistory"}' })

  fireEvent.click(screen.getByTestId('add-remote-submit'))

  expect(await screen.findByTestId('add-remote-error')).toHaveTextContent('远程仓库的历史与此本地仓库无关。请使用空的远程仓库，或从此本地仓库创建的远程仓库。')
  expect(input).toHaveValue('https://example.com/repo.git')
})

it('retains the existing wrapper for an unexpected invocation rejection', async () => {
  mockInvokeFn.mockRejectedValueOnce(new Error('Connection reset'))
  render(<AddRemoteModal open repositoryPath="/repository" onClose={vi.fn()} onRemoteConnected={vi.fn()} />)
  fireEvent.change(screen.getByTestId('add-remote-url'), { target: { value: 'https://example.com/repo.git' } })

  fireEvent.click(screen.getByTestId('add-remote-submit'))

  expect(await screen.findByTestId('add-remote-error')).toHaveTextContent('Could not connect that remote: Error: Connection reset')
  expect(screen.getByTestId('add-remote-submit')).toBeEnabled()
})
