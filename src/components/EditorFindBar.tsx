import { useEffect, useRef } from 'react'
import type { EditorFindBarProps } from './editorFindAdapter'
import { translate } from '../lib/i18n'
import { EditorFindBarContent } from './EditorFindControls'
import { useEditorFindController } from './useEditorFindController'
import './EditorFind.css'

export function EditorFindBar(props: EditorFindBarProps) {
  const { locale = 'en', onReplaceOpenChange, open, replaceOpen } = props
  const barRef = useRef<HTMLDivElement>(null)
  const controller = useEditorFindController(props)
  const { close } = controller

  useEffect(() => {
    if (!open) return
    const bar = barRef.current
    if (!bar) return

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229 || event.key !== 'Escape') return
      event.preventDefault()
      close()
    }

    bar.addEventListener('keydown', handleKeyDown)
    return () => bar.removeEventListener('keydown', handleKeyDown)
  }, [close, open])

  if (!open) return null

  return (
    <div
      ref={barRef}
      className="sticky top-0 z-20 flex shrink-0 flex-col gap-1.5 border-b px-3 py-2"
      data-testid="raw-editor-find-bar"
      style={{
        background: 'var(--surface-editor)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <span className="text-xs text-muted-foreground" data-testid="editor-find-scope-label">
        {translate(locale, props.sourceMode ? 'editor.find.sourceScope' : 'editor.find.renderedScope')}
      </span>
      <EditorFindBarContent
        controller={controller}
        sourceMode={props.sourceMode}
        locale={locale}
        onReplaceOpenChange={onReplaceOpenChange}
        replaceOpen={replaceOpen}
      />
    </div>
  )
}
