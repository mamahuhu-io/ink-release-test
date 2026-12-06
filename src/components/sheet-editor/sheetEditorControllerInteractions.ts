import { useCallback, useMemo } from 'react'
import { useSheetWikilinkNavigation } from '../../hooks/useSheetWikilinkNavigation'
import { SHEET_INDEX } from '../../utils/sheetWorkbook'
import { useSheetInputActivityHandlers } from './useSheetInputActivityHandlers'
import { useSheetKeyboardHandlers } from './useSheetKeyboardHandlers'
import { useSheetKeyboardReleaseOutside } from './useSheetKeyboardReleaseOutside'
import { useSheetPointerHandlers } from './useSheetPointerHandlers'
import { isReleasedWorkbookModelError } from './sheetReleasedModel'
import { sheetCellFromPointer } from './sheetEditorHelpers'
import type {
  SheetEditorControllerOptions, SheetEditorState, SheetEditorWorkbookRuntime, SheetEditorKeyboardRuntime,
  SheetEditorCommitRuntime, SheetEditorAutocompleteRuntime, SheetEditorClipboardRuntime, SheetEditorContextRuntime,
} from './useSheetEditorController'

type SheetEditorKeyboardInputOptions = Pick<
    SheetEditorAutocompleteRuntime,
    'handleFormulaKeyDown' | 'handleWikilinkKeyDown' | 'updateSheetInlineAutocompletes'
  > &
    Pick<
      SheetEditorCommitRuntime,
      | 'commitExternalFormulaEditorInput'
      | 'commitSheetTextInput'
      | 'releaseSheetTextInputTarget'
      | 'trackSheetTextInputEdit'
    > &
    Pick<
      SheetEditorKeyboardRuntime,
      'captureSheetKeyboard' | 'releaseSheetKeyboard' | 'restoreSheetKeyboardFocus' | 'sheetKeyboardCapturedRef'
    > &
    Pick<
      SheetEditorWorkbookRuntime,
      | 'cancelScheduledSerialize'
      | 'refreshWorkbook'
      | 'scheduleSelectionChromePatch'
      | 'scheduleSerialize'
      | 'serializeCurrentWorkbook'
      | 'workbookRef'
    > &
    Pick<
      SheetEditorState,
      'setFormulaAutocomplete' | 'setSheetContextMenu' | 'setWikilinkAutocomplete' | 'sheetElementRef'
    >

function useSheetEditorKeyboardHandlersRuntime(options: SheetEditorKeyboardInputOptions) {
  return useSheetKeyboardHandlers({
    cancelScheduledSerialize: options.cancelScheduledSerialize,
    captureSheetKeyboard: options.captureSheetKeyboard,
    commitExternalFormulaEditorInput: options.commitExternalFormulaEditorInput,
    commitSheetTextInput: options.commitSheetTextInput,
    handleFormulaKeyDown: options.handleFormulaKeyDown,
    handleWikilinkKeyDown: options.handleWikilinkKeyDown,
    refreshWorkbook: options.refreshWorkbook,
    releaseSheetKeyboard: options.releaseSheetKeyboard,
    restoreSheetKeyboardFocus: options.restoreSheetKeyboardFocus,
    scheduleSelectionChromePatch: options.scheduleSelectionChromePatch,
    scheduleSerialize: options.scheduleSerialize,
    serializeCurrentWorkbook: options.serializeCurrentWorkbook,
    setFormulaAutocomplete: options.setFormulaAutocomplete,
    setSheetContextMenu: options.setSheetContextMenu,
    setWikilinkAutocomplete: options.setWikilinkAutocomplete,
    sheetElementRef: options.sheetElementRef,
    sheetKeyboardCapturedRef: options.sheetKeyboardCapturedRef,
    workbookRef: options.workbookRef,
  })
}

