import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CloneRepositoryDialog } from './CloneRepositoryDialog'
import { loadLocale } from '../lib/i18n'

vi.mock('../mock-tauri/index', () => ({
  isTauri: () => false,
  mockInvoke: vi.fn(),
}))

import { mockInvoke } from '../mock-tauri/index'

const mockInvokeFn = vi.mocked(mockInvoke)

describe('CloneRepositoryDialog', () => {
  const onClose = vi.fn()
  const onRepositoryCloned = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    mockInvokeFn.mockResolvedValue('Cloned successfully')
  })

  it('renders nothing when not open', () => {
    const { container } = render(
      <CloneRepositoryDialog open={false} onClose={onClose} onRepositoryCloned={onRepositoryCloned} />
    )

    expect(container.querySelector('[data-testid="clone-repository-modal"]')).not.toBeInTheDocument()
  })

  it('renders the clone form when open', () => {
    render(<CloneRepositoryDialog open={true} onClose={onClose} onRepositoryCloned={onRepositoryCloned} />)

    expect(screen.getByText('Clone repository')).toBeInTheDocument()
    expect(screen.getByTestId('clone-repo-url')).toBeInTheDocument()
    expect(screen.getByTestId('clone-repository-path')).toBeInTheDocument()
  })

  it('shows localized repository labels and preserves backend error details', async () => {
    await loadLocale('zh-CN')
    mockInvokeFn.mockRejectedValueOnce(new Error('Permission denied'))
    render(<CloneRepositoryDialog open onClose={onClose} onRepositoryCloned={onRepositoryCloned} locale="zh-CN" />)
    expect(screen.getByRole('heading', { name: '克隆仓库' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('仓库地址'), { target: { value: 'https://example.com/docs.git' } })
    expect(screen.getByLabelText('本地文件夹')).toHaveValue('~/Documents/docs')
    fireEvent.click(screen.getByRole('button', { name: '克隆并打开' }))
    await waitFor(() => expect(screen.getByTestId('clone-repository-error')).toHaveTextContent('克隆失败：Error: Permission denied'))
  })

  it('focuses the repository field when the modal opens', async () => {
    render(<CloneRepositoryDialog open={true} onClose={onClose} onRepositoryCloned={onRepositoryCloned} />)

    await waitFor(() => {
      expect(screen.getByTestId('clone-repo-url')).toHaveFocus()
    })
  })

  it('suggests a folder path from the repository URL', () => {
    render(<CloneRepositoryDialog open={true} onClose={onClose} onRepositoryCloned={onRepositoryCloned} />)

    fireEvent.change(screen.getByTestId('clone-repo-url'), {
      target: { value: 'https://gitlab.com/user/my-repository.git' },
    })

    expect(screen.getByTestId('clone-repository-path')).toHaveValue('~/Documents/my-repository')
  })

  it('calls clone_git_repo and reports the cloned repository on submit', async () => {
    render(<CloneRepositoryDialog open={true} onClose={onClose} onRepositoryCloned={onRepositoryCloned} />)

    fireEvent.change(screen.getByTestId('clone-repo-url'), {
      target: { value: 'git@github.com:user/my-repository.git' },
    })
    fireEvent.click(screen.getByTestId('clone-repository-submit'))

    await waitFor(() => {
      expect(mockInvokeFn).toHaveBeenCalledWith('clone_git_repo', {
        url: 'git@github.com:user/my-repository.git',
        localPath: '~/Documents/my-repository',
      })
    })

    expect(onRepositoryCloned).toHaveBeenCalledWith('~/Documents/my-repository', 'my-repository')
    expect(onClose).toHaveBeenCalled()
  })

  it('shows the backend error when cloning fails', async () => {
    mockInvokeFn.mockRejectedValueOnce(new Error('Permission denied'))

    render(<CloneRepositoryDialog open={true} onClose={onClose} onRepositoryCloned={onRepositoryCloned} />)

    fireEvent.change(screen.getByTestId('clone-repo-url'), {
      target: { value: 'https://example.com/user/private-repository.git' },
    })
    fireEvent.change(screen.getByTestId('clone-repository-path'), {
      target: { value: '~/Documents/private-repository' },
    })
    fireEvent.click(screen.getByTestId('clone-repository-submit'))

    await waitFor(() => {
      expect(screen.getByTestId('clone-repository-error')).toHaveTextContent('Clone failed: Error: Permission denied')
    })
  })

  it('keeps progress visible while the clone request is pending', async () => {
    let resolveClone: ((value: string) => void) | null = null
    mockInvokeFn.mockReturnValueOnce(new Promise((resolve) => {
      resolveClone = resolve
    }))

    render(<CloneRepositoryDialog open={true} onClose={onClose} onRepositoryCloned={onRepositoryCloned} />)

    fireEvent.change(screen.getByTestId('clone-repo-url'), {
      target: { value: 'git@github.com:user/my-repository.git' },
    })
    fireEvent.click(screen.getByTestId('clone-repository-submit'))

    expect(screen.getByTestId('clone-repository-submit')).toHaveTextContent('Cloning…')
    expect(screen.getByTestId('clone-repository-submit')).toBeDisabled()

    resolveClone?.('Cloned successfully')

    await waitFor(() => {
      expect(onRepositoryCloned).toHaveBeenCalledWith('~/Documents/my-repository', 'my-repository')
    })
  })

  it('submits with Enter and blocks overlapping clone attempts while pending', async () => {
    let resolveClone: ((value: string) => void) | null = null
    mockInvokeFn.mockReturnValueOnce(new Promise((resolve) => {
      resolveClone = resolve
    }))

    render(<CloneRepositoryDialog open={true} onClose={onClose} onRepositoryCloned={onRepositoryCloned} />)

    fireEvent.change(screen.getByTestId('clone-repo-url'), {
      target: { value: 'git@github.com:user/my-repository.git' },
    })

    fireEvent.submit(screen.getByTestId('clone-repository-form'))
    fireEvent.submit(screen.getByTestId('clone-repository-form'))

    await waitFor(() => {
      expect(mockInvokeFn).toHaveBeenCalledTimes(1)
    })

    expect(screen.getByTestId('clone-repo-url')).toBeDisabled()
    expect(screen.getByTestId('clone-repository-path')).toBeDisabled()
    expect(screen.getByTestId('clone-repository-cancel')).toBeDisabled()
    expect(screen.getByTestId('clone-repository-submit')).toHaveTextContent('Cloning…')

    resolveClone?.('Cloned successfully')

    await waitFor(() => {
      expect(onRepositoryCloned).toHaveBeenCalledWith('~/Documents/my-repository', 'my-repository')
    })
  })
})
