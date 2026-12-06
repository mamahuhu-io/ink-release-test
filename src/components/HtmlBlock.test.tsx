import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { APP_COMMAND_EVENT_NAME, APP_COMMAND_IDS } from '../hooks/appCommandDispatcher'
import { HTML_BLOCK_DEFAULT_HEIGHT as defaultPreviewHeight, HTML_BLOCK_TYPE as previewBlockType, type HtmlBlockScripts } from '../utils/htmlBlockMarkdown'
import { HtmlBlock, type HtmlBlockEditor, type HtmlBlockProps } from './HtmlBlock'
import { DocumentExpressionProvider } from './DocumentExpressionContext'

vi.mock('../utils/clipboardText', () => ({
  writeClipboardText: vi.fn().mockResolvedValue(undefined),
}))

type PreviewFrameElement = HTMLIFrameElement

type HtmlBlockTestProps = Omit<HtmlBlockProps, 'scripts'> & { scripts?: HtmlBlockScripts }

function renderHtmlBlock(initialProps: HtmlBlockTestProps, currentContent = '') {
  const liveBlock = {
    id: 'html-block',
    props: { scripts: 'blocked' as const, ...initialProps },
    type: previewBlockType,
  }
  const editor: HtmlBlockEditor = {
    domElement: document.createElement('div'),
    focus: vi.fn(),
    getBlock: () => liveBlock,
    updateBlock: vi.fn((blockId, update) => {
      liveBlock.id = blockId
      liveBlock.props = { ...update.props }
      liveBlock.type = update.type
    }),
  }

  render(
    <DocumentExpressionProvider
      currentContent={currentContent}
      entries={[]}
      locale="en-US"
      sourceEntry={null}
      documentRootPath="/vault"
    >
      <HtmlBlock block={liveBlock} editor={editor} />
    </DocumentExpressionProvider>,
  )
  return { editor, liveBlock }
}

