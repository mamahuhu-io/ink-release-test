import { useCallback, useEffect, useState, type MutableRefObject } from 'react'
import type { useCreateBlockNote } from '@blocknote/react'
import { getDefaultSlashMenuItems } from '@blocknote/core/extensions'
import type { EditorMenuState } from '../../hooks/documentMenuState'
import { RICH_EDITOR_BLOCK_TYPE_DEFINITIONS } from '../../utils/richEditorBlockTypes'
import { turnCurrentBlockIntoType } from '../richEditorBlockTypeCommands'
import { translate, type AppLocale } from '../../lib/i18n'
import { trackEvent } from '../../lib/telemetry'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../ui/dialog'
import { Input } from '../ui/input'
import { Button } from '../ui/button'

type Editor = ReturnType<typeof useCreateBlockNote>
type LinkTarget = { selection: Editor['prosemirrorState']['selection']; doc: Editor['prosemirrorState']['doc'] }
export interface DocumentEditorMenuProps {
  editorMenuCommandRef?: MutableRefObject<((command: string) => void) | null>
  onEditorMenuStateChange?: (state: EditorMenuState | undefined) => void
}

export function DocumentEditorMenuBridge({ editor, state, editorMenuCommandRef, onEditorMenuStateChange, locale = 'en' }: DocumentEditorMenuProps & {
  editor: Editor
  state: EditorMenuState
  locale?: AppLocale
}) {
  const [linkTarget, setLinkTarget] = useState<LinkTarget | null>(null)
  const [url, setUrl] = useState('')
  const stateJson = JSON.stringify(state)
  useEffect(() => {
    onEditorMenuStateChange?.(JSON.parse(stateJson) as EditorMenuState)
    return () => onEditorMenuStateChange?.(undefined)
  }, [onEditorMenuStateChange, stateJson])

  const execute = useCallback((command: string) => {
    if (!state.rich || !editor.isEditable) return
    const block = RICH_EDITOR_BLOCK_TYPE_DEFINITIONS.find(candidate => candidate.key === command)
    if (block) { turnCurrentBlockIntoType(editor, block, 'system_menu'); return }
    if (command === 'table' || command === 'divider') {
      editor.focus()
      getDefaultSlashMenuItems(editor).find(item => item.key === command)?.onItemClick()
      trackEvent('editor_format_changed', { format: command, source: 'system_menu' })
      return
    }
    if (command === 'link') {
      setUrl(editor.getSelectedLinkUrl() ?? '')
      setLinkTarget({ selection: editor.prosemirrorState.selection, doc: editor.prosemirrorState.doc })
      return
    }
    editor.focus()
    if (command === 'clear') {
      const { selection, tr } = editor.prosemirrorState
      editor.prosemirrorView.dispatch(tr.removeMark(selection.from, selection.to).setStoredMarks([]))
    }
    else if (command === 'bold' || command === 'italic' || command === 'strike' || command === 'code') editor.toggleStyles({ [command]: true })
    else return
    trackEvent('editor_format_changed', { format: command, source: 'system_menu' })
  }, [editor, state.rich])
  useEffect(() => {
    if (!editorMenuCommandRef) return
    editorMenuCommandRef.current = execute
    return () => { editorMenuCommandRef.current = null }
  }, [editorMenuCommandRef, execute])

  function saveLink() {
    if (!linkTarget || !state.rich || !editor.prosemirrorState.doc.eq(linkTarget.doc)) { setLinkTarget(null); return }
    const href = url.trim()
    if (!href || /^(javascript|data|vbscript):/i.test(href)) return
    editor.prosemirrorView.dispatch(editor.prosemirrorState.tr.setSelection(linkTarget.selection))
    editor.focus()
    editor.createLink(href)
    trackEvent('editor_format_changed', { format: 'link', source: 'system_menu' })
    setLinkTarget(null)
  }
  return <Dialog open={Boolean(linkTarget)} onOpenChange={open => { if (!open) setLinkTarget(null) }}>
    <DialogContent aria-describedby={undefined} onCloseAutoFocus={event => { event.preventDefault(); editor.focus() }}>
      <DialogHeader><DialogTitle>{translate(locale, 'document.menu.link')}</DialogTitle></DialogHeader>
      <form onSubmit={event => { event.preventDefault(); saveLink() }}>
        <Input aria-label={translate(locale, 'document.menu.url')} value={url} onChange={event => setUrl(event.target.value)} autoFocus />
        <DialogFooter className="mt-4">
          <Button type="button" variant="outline" onClick={() => setLinkTarget(null)}>{translate(locale, 'common.cancel')}</Button>
          <Button type="submit" disabled={!url.trim() || /^(javascript|data|vbscript):/i.test(url.trim())}>{translate(locale, 'common.save')}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}
