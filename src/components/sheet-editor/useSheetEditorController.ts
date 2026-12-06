import { useFormulaAutocompleteSelection, useSheetEditorInteractionRuntime } from './sheetEditorControllerInteractions'
import { useMemo, useRef, useState } from 'react'
import type { MutableRefObject } from 'react'
import type { AppLocale } from '../../lib/i18n'
import { buildRawEditorBaseItems } from '../../utils/rawEditorUtils'
import type { SheetContextMenuState } from '../../utils/sheetContextMenuState'
import { buildTypeEntryMap } from '../../utils/typeColors'
import type { FileEntry } from '../../types'
import type {
  FormulaAutocompleteState,
  SheetWikilinkAutocompleteState,
} from './sheetEditorHelpers'
import { useSheetCellInputCommit } from './useSheetCellInputCommit'
import { useSheetClipboardActions } from './useSheetClipboardActions'
import { useSheetContextMenuActions } from './useSheetContextMenuActions'
import { useSheetContextMenuCapture } from './useSheetContextMenuCapture'
import { useSheetExternalFormulaResolution } from './useSheetExternalFormulaResolution'
import { useGuardedWorkbookFocus } from './useGuardedWorkbookFocus'
import { useSheetInlineAutocompletes } from './useSheetInlineAutocompletes'
import { useSheetKeyboardFocus } from './useSheetKeyboardFocus'
import { useSheetPointerCoordinatePatching } from './useSheetPointerCoordinatePatching'
import { useSheetSelectionChrome } from './useSheetSelectionChrome'
import { useSheetWorkbookController } from './useSheetWorkbookController'

export interface SheetEditorControllerOptions {
  content: string
  entries: FileEntry[]
  flushContentRef?: MutableRefObject<((path: string) => void) | null>
  locale: AppLocale
  onContentChange: (path: string, content: string) => void
  onNavigateWikilink?: (target: string) => void
  path: string
  sourceEntry: FileEntry | null
  documentRootPath: string
}

function useSheetEditorState(entries: FileEntry[]) {
  const [formulaAutocomplete, setFormulaAutocomplete] = useState<FormulaAutocompleteState | null>(null)
  const [wikilinkAutocomplete, setWikilinkAutocomplete] = useState<SheetWikilinkAutocompleteState | null>(null)
  const [sheetContextMenu, setSheetContextMenu] = useState<SheetContextMenuState | null>(null)
  const formulaInputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null)
  const wikilinkInputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null)
  const pendingExternalFormulaCommitRef = useRef(0)
  const sheetElementRef = useRef<HTMLDivElement | null>(null)
  const typeEntryMap = useMemo(() => buildTypeEntryMap(entries), [entries])
  const wikilinkBaseItems = useMemo(() => buildRawEditorBaseItems(entries), [entries])

  return {
    formulaAutocomplete,
    formulaInputRef,
    pendingExternalFormulaCommitRef,
    setFormulaAutocomplete,
    setSheetContextMenu,
    setWikilinkAutocomplete,
    sheetContextMenu,
    sheetElementRef,
    typeEntryMap,
    wikilinkAutocomplete,
    wikilinkBaseItems,
    wikilinkInputRef,
  }
}

export type SheetEditorState = ReturnType<typeof useSheetEditorState>

