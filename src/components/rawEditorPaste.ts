import { useRef, useEffect, useCallback } from 'react'
import type { EditorView } from '@codemirror/view'
import { trackEvent } from '../lib/telemetry'
import type { RawEditorViewProps } from './RawEditorView'
import type { RawEditorAutocompleteState } from '../utils/rawEditorUtils'
import { activatePlainTextPasteTarget, registerPlainTextPasteTarget, type PlainTextPasteTarget } from '../utils/plainTextPaste'
import { clipboardRemoteImages, importRemoteImages, rawRemoteImagePasteText, replaceImportedRemoteImages } from '../utils/remoteImagePaste'

type RawEditorSetAutocomplete = React.Dispatch<React.SetStateAction<RawEditorAutocompleteState | null>>

export function useRawEditorPlainTextPasteTarget({
  containerRef,
  setAutocomplete,
  viewRef,
}: {
  containerRef: React.RefObject<HTMLDivElement | null>
  setAutocomplete: RawEditorSetAutocomplete
  viewRef: React.MutableRefObject<EditorView | null>
}) {
  const targetRef = useRef<PlainTextPasteTarget | null>(null)

  useEffect(() => {
    const target: PlainTextPasteTarget = {
      surface: 'raw_editor',
      contains: (element) => Boolean(element && containerRef.current?.contains(element)),
      isConnected: () => containerRef.current?.isConnected === true,
      insert: (text) => {
        const view = viewRef.current
        if (!view) return false

        view.dispatch({
          ...view.state.replaceSelection(text),
          userEvent: 'input.paste',
        })
        setAutocomplete(null)
        view.focus()
        return true
      },
    }
    targetRef.current = target
    const unregister = registerPlainTextPasteTarget(target)

    return () => {
      unregister()
      if (targetRef.current === target) {
        targetRef.current = null
      }
    }
  }, [containerRef, setAutocomplete, viewRef])

  return useCallback(() => {
    if (targetRef.current) {
      activatePlainTextPasteTarget(targetRef.current)
    }
  }, [])
}

export function useRawEditorRemoteImagePaste({
  onImageImportResult,
  documentRootPath,
  viewRef,
}: Pick<RawEditorViewProps, 'onImageImportResult' | 'documentRootPath'> & {
  viewRef: React.MutableRefObject<EditorView | null>
}) {
  return useCallback(
    (event: React.ClipboardEvent<HTMLDivElement>) => {
    const view = viewRef.current
    const images = clipboardRemoteImages(event.clipboardData)
    if (!view || !documentRootPath || images.length === 0) return

    event.preventDefault()
    event.stopPropagation()
    const insertedText = rawRemoteImagePasteText(event.clipboardData)
    const selection = view.state.selection.main
    const insertedFrom = selection.from
    const insertedTo = insertedFrom + insertedText.length
    view.dispatch({
        changes: {
          from: selection.from,
          to: selection.to,
          insert: insertedText,
        },
      selection: { anchor: insertedTo },
      userEvent: 'input.paste',
    })
    view.focus()

      void importRemoteImages({ images, documentRootPath: documentRootPath }).then((result) => {
      const importedText = replaceImportedRemoteImages({
        text: insertedText,
        replacements: result.replacements,
      })
        if (
          canRewriteRawImagePaste({
        importedText,
        insertedFrom,
        insertedText,
        insertedTo,
        view,
        viewRef,
          })
        ) {
        view.dispatch({
            changes: {
              from: insertedFrom,
              to: insertedTo,
              insert: importedText,
            },
          userEvent: 'input.paste',
        })
      }
      onImageImportResult?.({
        failedCount: result.failedCount,
        totalCount: result.totalCount,
      })
      trackEvent('remote_images_paste_imported', {
        surface: 'raw_editor',
        total_count: result.totalCount,
        success_count: result.totalCount - result.failedCount,
        failure_count: result.failedCount,
      })
    })
    },
    [onImageImportResult, documentRootPath, viewRef],
  )
}

function canRewriteRawImagePaste({
  importedText,
  insertedFrom,
  insertedText,
  insertedTo,
  view,
  viewRef,
}: {
  importedText: string
  insertedFrom: number
  insertedText: string
  insertedTo: number
  view: EditorView
  viewRef: React.MutableRefObject<EditorView | null>
}): boolean {
  if (viewRef.current !== view) return false
  if (importedText === insertedText) return false
  return view.state.doc.sliceString(insertedFrom, insertedTo) === insertedText
}
