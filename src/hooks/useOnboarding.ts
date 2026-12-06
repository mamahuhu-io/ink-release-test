import type { DocumentLocations } from '../utils/documentLocationsStore'
import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import { APP_STORAGE_KEYS, getAppStorageItem } from '../constants/appStorage'
import { labelFromPath } from '../utils/folderLabels'
import { formatFolderPickerActionError, isNativeFolderPickerBlockedError, pickFolder } from '../utils/folderPicker'

import { createTranslator, type AppLocale } from '../lib/i18n'

type OnboardingState =
  | { status: 'loading' }
  | { status: 'welcome' }
  | { status: 'folder-missing'; documentRootPath: string }
  | { status: 'ready'; documentRootPath: string }

type CreatingAction = 'empty' | null
type RegisterFolder = (
  documentRootPath: string,
  label: string,
  options?: { verifyAvailability?: boolean },
) => Promise<void>
type SetError = Dispatch<SetStateAction<string | null>>
type SetCreatingAction = Dispatch<SetStateAction<CreatingAction>>

interface OnboardingOptions {
  locale?: AppLocale
  registerFolder?: RegisterFolder
}

interface ReadyFolderHandlerOptions {
  t: ReturnType<typeof createTranslator>
  registerFolder?: RegisterFolder
  setError: SetError
  setState: Dispatch<SetStateAction<OnboardingState>>
}

interface CreateFolderHandlerOptions extends ReadyFolderHandlerOptions {
  setCreatingAction: SetCreatingAction
}

function tauriCall<T>(command: string, args: Record<string, unknown>): Promise<T> {
  return isTauri() ? invoke<T>(command, args) : mockInvoke<T>(command, args)
}

async function selectedFolderExists(path: string): Promise<boolean> {
  return Boolean(path) && await tauriCall<boolean>('check_document_root_exists', { path })
}

function unresolvedFolderState(path: string): OnboardingState {
  return path ? { status: 'ready', documentRootPath: path } : { status: 'welcome' }
}

function wasDismissed(): boolean {
  try {
    return getAppStorageItem('welcomeDismissed') === '1'
  } catch {
    return false
  }
}

function markDismissed(): void {
  try {
    localStorage.setItem(APP_STORAGE_KEYS.welcomeDismissed, '1')
  } catch {
    // localStorage may be unavailable in some contexts
  }
}

async function clearMissingSelectedFolder(missingPath: string): Promise<boolean> {
  try {
    const list = await tauriCall<DocumentLocations>('load_document_locations', {})
    if (!list || list.selected_root !== missingPath) return false
    await tauriCall('save_document_locations', {
      locations: { recent_folders: list.recent_folders, selected_root: null },
      expectedFolders: list.recent_folders,
      updateSelection: true,
      selectionCondition: missingPath,
    })
    return true
  } catch (error) {
    void error
    // Best effort only — onboarding should still proceed
    return false
  }
}

function markDocumentRootReady(
  setState: Dispatch<SetStateAction<OnboardingState>>,
  documentRootPath: string,
) {
  markDismissed()
  setState({ status: 'ready', documentRootPath })
}

function formatOnboardingRegistrationError({
  action,
  err,
}: {
  action: string
  err: unknown
}): string {
  const message =
    typeof err === 'string'
      ? err
      : err instanceof Error
        ? err.message
        : `${err}`

  return message ? `${action}: ${message}` : action
}

async function registerFolderSelection(
  registerFolder: RegisterFolder | undefined,
  documentRootPath: string,
  options?: { verifyAvailability?: boolean },
): Promise<void> {
  if (!registerFolder) {
    return
  }

  const label = labelFromPath(documentRootPath)
  if (options) {
    await registerFolder(documentRootPath, label, options)
    return
  }

  await registerFolder(documentRootPath, label)
}

