import { useCallback, useLayoutEffect, useRef } from 'react'
import type { FileDocument } from '../models/openDocument'
import type { DraftWorkspace } from './useDraftWorkspace'
import type { FileEntry } from '../types'
import { trackEvent } from '../lib/telemetry'

type FileAction = 'rename' | 'delete' | 'move' | 'save_as' | 'new_window' | 'history' | 'editor'
interface Options {
  drafts?: DraftWorkspace
  open: (entry: FileEntry) => Promise<void>
  activePath: { current: string | null }
  settle?: () => Promise<void>
}
const afterRender = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()))

/** Explicit file commands transfer one saved writer; a suggested folder is never a capability. */
export function useManagedFileCommands(options: Options) {
  const latest = useRef(options)
  useLayoutEffect(() => { latest.current = options }, [options])
  const running = useRef(false)
  return useCallback(async (action: FileAction, execute: () => unknown) => {
    if (running.current) return
    const drafts = latest.current.drafts
    const document = drafts?.active
    if (document?.kind === 'draft') return
    running.current = true
    try {
      if (document && drafts) {
        if (!await transferWriter(latest, document, drafts)) return
        trackEvent('document_draft_file_actions_opened', { action })
      }
      await execute()
    } catch (error) { drafts?.report(error) }
    finally { running.current = false }
  }, [])
}

async function transferWriter(latest: { current: Options }, document: FileDocument, drafts: DraftWorkspace): Promise<boolean> {
  await drafts.save(document.id)
  if (latest.current.drafts?.active?.id !== document.id) return false
  await drafts.close(document.id)
  await (latest.current.settle ?? afterRender)()
  await latest.current.open(document.entry)
  await (latest.current.settle ?? afterRender)()
  if (latest.current.drafts?.active || latest.current.activePath.current !== document.entry.path) throw new Error('DOCUMENT_COMMAND_CANCELLED')
  return true
}
