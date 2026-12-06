import { isDocumentExitPending } from '../lib/documentExitGuard'
import { buildDocumentMenuState, publishDocumentMenuState, type DocumentMenuContext } from './documentMenuState'
import type { AppLocale } from '../lib/i18n'
import { useEffect, useMemo, useRef, useState } from 'react'
import { isTauri } from '../mock-tauri/index'
import {
  APP_COMMAND_EVENT_NAME,
  executeAppCommand,
  isAppCommandId,
  type AppCommandHandlers,
} from './appCommandDispatcher'
import {
  DOCUMENT_LIST_SEARCH_AVAILABILITY_EVENT,
  dispatchDocumentListSearchToggle,
  readDocumentListSearchAvailability,
} from '../utils/documentListSearchEvents'
import {
  EDITOR_FIND_AVAILABILITY_EVENT,
  readEditorFindAvailability,
} from '../utils/editorFindEvents'
import { cleanupTauriEventListener, type TauriUnlisten } from '../utils/tauriEventCleanup'

const DOCUMENT_LIST_SEARCH_MENU_ID = "edit-toggle-document-list-search"

export interface MenuEventHandlers extends AppCommandHandlers {
  menuContext?: DocumentMenuContext
  locale?: AppLocale
  activeTabPath: string | null
  modifiedCount?: number
  conflictCount?: number
  hasRestorableDeletedDocument?: boolean
  hasNoRemote?: boolean
}

interface MenuStatePayload {
  hasActiveDocument: boolean
  hasModifiedFiles?: boolean
  hasConflicts?: boolean
  hasRestorableDeletedDocument?: boolean
  hasNoRemote?: boolean
  documentListSearchEnabled?: boolean
  editorFindEnabled?: boolean
}

function readCustomEventDetail(event: Event): string | null {
  if (!(event instanceof CustomEvent) || typeof event.detail !== 'string') {
    return null
  }
  return event.detail
}

function createWindowCommandListener(
  dispatch: (id: string) => void,
): (event: Event) => void {
  return (event: Event) => {
    if (isDocumentExitPending()) return
    const detail = readCustomEventDetail(event)
    if (detail) {
      dispatch(detail)
    }
  }
}

function syncNativeMenuState(state: MenuStatePayload): void {
  if (!isTauri()) return

  import('@tauri-apps/api/core')
    .then(({ invoke }) => invoke('update_menu_state', { state }))
    .catch((err) => console.warn('[menu] Failed to sync native menu state:', err))
}

function useNativeMenuEventListener(handlersRef: { current: MenuEventHandlers }) {
  useEffect(() => {
    if (!isTauri()) return

    let disposed = false
    let unlisten: TauriUnlisten | null = null

    import('@tauri-apps/api/event')
      .then(async ({ listen }) => {
        const teardown = await listen<string>('menu-event', (event) => {
          dispatchMenuEvent(event.payload, handlersRef.current)
        })

        if (disposed) {
          cleanupTauriEventListener(teardown)
          return
        }

        unlisten = teardown
      })
      .catch(() => {
        /* not in Tauri */
      })

    return () => {
      disposed = true
      cleanupTauriEventListener(unlisten)
    }
  }, [handlersRef])
}

function useWindowAppCommandListener(handlersRef: { current: MenuEventHandlers }) {
  useEffect(() => {
    const handleCommandEvent = createWindowCommandListener((detail) => {
      if (isAppCommandId(detail)) {
        executeAppCommand(detail, handlersRef.current, 'app-event')
      }
    })

    window.addEventListener(APP_COMMAND_EVENT_NAME, handleCommandEvent)
    return () => window.removeEventListener(APP_COMMAND_EVENT_NAME, handleCommandEvent)
  }, [handlersRef])
}

function useTestMenuCommandBridge(handlersRef: { current: MenuEventHandlers }) {
  useEffect(() => {
    const bridge = (id: string) => {
      dispatchMenuEvent(id, handlersRef.current)
    }

    window.__inkTest = {
      ...window.__inkTest,
      dispatchBrowserMenuCommand: bridge,
    }

    return () => {
      if (window.__inkTest?.dispatchBrowserMenuCommand === bridge) {
        delete window.__inkTest.dispatchBrowserMenuCommand
      }
    }
  }, [handlersRef])
}

