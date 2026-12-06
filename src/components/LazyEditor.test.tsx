import { act, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { EditorProps } from './Editor'
import { LazyEditor } from './LazyEditor'
import { EditorStartupFallback } from './EditorStartupFallback'

const startup = vi.hoisted(() => {
  let resolveInteractive!: () => void
  const interactive = new Promise<void>((resolve) => { resolveInteractive = resolve })
  return {
    markStartupPhase: vi.fn(),
    resolveInteractive,
    waitForStartupPhase: vi.fn(() => interactive),
  }
})

vi.mock('../lib/startupPerformance', () => startup)

const editorModule = vi.hoisted(() => {
  let resolve!: () => void
  const ready = new Promise<void>((next) => { resolve = next })
  return { ready, resolve }
})

vi.mock('./Editor', async () => {
  await editorModule.ready
  return { Editor: () => <div>Loaded editor</div> }
})

describe('LazyEditor', () => {
  it('keeps the app shell renderable while the editor bundle loads', async () => {
    const { rerender } = render(<LazyEditor {...({ activeTabPath: null } as EditorProps)} />)

    expect(screen.getByTestId('editor-module-loading')).toBeInTheDocument()
    expect(startup.waitForStartupPhase).toHaveBeenCalledWith('app_interactive')
    expect(startup.markStartupPhase).not.toHaveBeenCalledWith('editor_module_requested')

    await act(async () => { startup.resolveInteractive() })
    expect(startup.markStartupPhase).toHaveBeenCalledWith('editor_module_requested')

    rerender(<LazyEditor {...({ activeTabPath: '/vault/note.md' } as EditorProps)} />)

    await act(async () => { editorModule.resolve() })
    expect(await screen.findByText('Loaded editor')).toBeInTheDocument()
    expect(startup.markStartupPhase).toHaveBeenCalledWith('editor_module_loaded')
    expect(startup.markStartupPhase).toHaveBeenCalledWith('editor_committed')
  })
})

describe('editor startup feedback', () => {
  it('shows the actual filename while waiting without mounting an editable buffer', () => {
    render(<EditorStartupFallback activeTabPath="/vault/draft.md" />)
    expect(screen.getByText('draft.md')).toBeInTheDocument()
    expect(screen.queryByTestId('breadcrumb-title-skeleton')).not.toBeInTheDocument()
    expect(document.querySelector('[contenteditable="true"]')).toBeNull()
  })

  it('does not advertise an empty document while the workspace is unresolved', () => {
    const { rerender } = render(<EditorStartupFallback activeTabPath={null} isDocumentContentLoading />)
    expect(screen.queryByText('Open or create a Markdown document')).not.toBeInTheDocument()
    expect(screen.queryByTestId('breadcrumb-title-skeleton')).not.toBeInTheDocument()
    rerender(<EditorStartupFallback activeTabPath={null} isDocumentContentLoading={false} />)
    expect(screen.getByText('Open or create a Markdown document')).toBeInTheDocument()
  })
})
