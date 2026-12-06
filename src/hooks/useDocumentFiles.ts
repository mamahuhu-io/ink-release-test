import { useCallback, useEffect, useRef, useState } from 'react'
import type { FileEntry } from '../types'
import { trackEvent } from '../lib/telemetry'
import { workspaceIdentityFromDocumentRoot } from '../utils/workspaces'
import { documentDirectory } from '../utils/documentDirectory'

interface DocumentFilesOptions {
  scope: string
  roots?: string[]
  activePath: string | null
  pickOpen: () => Promise<string | null>
  pickSave: (path: string) => Promise<string | null>
  saveAll: () => Promise<void>
  authorizeFile: (path: string) => Promise<string>
  read: (path: string, scope: string) => Promise<string>
  write: (path: string, content: string, scope: string) => Promise<void>
  loadEntry: (path: string, scope: string) => Promise<FileEntry>
  open: (entry: FileEntry) => Promise<void>
  reportError: (error: unknown) => void
}

interface PreparedDocument { scope: string; entry: FileEntry }

function scopeLabel(scope: string): string {
  return scope.split('/').filter(Boolean).at(-1) ?? scope
}

async function selectDocumentPath(current: DocumentFilesOptions, saveCopy: boolean, suppliedPath?: string): Promise<string | null> {
  if (suppliedPath) return suppliedPath
  if (!saveCopy) return current.pickOpen()
  if (!current.activePath) return null
  return current.pickSave(current.activePath)
}

async function prepareDocument(current: DocumentFilesOptions, path: string, saveCopy: boolean): Promise<PreparedDocument> {
  await current.saveAll()
  const content = saveCopy && current.activePath
    ? await current.read(current.activePath, documentDirectory(current.activePath, [current.scope, ...(current.roots ?? [])]))
    : null
  const authorizedPath = await current.authorizeFile(path)
  const scope = documentDirectory(authorizedPath, [current.scope, ...(current.roots ?? [])])
  if (content !== null) await current.write(authorizedPath, content, scope)
  const loaded = await current.loadEntry(authorizedPath, scope)
  const entry = { ...loaded, workspace: workspaceIdentityFromDocumentRoot({ path: scope, label: scopeLabel(scope) }) }
  return { scope, entry }
}

/** Picker and OS requests share the same save, scope and activation boundary. */
export function useDocumentFiles(options: DocumentFilesOptions) {
  const latest = useRef(options)
  useEffect(() => { latest.current = options })
  const tail = useRef(Promise.resolve())
  const [requestCount, setRequestCount] = useState(0)

  const perform = useCallback(async (saveCopy: boolean, suppliedPath?: string) => {
    const current = latest.current
    const path = await selectDocumentPath(current, saveCopy, suppliedPath)
    if (!path) return
    const prepared = await prepareDocument(current, path, saveCopy)
    await current.open(prepared.entry)
    if (!suppliedPath) trackEvent(saveCopy ? 'document_saved_as' : 'document_opened_from_picker')
  }, [])

  const run = useCallback((saveCopy: boolean, path?: string) => {
    setRequestCount(count => count + 1)
    const operation = tail.current.then(() => perform(saveCopy, path))
    tail.current = operation.catch(() => {}).finally(() => setRequestCount(count => count - 1))
    return operation
  }, [perform])
  const reportError = useCallback((error: unknown) => latest.current.reportError(error), [])
  return {
    openFile: useCallback(() => run(false).catch(reportError), [run, reportError]),
    openPath: useCallback((path: string) => run(false, path), [run]),
    saveAs: useCallback(() => run(true).catch(reportError), [run, reportError]),
    openingFile: requestCount > 0,
  }
}