async function pickFolderWithOnboardingError({
  action,
  setError,
  title,
  restartMessage,
}: {
  action: string
  setError: SetError
  title: string
  restartMessage: string
}): Promise<string | null> {
  setError(null)

  try {
    return await pickFolder(title)
  } catch (err) {
    setError(isNativeFolderPickerBlockedError(err) ? restartMessage : formatFolderPickerActionError(action, err))
    return null
  }
}

function useCreateFolderHandler(
  options: CreateFolderHandlerOptions,
) {
  return useCallback(async () => {
    const path = await pickFolderWithOnboardingError({
      action: options.t('document.error.chooseFolder'),
      setError: options.setError,
      title: options.t('document.createFolder'),
      restartMessage: options.t('document.error.restartFolderPicker'),
    })
    if (!path) return

    try {
      options.setCreatingAction('empty')
      const documentRootPath = await tauriCall<string>('create_document_folder', { targetPath: path })
      try {
        await registerFolderSelection(options.registerFolder, documentRootPath, { verifyAvailability: false })
      } catch (err) {
        options.setError(formatOnboardingRegistrationError({
          action: options.t('document.error.registerFolder'),
          err,
        }))
        return
      }
      markDocumentRootReady(options.setState, documentRootPath)
    } catch (err) {
      options.setError(formatOnboardingRegistrationError({ action: options.t('document.error.createFolder'), err }))
    } finally {
      options.setCreatingAction(null)
    }
  }, [options])
}

function useOpenFolderHandler(
  options: ReadyFolderHandlerOptions,
) {
  return useCallback(async () => {
    const path = await pickFolderWithOnboardingError({
      action: options.t('document.error.openFolder'),
      setError: options.setError,
      title: options.t('document.openFolder'),
      restartMessage: options.t('document.error.restartFolderPicker'),
    })
    if (!path) return

    try {
      await registerFolderSelection(options.registerFolder, path)
    } catch (err) {
      options.setError(formatOnboardingRegistrationError({
        action: options.t('document.error.openFolder'),
        err,
      }))
      return
    }

    markDocumentRootReady(options.setState, path)
  }, [options])
}

export function useOnboarding(
  initialDocumentRootPath: string,
  options: OnboardingOptions = {},
  initialRootResolved = true,
) {
  const [state, setState] = useState<OnboardingState>({ status: 'loading' })
  const [creatingAction, setCreatingAction] = useState<CreatingAction>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    if (!initialRootResolved) {
      return () => { cancelled = true }
    }

    async function check() {
      try {
        const exists = await selectedFolderExists(initialDocumentRootPath)

        if (cancelled) return

        if (exists) {
          setState({ status: 'ready', documentRootPath: initialDocumentRootPath })
          return
        }

        const missingWasSelectedRoot = await clearMissingSelectedFolder(initialDocumentRootPath)
        if (cancelled) return

        if (wasDismissed() && missingWasSelectedRoot) {
          // Only show folder-missing when a previously selected document root truly disappeared.
          setState({ status: 'folder-missing', documentRootPath: initialDocumentRootPath })
        } else {
          setState({ status: 'welcome' })
        }
      } catch (error) {
        void error
        // If commands fail (e.g. mock mode), just proceed
        if (!cancelled) setState(unresolvedFolderState(initialDocumentRootPath))
      }
    }

    check()
    return () => { cancelled = true }
  }, [initialDocumentRootPath, initialRootResolved])

  const handleCreateFolder = useCreateFolderHandler({
    t: createTranslator(options.locale),
    registerFolder: options.registerFolder,
    setCreatingAction,
    setError,
    setState,
  })

  const handleOpenFolder = useOpenFolderHandler({
    t: createTranslator(options.locale),
    registerFolder: options.registerFolder,
    setError,
    setState,
  })

  const handleDismiss = useCallback(() => {
    markDismissed()
    setState({ status: 'ready', documentRootPath: initialDocumentRootPath })
  }, [initialDocumentRootPath])

  const resolvedState = initialRootResolved ? state : { status: 'loading' as const }

  return {
    state: resolvedState,
    creating: creatingAction !== null,
    error,
    handleCreateFolder,
    handleOpenFolder,
    handleDismiss,
  }
}
