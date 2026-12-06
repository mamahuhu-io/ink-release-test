import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DocumentWelcomeScreen } from './DocumentWelcomeScreen'
import { translate, type AppLocale } from '../lib/i18n'
import { localizedStreamErrorMessage } from '../lib/localizedStreamError'
import { AppPreferencesProvider } from '../hooks/useAppPreferences'
import { Toast } from './Toast'

vi.mock('../hooks/useDragRegion', () => ({ useDragRegion: () => ({ onMouseDown: vi.fn() }) }))

function setup(options: { creatingFolder?: boolean; error?: string | null; missingPath?: string; locale?: AppLocale } = {}) {
  const onOpenDocument = vi.fn()
  const onOpenFolder = vi.fn()
  const onCreateFolder = vi.fn()
  render(<DocumentWelcomeScreen
    onOpenDocument={onOpenDocument}
    onOpenFolder={onOpenFolder}
    onCreateFolder={onCreateFolder}
    creatingFolder={false}
    error={null}
    {...options}
  />)
  return { onOpenDocument, onOpenFolder, onCreateFolder }
}

describe('DocumentWelcomeScreen', () => {
  it('presents the current document actions in their existing order', () => {
    setup()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Welcome to Ink')
    expect(screen.getAllByRole('button').map(button => button.textContent)).toEqual(['Open file…', 'Open folder', 'Create folder'])
    expect(screen.getByTestId('welcome-screen')).toBeInTheDocument()
  })

  it('opens a file with the mouse', () => {
    const { onOpenDocument } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Open file…' }))
    expect(onOpenDocument).toHaveBeenCalledOnce()
  })

  it('opens a folder with the mouse', () => {
    const { onOpenFolder } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Open folder', exact: true }))
    expect(onOpenFolder).toHaveBeenCalledOnce()
  })

  it('creates a folder with the mouse', () => {
    const { onCreateFolder } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Create folder' }))
    expect(onCreateFolder).toHaveBeenCalledOnce()
  })

  it('disables all actions while a folder is being created', () => {
    const actions = setup({ creatingFolder: true })
    for (const button of screen.getAllByRole('button')) {
      expect(button).toBeDisabled()
      fireEvent.click(button)
    }
    expect(actions.onOpenDocument).not.toHaveBeenCalled()
    expect(actions.onOpenFolder).not.toHaveBeenCalled()
    expect(actions.onCreateFolder).not.toHaveBeenCalled()
  })

  it('keeps the file action optional', () => {
    render(<DocumentWelcomeScreen onOpenFolder={vi.fn()} onCreateFolder={vi.fn()} creatingFolder={false} error={null} />)
    expect(screen.queryByRole('button', { name: 'Open file…' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('button')).toHaveLength(2)
  })

  it('keeps encoded text in the unavailable path literal', () => {
    setup({ missingPath: '/documents/&lt;missing&gt;' })
    expect(screen.getByText('/documents/&lt;missing&gt;')).toBeVisible()
    expect(document.querySelector('missing')).toBeNull()
  })

  it('announces an operation error and omits an empty alert', () => {
    const { unmount } = render(<DocumentWelcomeScreen onOpenFolder={vi.fn()} onCreateFolder={vi.fn()} creatingFolder={false} error={null} />)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    unmount()
    setup({ error: 'Folder could not be opened' })
    expect(screen.getByRole('alert')).toHaveTextContent('Folder could not be opened')
  })

})

it('offers ordinary folders without templates or knowledge-base onboarding', () => {
  const onOpenFolder = vi.fn()
  render(<DocumentWelcomeScreen onCreateFolder={vi.fn()} onOpenFolder={onOpenFolder} creatingFolder={false} error={null} />)
  fireEvent.click(screen.getByRole('button', { name: 'Open folder' }))
  expect(onOpenFolder).toHaveBeenCalledOnce()
  expect(screen.queryByText(/knowledge management/i)).not.toBeInTheDocument()
  expect(screen.queryByText(/template/i)).not.toBeInTheDocument()
})

const NATIVE_MESSAGE_KEYS = [
  "native.error.pathOutsideDocumentFolder",
  "native.error.documentFolderMismatch",
  "native.error.documentFolderUnavailable",
  "native.error.noDocumentFolder",
  "native.error.pathOutsideSourceFolder",
  "native.error.folderPathRelative",
  "native.error.folderPathEscapes",
  "native.error.folderPathTargetsRoot",
  "native.error.fileOutsideDocumentFolder",
  "git.error.documentFolderNotWorktree",
  "git.error.wslDocumentFolderPath",
  "git.pull.updatedDocumentFiles",
  "git.pull.updatedParentRepositoryDocumentFiles",
  "git.error.fileOutsideDocumentFolder",
  "git.error.resolveDocumentFolder",
  "git.error.detachedDocumentRepository"
] as const

const NATIVE_MESSAGE_VALUES = { path: '/documents/a.md', documentRoot: '/documents', count: 2, error: 'Permission denied' }

it.each(NATIVE_MESSAGE_KEYS.flatMap(key => (['en', 'zh-CN'] as const).map(locale => ({ key, locale }))))(
  'localizes wrapped $key in welcome errors and toast for $locale', ({ key, locale }) => {
    const payload = `ink:i18n-error:${JSON.stringify({ key, values: NATIVE_MESSAGE_VALUES })}`
    const message = `Operation failed: ${payload}`
    const expected = `Operation failed: ${translate(locale, key, NATIVE_MESSAGE_VALUES)}`
    expect(localizedStreamErrorMessage({ message, locale })).toBe(expected)
    setup({ error: message, locale })
    render(<AppPreferencesProvider appLocale={locale}><Toast message={message} onDismiss={vi.fn()} /></AppPreferencesProvider>)
    expect(screen.getByRole('alert')).toHaveTextContent(expected)
    expect(screen.getAllByText(expected)).toHaveLength(2)
  },
)

it.each(
  ['gettingStarted.error.documentFolderEncoding', 'gettingStarted.error.resolveDocumentFolder']
    .flatMap(key => (['en', 'zh-CN'] as const).map(locale => ({ key, locale }))),
)('preserves an unrecognized retired Starter error $key for $locale', ({ key, locale }) => {
  const message = `ink:i18n-error:${JSON.stringify({ key, values: NATIVE_MESSAGE_VALUES })}`
  expect(localizedStreamErrorMessage({ message, locale })).toBe(message)
  setup({ error: message, locale })
  render(<AppPreferencesProvider appLocale={locale}><Toast message={message} onDismiss={vi.fn()} /></AppPreferencesProvider>)
  expect(screen.getAllByText(message)).toHaveLength(2)
})

it.each(['Plain command error', 'Operation failed: ink:i18n-error:{invalid', 'ink:i18n-error:{"key":"native.error.unknown"}'])(
  'preserves unrecognized error text %s', message => {
    setup({ error: message, locale: 'zh-CN' })
    render(<AppPreferencesProvider appLocale="zh-CN"><Toast message={message} onDismiss={vi.fn()} /></AppPreferencesProvider>)
    expect(screen.getAllByText(message)).toHaveLength(2)
    expect(localizedStreamErrorMessage({ message, locale: 'zh-CN' })).toBe(message)
  },
)

it('updates a visible native toast when the existing locale context changes', () => {
  const message = 'ink:i18n-error:{"key":"native.error.noDocumentFolder"}'
  const dismiss = vi.fn()
  const { rerender } = render(<AppPreferencesProvider appLocale="en"><Toast message={message} onDismiss={dismiss} /></AppPreferencesProvider>)
  expect(screen.getByText('No active document folder is selected.')).toBeVisible()
  rerender(<AppPreferencesProvider appLocale="zh-CN"><Toast message={message} onDismiss={dismiss} /></AppPreferencesProvider>)
  expect(screen.getByText('尚未选择当前文档目录。')).toBeVisible()
  expect(screen.queryByText('No active document folder is selected.')).not.toBeInTheDocument()
  expect(dismiss).not.toHaveBeenCalled()
})