function useSheetEditorInputHandlersRuntime(options: SheetEditorKeyboardInputOptions) {
  return useSheetInputActivityHandlers({
    commitExternalFormulaEditorInput: options.commitExternalFormulaEditorInput,
    commitSheetTextInput: options.commitSheetTextInput,
    releaseSheetTextInputTarget: options.releaseSheetTextInputTarget,
    scheduleSelectionChromePatch: options.scheduleSelectionChromePatch,
    scheduleSerialize: options.scheduleSerialize,
    setFormulaAutocomplete: options.setFormulaAutocomplete,
    setWikilinkAutocomplete: options.setWikilinkAutocomplete,
    sheetElementRef: options.sheetElementRef,
    trackSheetTextInputEdit: options.trackSheetTextInputEdit,
    updateSheetInlineAutocompletes: options.updateSheetInlineAutocompletes,
    workbookRef: options.workbookRef,
  })
}

function useSheetEditorKeyboardInputRuntime(options: SheetEditorKeyboardInputOptions) {
  const keyboardHandlers = useSheetEditorKeyboardHandlersRuntime(options)
  const inputHandlers = useSheetEditorInputHandlersRuntime(options)
  useSheetKeyboardReleaseOutside({
    releaseSheetKeyboard: options.releaseSheetKeyboard,
    sheetElementRef: options.sheetElementRef,
  })
  return { ...keyboardHandlers, ...inputHandlers }
}

type SheetEditorKeyboardInputRuntime = ReturnType<typeof useSheetEditorKeyboardInputRuntime>

function useSheetEditorPointerRuntime(
  options: Pick<SheetEditorControllerOptions, 'onNavigateWikilink'> &
    Pick<
      SheetEditorCommitRuntime,
      'commitExternalFormulaEditorInput' | 'commitSheetTextInput' | 'flushCurrentSheetContent'
    > &
    Pick<SheetEditorKeyboardRuntime, 'captureSheetKeyboard' | 'sheetFocusRequestRef' | 'sheetKeyboardCapturedRef'> &
    Pick<SheetEditorWorkbookRuntime, 'scheduleSelectionChromePatch' | 'sheetPointerActiveRef' | 'workbookRef'> &
    Pick<
      SheetEditorState,
      'setFormulaAutocomplete' | 'setSheetContextMenu' | 'setWikilinkAutocomplete' | 'sheetElementRef'
    >,
) {
  const {
    captureSheetKeyboard,
    commitExternalFormulaEditorInput,
    commitSheetTextInput,
    flushCurrentSheetContent,
    onNavigateWikilink,
    scheduleSelectionChromePatch,
    setFormulaAutocomplete,
    setSheetContextMenu,
    setWikilinkAutocomplete,
    sheetElementRef,
    sheetFocusRequestRef,
    sheetKeyboardCapturedRef,
    sheetPointerActiveRef,
    workbookRef,
  } = options
  const dismissSheetTransientUi = useCallback(() => {
    setFormulaAutocomplete(null)
    setWikilinkAutocomplete(null)
    setSheetContextMenu(null)
  }, [setFormulaAutocomplete, setSheetContextMenu, setWikilinkAutocomplete])
  const handleSheetWikilinkPointerDown = useSheetWikilinkNavigation({
    cellFromPointer: sheetCellFromPointer,
    containerRef: sheetElementRef,
    dismissTransientUi: dismissSheetTransientUi,
    onNavigateWikilink,
    onBeforeNavigate: flushCurrentSheetContent,
    sheetIndex: SHEET_INDEX,
    workbookRef,
  })

  return useSheetPointerHandlers({
    captureSheetKeyboard,
    commitExternalFormulaEditorInput,
    commitSheetTextInput,
    handleSheetWikilinkPointerDown,
    scheduleSelectionChromePatch,
    setSheetContextMenu,
    setWikilinkAutocomplete,
    sheetElementRef,
    sheetFocusRequestRef,
    sheetKeyboardCapturedRef,
    sheetPointerActiveRef,
    workbookRef,
  })
}

type SheetEditorPointerRuntime = ReturnType<typeof useSheetEditorPointerRuntime>

function guardSheetInteraction<Args extends unknown[]>(handler: (...args: Args) => void) {
  return (...args: Args) => {
    try {
      handler(...args)
    } catch (error) {
      if (!isReleasedWorkbookModelError(error)) throw error
      console.warn('[sheet-editor] Skipped stale workbook interaction:', error)
    }
  }
}