function useSheetEditorWorkbookRuntime(
  options: Pick<SheetEditorControllerOptions, 'content' | 'entries' | 'onContentChange' | 'path' | 'sourceEntry'> &
    Pick<SheetEditorState, 'pendingExternalFormulaCommitRef' | 'sheetElementRef'>,
) {
  const { content, entries, onContentChange, path, sourceEntry, pendingExternalFormulaCommitRef, sheetElementRef } =
    options
  const {
        buildLiveExternalFormulaContext,
        externalFormulaContextForBuild,
        nativeExternalFormulaInputsForBuild,
        shouldWaitForInitialExternalFormulaResolution,
      } = useSheetExternalFormulaResolution({
        content,
        entries,
        path,
        sourceEntry,
      })

      const workbookRuntime = useSheetWorkbookController({
        content,
        externalFormulaContextForBuild,
        nativeExternalFormulaInputsForBuild,
        onContentChange,
        path,
        pendingExternalFormulaCommitRef,
        shouldWaitForInitialExternalFormulaResolution,
      })
      const scheduleSelectionChromePatch = useSheetSelectionChrome({
        refreshWorkbook: workbookRuntime.refreshWorkbook,
        sheetElementRef,
        workbook: workbookRuntime.workbook,
      })
      const sheetPointerActiveRef = useSheetPointerCoordinatePatching({
        sheetElementRef,
      })

      return {
        ...workbookRuntime,
        buildLiveExternalFormulaContext,
        scheduleSelectionChromePatch,
        sheetPointerActiveRef,
      }
    }

    export type SheetEditorWorkbookRuntime = ReturnType<typeof useSheetEditorWorkbookRuntime>

    function useSheetEditorKeyboardRuntime({
      scheduleSelectionChromePatch,
      setFormulaAutocomplete,
      setSheetContextMenu,
      setWikilinkAutocomplete,
      sheetElementRef,
    }: Pick<SheetEditorWorkbookRuntime, 'scheduleSelectionChromePatch'> &
      Pick<
        SheetEditorState,
        'setFormulaAutocomplete' | 'setSheetContextMenu' | 'setWikilinkAutocomplete' | 'sheetElementRef'
      >) {
      return useSheetKeyboardFocus({
        scheduleSelectionChromePatch,
        setFormulaAutocomplete,
        setSheetContextMenu,
        setWikilinkAutocomplete,
        sheetElementRef,
      })
    }

    export type SheetEditorKeyboardRuntime = ReturnType<typeof useSheetEditorKeyboardRuntime>

    function useSheetEditorContextRuntime(
      options: Pick<SheetEditorKeyboardRuntime, 'captureSheetKeyboard'> &
        Pick<
          SheetEditorWorkbookRuntime,
          'refreshWorkbook' | 'scheduleSelectionChromePatch' | 'scheduleSerialize' | 'workbookRef'
        > &
        Pick<SheetEditorState, 'setSheetContextMenu' | 'sheetElementRef'>,
    ) {
      const {
      captureSheetKeyboard,
      refreshWorkbook,
      scheduleSelectionChromePatch,
      scheduleSerialize,
      setSheetContextMenu,
      sheetElementRef,
      workbookRef,
  } = options
  const contextActions = useSheetContextMenuActions({
    refreshWorkbook,
    scheduleSelectionChromePatch,
    scheduleSerialize,
    setSheetContextMenu,
    workbookRef,
  })
  const handleContextMenuCapture = useSheetContextMenuCapture({
    captureSheetKeyboard,
    setSheetContextMenu,
    sheetElementRef,
    workbookRef,
  })

  return { ...contextActions, handleContextMenuCapture }
}

function useSheetEditorCommitRuntime(
  options: Pick<SheetEditorControllerOptions, 'flushContentRef'> &
    Pick<SheetEditorState, 'pendingExternalFormulaCommitRef' | 'sheetElementRef'> &
    Pick<
      SheetEditorWorkbookRuntime,
      | 'buildLiveExternalFormulaContext'
      | 'cancelScheduledSerialize'
      | 'refreshWorkbook'
      | 'scheduleSelectionChromePatch'
      | 'scheduleSerialize'
      | 'serializeCurrentWorkbook'
      | 'workbookRef'
    >,
) {
  const {
    buildLiveExternalFormulaContext,
    cancelScheduledSerialize,
    flushContentRef,
    pendingExternalFormulaCommitRef,
    refreshWorkbook,
    scheduleSelectionChromePatch,
    scheduleSerialize,
    serializeCurrentWorkbook,
    sheetElementRef,
    workbookRef,
  } = options
  return useSheetCellInputCommit({
    buildLiveExternalFormulaContext,
    cancelScheduledSerialize,
    flushContentRef,
    pendingExternalFormulaCommitRef,
    refreshWorkbook,
    scheduleSelectionChromePatch,
    scheduleSerialize,
    serializeCurrentWorkbook,
    sheetElementRef,
    workbookRef,
  })
}

export type SheetEditorCommitRuntime = ReturnType<typeof useSheetEditorCommitRuntime>

