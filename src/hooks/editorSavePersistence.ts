import type { MutableRefObject } from 'react'
import { canWriteDocumentPath, type PersistenceScope } from '../utils/documentPathScope'
import type { EditorSaveConfig, Tab, PendingContent, PersistPendingContentParams, ReusableInFlightSaveParams, Translator } from './editorSaveTypes'

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}

function isInvalidPathSaveError(message: string): boolean {
  const normalized = message.toLowerCase()
  return (
    normalized.includes('os error 123') ||
    normalized.includes('filename, directory name, or volume label syntax is incorrect') ||
    normalized.includes('path is invalid on this platform')
  )
}

export function formatSaveFailureMessage(error: unknown, t: Translator): string {
  const message = errorMessage(error)
  if (isInvalidPathSaveError(message)) return t('save.error.invalidPath')
  return t('save.error.failed', { error: message })
}

export function resolveBufferedPath(path: string, resolvePath?: EditorSaveConfig['resolvePath']): string {
  return resolvePath?.(path) ?? path
}

async function resolvePersistPath(
  path: string,
  resolvePath?: EditorSaveConfig['resolvePath'],
  resolvePathBeforeSave?: EditorSaveConfig['resolvePathBeforeSave'],
): Promise<string> {
  const currentPath = resolveBufferedPath(path, resolvePath)
  return resolvePathBeforeSave ? resolvePathBeforeSave(currentPath) : currentPath
}

export function matchesPendingPath(
  pending: PendingContent | null,
  pathFilter?: string,
  resolvePath?: EditorSaveConfig['resolvePath'],
): pending is PendingContent {
  if (!pending) return false
  if (!pathFilter) return true
  return resolveBufferedPath(pending.path, resolvePath) === resolveBufferedPath(pathFilter, resolvePath)
}

export function matchesPendingContent(
  pending: PendingContent | null,
  path: string,
  content: string,
  resolvePath?: EditorSaveConfig['resolvePath'],
): pending is PendingContent {
  return matchesPendingPath(pending, path, resolvePath) && pending.content === content
}

function matchesPendingSnapshot(
  pending: PendingContent,
  snapshot: PendingContent,
  resolvePath?: EditorSaveConfig['resolvePath'],
): boolean {
  return matchesPendingContent(pending, snapshot.path, snapshot.content, resolvePath)
}

export function reusableInFlightSave({
  inFlightSave,
  pending,
  pathFilter,
  resolvePath,
}: ReusableInFlightSaveParams): Promise<boolean> | null {
  if (!inFlightSave) return null
  if (!matchesPendingPath(inFlightSave.pending, pathFilter, resolvePath)) return null
  if (!matchesPendingSnapshot(inFlightSave.pending, pending, resolvePath)) return null
  return inFlightSave.promise
}

export async function persistResolvedContent(options: {
  path: string
  content: string
  saveDocument: (path: string, content: string) => Promise<void>
  onBeforePersist?: EditorSaveConfig['onBeforePersist']
  resolvePath?: EditorSaveConfig['resolvePath']
  resolvePathBeforeSave?: EditorSaveConfig['resolvePathBeforeSave']
  persistenceScopeRef: MutableRefObject<PersistenceScope | undefined>
}): Promise<string | null> {
  const {
  path,
  content,
  saveDocument,
  onBeforePersist,
  resolvePath,
  resolvePathBeforeSave,
  persistenceScopeRef,
  } = options
  const targetPath = await resolvePersistPath(path, resolvePath, resolvePathBeforeSave)
  if (!canWriteDocumentPath(targetPath, persistenceScopeRef.current ?? '')) return null
  onBeforePersist?.(targetPath)
  await saveDocument(targetPath, content)
  return targetPath
}

export function applyTabContent(setTabs: EditorSaveConfig['setTabs'], path: string, content: string): void {
  setTabs((prev: Tab[]) => {
    let changed = false
    const next = prev.map((t) => {
      if (t.entry.path !== path) return t
      if (t.content === content) return t
      changed = true
      return { ...t, content }
    })
    return changed ? next : prev
  })
}

export async function persistPendingContent(options: PersistPendingContentParams): Promise<boolean> {
  const { pending, pendingContentRef, saveDocument, onBeforePersist, onDocumentPersisted, resolvePath, resolvePathBeforeSave, persistenceScopeRef } = options
  const { path, content } = pending
  const targetPath = await persistResolvedContent({
    path,
    content,
    saveDocument,
    onBeforePersist,
    resolvePath,
    resolvePathBeforeSave,
    persistenceScopeRef,
  })
  if (targetPath === null) {
    if (pendingContentRef.current === pending) pendingContentRef.current = null
    return false
  }
  if (!matchesPendingContent(pendingContentRef.current, targetPath, content, resolvePath)) {
    return false
  }
  pendingContentRef.current = null
  onDocumentPersisted?.(targetPath, content)
  return true
}