describe('HtmlBlock', () => {
  it('does not expose inline source editing for empty slash-inserted blocks', () => {
    renderHtmlBlock({ height: defaultPreviewHeight, html: '' })

    expect(screen.queryByLabelText('HTML source')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit source' })).not.toBeInTheDocument()
  })

  it('renders sanitized HTML in an iframe without script or same-origin sandbox permissions', () => {
    const blockedScriptHtmlFixtures = ['<script'] as const
    const allowedButtonHtmlFixtures = ['<button>Click</button>'] as const

    renderHtmlBlock({
      height: defaultPreviewHeight,
      html: '<script>window.parent.evil = true</script><button onclick="evil()">Click</button>',
    })

    const frame = screen.getByTitle('Sandboxed HTML block preview') as PreviewFrameElement

    expect(frame.getAttribute('sandbox')).toBe('allow-popups allow-popups-to-escape-sandbox')
    expect(frame.getAttribute('sandbox')).not.toContain('allow-scripts')
    expect(frame.getAttribute('sandbox')).not.toContain('allow-same-origin')
    expect(frame.getAttribute('src')).toBeNull()
    expect(frame.srcdoc).not.toContain(blockedScriptHtmlFixtures.join(''))
    expect(frame.srcdoc).not.toContain('onclick')
    expect(frame.srcdoc).toContain(allowedButtonHtmlFixtures.join(''))
  })

  it('runs scripts only when the HTML fence opts into sandboxed scripts', () => {
    const enabledScriptHtmlFixtures = ['<script>document.getElementById("app").textContent = "Ready"</script>'] as const

    renderHtmlBlock({
      height: defaultPreviewHeight,
      html: '<div id="app"></div><script>document.getElementById("app").textContent = "Ready"</script>',
      scripts: 'sandboxed',
    })

    const frame = screen.getByTitle('Sandboxed HTML block preview') as PreviewFrameElement
    const source = frame.getAttribute('src')

    expect(frame.getAttribute('sandbox')).toBe('allow-scripts allow-popups allow-popups-to-escape-sandbox')
    expect(frame.getAttribute('sandbox')).not.toContain('allow-same-origin')
    expect(frame.hasAttribute('srcdoc')).toBe(false)
    expect(source).toMatch(/^data:text\/html;charset=utf-8,/u)
    expect(decodeURIComponent(source?.split(',').slice(1).join(',') ?? '')).toContain("script-src 'unsafe-inline'")
    expect(decodeURIComponent(source?.split(',').slice(1).join(',') ?? '')).toContain(
      enabledScriptHtmlFixtures.join(''),
    )
  })

  it('resolves current-note property expressions before sandboxing the preview', () => {
    const markdownWithHtmlParts = [
      '---',
      'status: active',
      'summary: <strong>unsafe</strong>',
      '---',
      '# Note',
    ] as const
    const formattedStatusHtmlFixtures = ['<p>ACTIVE</p>'] as const
    const unsafeStrongHtmlFixtures = ['<strong>unsafe</strong>'] as const

    renderHtmlBlock({
      height: defaultPreviewHeight,
      html: '<p>{{upper(status)}}</p><p>{{summary}}</p>',
    }, markdownWithHtmlParts.join('\n'))

    const frame = screen.getByTitle('Sandboxed HTML block preview') as PreviewFrameElement

    expect(frame.srcdoc).toContain(formattedStatusHtmlFixtures.join(''))
    expect(frame.srcdoc).toContain('&lt;strong&gt;unsafe&lt;/strong&gt;')
    expect(frame.srcdoc).not.toContain(unsafeStrongHtmlFixtures.join(''))
  })

  it('keeps the iframe preview out of keyboard focus ownership', () => {
    const { editor } = renderHtmlBlock({
      height: defaultPreviewHeight,
      html: '<button>Focusable preview content</button>',
    })

    const frame = screen.getByTitle('Sandboxed HTML block preview') as PreviewFrameElement

    expect(frame.tabIndex).toBe(-1)

    frame.focus()
    fireEvent.focus(frame)

    expect(editor.focus).toHaveBeenCalled()
    expect(document.activeElement).not.toBe(frame)
  })

  it('exposes the preview container and controls with non-static roles', () => {
    renderHtmlBlock({
      height: defaultPreviewHeight,
      html: '<p>Preview me</p>',
    })

    expect(screen.getByRole('region', { name: 'Sandboxed HTML block preview' })).toBeTruthy()
    expect(screen.getByRole('toolbar', { name: 'HTML block actions' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Edit source' })).not.toBeInTheDocument()
  })

  it('routes blocked markup fixes to the raw editor instead of inline editing', () => {
    const commands: unknown[] = []
    const recordCommand = (event: Event) => {
      commands.push((event as CustomEvent<unknown>).detail)
    }
    window.addEventListener(APP_COMMAND_EVENT_NAME, recordCommand)

    try {
      renderHtmlBlock({
        height: defaultPreviewHeight,
        html: '<script>blocked()</script>',
      })

      expect(screen.getByRole('alert')).toHaveTextContent('This HTML was blocked by the sandbox rules.')
      const rawEditorButtons = screen.getAllByRole('button', { name: 'Open raw editor' })
      const rawEditorButton = rawEditorButtons.at(-1)
      if (!rawEditorButton) throw new Error('Missing raw editor button')
      fireEvent.click(rawEditorButton)

      expect(commands).toEqual([APP_COMMAND_IDS.editToggleRawEditor])
      expect(screen.queryByLabelText('HTML source')).not.toBeInTheDocument()
    } finally {
      window.removeEventListener(APP_COMMAND_EVENT_NAME, recordCommand)
    }
  })

  it('persists keyboard height changes through the editor block update path', () => {
    const { editor, liveBlock } = renderHtmlBlock({
      height: defaultPreviewHeight,
      html: '<p>Resize me</p>',
    })

    fireEvent.keyDown(screen.getByRole('button', { name: 'Resize height' }), { key: 'ArrowDown' })

    expect(editor.updateBlock).toHaveBeenCalledWith('html-block', {
      props: { height: '344', html: '<p>Resize me</p>', scripts: 'blocked' },
      type: previewBlockType,
    })
    expect(liveBlock.props.height).toBe('344')
  })
})
