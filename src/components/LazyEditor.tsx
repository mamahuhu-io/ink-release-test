import { useEffect, useState, type ComponentType } from 'react'
import type { EditorProps } from './Editor'
import { EditorStartupFallback } from './EditorStartupFallback'
import { preloadEditor } from '../lib/editorModule'
import { markStartupPhase, waitForStartupPhase } from '../lib/startupPerformance'

function LoadedEditor(props: EditorProps & { Editor: ComponentType<EditorProps> }) {
  const { Editor, ...editorProps } = props
  useEffect(() => { markStartupPhase('editor_committed') }, [])
  return <Editor {...editorProps} />
}

function commitLoadedEditor(
  lifecycle: AbortController,
  setEditor: (value: ComponentType<EditorProps>) => void,
  Editor: ComponentType<EditorProps>,
): void {
  if (!lifecycle.signal.aborted) setEditor(Editor)
}

type LazyEditorProps = Omit<EditorProps, 'tabs'> & { tabs: Array<EditorProps['tabs'][number] & { pendingContent?: boolean }> }

export function LazyEditor(props: LazyEditorProps) {
  const [Editor, setEditor] = useState<ComponentType<EditorProps> | null>(null)

  useEffect(() => {
    const lifecycle = new AbortController()
    void (async () => {
      if (!props.activeTabPath) await waitForStartupPhase('app_interactive')
      if (lifecycle.signal.aborted) return
      const module = await preloadEditor()
      commitLoadedEditor(lifecycle, (Editor) => { setEditor(() => Editor) }, module.Editor)
    })()
    return () => { lifecycle.abort() }
  }, [props.activeTabPath])

  const pendingContent = props.tabs?.find(tab => tab.entry.path === props.activeTabPath)?.pendingContent
  if (pendingContent) return <EditorStartupFallback {...props} />

  return Editor ? <LoadedEditor Editor={Editor} {...props} /> : <EditorStartupFallback {...props} />
}