function useSheetEditorInteractionHandlers(
  options: Pick<SheetEditorClipboardRuntime, 'handleCopyCapture' | 'handleCutCapture' | 'handlePasteCapture'> &
    Pick<SheetEditorContextRuntime, 'handleContextMenuCapture'> &
    Pick<
      SheetEditorKeyboardInputRuntime,
      'handleBlurCapture' | 'handleInputCapture' | 'handleKeyDownCapture' | 'handleKeyUpCapture' | 'handleSheetKeyDown'
    > &
    SheetEditorPointerRuntime,
) {
  const {
    handleBlurCapture,
    handleContextMenuCapture,
    handleCopyCapture,
    handleCutCapture,
    handleInputCapture,
    handleKeyDownCapture,
    handleKeyUpCapture,
    handlePasteCapture,
    handlePointerDownCapture,
    handlePointerMoveCapture,
    handlePointerUpCapture,
    handleSheetKeyDown,
  } = options
  return useMemo(
    () => ({
    onBlurCapture: guardSheetInteraction(handleBlurCapture),
    onCopyCapture: guardSheetInteraction(handleCopyCapture),
    onCutCapture: guardSheetInteraction(handleCutCapture),
    onContextMenuCapture: guardSheetInteraction(handleContextMenuCapture),
    onInputCapture: guardSheetInteraction(handleInputCapture),
    onKeyDown: guardSheetInteraction(handleSheetKeyDown),
    onKeyDownCapture: guardSheetInteraction(handleKeyDownCapture),
    onKeyUpCapture: guardSheetInteraction(handleKeyUpCapture),
    onPasteCapture: guardSheetInteraction(handlePasteCapture),
    onPointerDownCapture: guardSheetInteraction(handlePointerDownCapture),
    onPointerMoveCapture: guardSheetInteraction(handlePointerMoveCapture),
    onPointerUpCapture: guardSheetInteraction(handlePointerUpCapture),
    }),
    [
    handleBlurCapture,
    handleContextMenuCapture,
    handleCopyCapture,
    handleCutCapture,
    handleInputCapture,
    handleKeyDownCapture,
    handleKeyUpCapture,
    handlePasteCapture,
    handlePointerDownCapture,
    handlePointerMoveCapture,
    handlePointerUpCapture,
    handleSheetKeyDown,
    ],
  )
}

export function useFormulaAutocompleteSelection(setFormulaAutocomplete: SheetEditorState['setFormulaAutocomplete']) {
  return useCallback(
    (index: number) => {
    setFormulaAutocomplete((current) => {
      if (!current) return null
      return { ...current, selectedIndex: index }
    })
    },
    [setFormulaAutocomplete],
  )
}

type SheetEditorInteractionOptions = {
  options: SheetEditorControllerOptions
  state: SheetEditorState
  workbookRuntime: SheetEditorWorkbookRuntime
  keyboardRuntime: SheetEditorKeyboardRuntime
  commitRuntime: SheetEditorCommitRuntime
  autocompleteRuntime: SheetEditorAutocompleteRuntime
  clipboardRuntime: SheetEditorClipboardRuntime
  contextRuntime: SheetEditorContextRuntime
}

export function useSheetEditorInteractionRuntime(runtime: SheetEditorInteractionOptions) {
  const {
  options, state, workbookRuntime, keyboardRuntime, commitRuntime, autocompleteRuntime, clipboardRuntime, contextRuntime,
} = runtime

  const keyboardInputRuntime = useSheetEditorKeyboardInputRuntime({
    ...state,
    ...workbookRuntime,
    ...keyboardRuntime,
    ...commitRuntime,
    ...autocompleteRuntime,
  })
  const pointerRuntime = useSheetEditorPointerRuntime({
    ...options,
    ...state,
    ...workbookRuntime,
    ...keyboardRuntime,
    ...commitRuntime,
  })
  return useSheetEditorInteractionHandlers({
    ...clipboardRuntime,
    ...contextRuntime,
    ...keyboardInputRuntime,
    ...pointerRuntime,
  })

}