function useSheetEditorClipboardRuntime(
  options: Pick<SheetEditorCommitRuntime, 'writeCellInputAt'> &
    Pick<
      SheetEditorWorkbookRuntime,
      'refreshWorkbook' | 'scheduleSelectionChromePatch' | 'scheduleSerialize' | 'workbookRef'
    > &
    Pick<SheetEditorState, 'setFormulaAutocomplete' | 'setSheetContextMenu' | 'setWikilinkAutocomplete'>,
) {
  const {
    refreshWorkbook,
    scheduleSelectionChromePatch,
    scheduleSerialize,
    setFormulaAutocomplete,
    setSheetContextMenu,
    setWikilinkAutocomplete,
    workbookRef,
    writeCellInputAt,
  } = options
  return useSheetClipboardActions({
    refreshWorkbook,
    scheduleSelectionChromePatch,
    scheduleSerialize,
    setFormulaAutocomplete,
    setSheetContextMenu,
    setWikilinkAutocomplete,
    workbookRef,
    writeCellInputAt,
  })
}

function useSheetEditorAutocompleteRuntime(
  options: Pick<SheetEditorControllerOptions, 'entries' | 'locale' | 'sourceEntry' | 'documentRootPath'> &
    Pick<SheetEditorCommitRuntime, 'commitSelectedCellInput'> &
    Pick<SheetEditorWorkbookRuntime, 'refreshWorkbook' | 'scheduleSerialize' | 'workbookRef'> &
    Pick<
      SheetEditorState,
      | 'formulaAutocomplete'
      | 'formulaInputRef'
      | 'setFormulaAutocomplete'
      | 'setWikilinkAutocomplete'
      | 'sheetElementRef'
      | 'typeEntryMap'
      | 'wikilinkAutocomplete'
      | 'wikilinkBaseItems'
      | 'wikilinkInputRef'
    >,
) {
  return useSheetInlineAutocompletes(options)
}

export type SheetEditorAutocompleteRuntime = ReturnType<typeof useSheetEditorAutocompleteRuntime>

export type SheetEditorClipboardRuntime = ReturnType<typeof useSheetEditorClipboardRuntime>
export type SheetEditorContextRuntime = ReturnType<typeof useSheetEditorContextRuntime>

function useSheetEditorGuardedKeyboardRuntime(state: SheetEditorState, workbookRuntime: SheetEditorWorkbookRuntime) {
  const keyboardRuntime = useSheetEditorKeyboardRuntime({
    ...workbookRuntime,
    ...state,
  })
  useGuardedWorkbookFocus({
    onWorkbookFocusBlocked: keyboardRuntime.releaseSheetKeyboard,
    sheetFocusSuppressedRef: keyboardRuntime.sheetFocusSuppressedRef,
    sheetElementRef: state.sheetElementRef,
    sheetKeyboardCapturedRef: keyboardRuntime.sheetKeyboardCapturedRef,
  })
  return keyboardRuntime
}

export function useSheetEditorController(options: SheetEditorControllerOptions) {
  const state = useSheetEditorState(options.entries)
  const selectFormulaAutocompleteIndex = useFormulaAutocompleteSelection(state.setFormulaAutocomplete)
  const workbookRuntime = useSheetEditorWorkbookRuntime({
    ...options,
    ...state,
  })
  const keyboardRuntime = useSheetEditorGuardedKeyboardRuntime(state, workbookRuntime)
  const contextRuntime = useSheetEditorContextRuntime({
    ...keyboardRuntime,
    ...workbookRuntime,
    ...state,
  })
  const commitRuntime = useSheetEditorCommitRuntime({
    ...options,
    ...state,
    ...workbookRuntime,
  })
  const clipboardRuntime = useSheetEditorClipboardRuntime({
    ...state,
    ...workbookRuntime,
    ...commitRuntime,
  })
  const autocompleteRuntime = useSheetEditorAutocompleteRuntime({
    ...options,
    ...state,
    ...workbookRuntime,
    ...commitRuntime,
  })
  const interactionHandlers = useSheetEditorInteractionRuntime({
    options,
    state,
    workbookRuntime,
    keyboardRuntime,
    commitRuntime,
    autocompleteRuntime,
    clipboardRuntime,
    contextRuntime,
  })

  return {
    ...state,
    ...workbookRuntime,
    ...contextRuntime,
    ...commitRuntime,
    ...autocompleteRuntime,
    interactionHandlers,
    selectFormulaAutocompleteIndex,
    sheetKeyboardActive: keyboardRuntime.sheetKeyboardActive,
  }
}