function useNativeMenuStateSync(state: MenuStatePayload) {
  useEffect(() => {
    syncNativeMenuState(state)
  }, [state])
}

function useAvailabilityMenuState(
  eventName: string,
  readAvailability: (event: Event) => boolean | null,
) {
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    const handleAvailabilityEvent = (event: Event) => {
      const nextEnabled = readAvailability(event)
      if (nextEnabled !== null) setEnabled(nextEnabled)
    }

    window.addEventListener(eventName, handleAvailabilityEvent)
    return () => window.removeEventListener(eventName, handleAvailabilityEvent)
  }, [eventName, readAvailability])

  return enabled
}

/** Dispatch a Tauri menu event ID to the matching handler. Exported for testing. */
export function dispatchMenuEvent(id: string, h: MenuEventHandlers): void {
  if (isDocumentExitPending()) return
  if (id === DOCUMENT_LIST_SEARCH_MENU_ID) {
    dispatchDocumentListSearchToggle()
    return
  }
  if (!isAppCommandId(id)) return
  executeAppCommand(id, h, 'native-menu')
}

function countHasItems(count?: number): boolean | undefined {
  return count != null ? count > 0 : undefined
}

/** Listen for native macOS menu events and dispatch them to the appropriate handlers. */
export function useMenuEvents(handlers: MenuEventHandlers) {
  const ref = useRef(handlers)
  const documentListSearchEnabled = useAvailabilityMenuState(
    DOCUMENT_LIST_SEARCH_AVAILABILITY_EVENT,
    readDocumentListSearchAvailability,
  )
  const editorFindEnabled = useAvailabilityMenuState(
    EDITOR_FIND_AVAILABILITY_EVENT,
    readEditorFindAvailability,
  )
  const hasActiveDocument = handlers.activeTabPath !== null
  const hasModifiedFiles = countHasItems(handlers.modifiedCount)
  const hasConflicts = countHasItems(handlers.conflictCount)
  const hasRestorableDeletedDocument = handlers.hasRestorableDeletedDocument
  const hasNoRemote = handlers.hasNoRemote
  const nextDocumentState = buildDocumentMenuState(handlers.locale ?? 'en', hasActiveDocument, handlers.menuContext)
  nextDocumentState.enabled["edit-find-in-document"] = editorFindEnabled
  nextDocumentState.enabled["edit-replace-in-document"] = editorFindEnabled && Boolean(handlers.onReplaceInDocument)
  nextDocumentState.enabled['git-commit-push'] &&= Boolean(hasModifiedFiles)
  nextDocumentState.enabled['git-resolve-conflicts'] &&= Boolean(hasConflicts)
  nextDocumentState.enabled['git-add-remote'] &&= Boolean(hasNoRemote)
  nextDocumentState.enabled["document-restore-deleted"] &&= Boolean(hasRestorableDeletedDocument)
  const documentStateJson = JSON.stringify(nextDocumentState)
  const documentState = useMemo(() => JSON.parse(documentStateJson) as ReturnType<typeof buildDocumentMenuState>, [documentStateJson])
  useEffect(() => { publishDocumentMenuState(documentState) }, [documentState])
  const menuState = useMemo(() => ({
    ...documentState,
    hasActiveDocument,
    hasModifiedFiles,
    hasConflicts,
    hasRestorableDeletedDocument,
    hasNoRemote,
    documentListSearchEnabled,
    editorFindEnabled,
  }), [
    documentState,
    hasActiveDocument,
    hasModifiedFiles,
    hasConflicts,
    hasRestorableDeletedDocument,
    hasNoRemote,
    documentListSearchEnabled,
    editorFindEnabled,
  ])

  useEffect(() => {
    ref.current = handlers
  }, [handlers])

  useNativeMenuEventListener(ref)
  useWindowAppCommandListener(ref)
  useTestMenuCommandBridge(ref)
  useNativeMenuStateSync(menuState)
}
