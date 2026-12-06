import { useDraftCloseLifecycle } from './useDraftCloseLifecycle'
import type { DraftCloseChoice } from '../lib/draftClosePlan'
import type { FileEntry } from '../types'
import { saveDocumentDraft, acknowledgeDocumentDraft } from '../utils/documentDrafts'
import { firstSaveDraft } from '../lib/draftFirstSave'
import { draftImageUrls, rewriteDraftAssets } from '../lib/draftAssetLinks'
import { uploadImageFile } from './useImageDrop'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { DraftBuffer } from '../lib/draftBuffer'
import { draftBackend } from '../lib/draftBackend'
import { trackEvent } from '../lib/telemetry'
import { buildDocumentContent } from './documentCreationContent'
import type { DraftDocument, OpenDocument } from '../models/openDocument'

const SESSION = 'ink:draft-session:v1'

function readDraftSession(report: (error: unknown) => void): { active?: unknown; order: string[] } {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(SESSION) ?? 'null')
    const active = saved && typeof saved === 'object' ? Reflect.get(saved, 'active') : null
    const order = saved && typeof saved === 'object' ? Reflect.get(saved, 'order') : null
    return { active, order: Array.isArray(order) ? order.filter((id): id is string => typeof id === 'string') : [] }
  } catch (error) { report(error); return { order: [] } }
}

function writeDraftSession(active: string | null, ids: Iterable<string>, report: (error: unknown) => void) {
  try { localStorage.setItem(SESSION, JSON.stringify({ active, order: [...ids] })) }
  catch (error) { report(error) }
}

function addRestoredBuffers(buffers: Map<string, DraftBuffer>, snapshots: ConstructorParameters<typeof DraftBuffer>[0][], order: string[]) {
  const recovered = new Map(snapshots.map(snapshot => [snapshot.id, snapshot]))
  for (const id of [...order, ...recovered.keys()]) {
    const snapshot = recovered.get(id)
    if (snapshot && !buffers.has(id)) buffers.set(id, new DraftBuffer(snapshot))
  }
}


export function useDraftWorkspace(options: { enabled: boolean; restoreDrafts?: boolean; suggestedDirectory: string; beforeCreate: () => Promise<void>; report: (error: unknown) => void;
  pickSave?: (document: DraftDocument, hint: string | null) => Promise<string | null>;
  confirmReplace?: (path: string) => Promise<boolean>;
  onSaved?: (entry: FileEntry) => Promise<void>;
  chooseClose?: (document: OpenDocument) => Promise<DraftCloseChoice>;
}) {
  const latest = useRef(options)
  useLayoutEffect(() => { latest.current = options }, [options])
  const buffers = useRef(new Map<string, DraftBuffer>())
  const uploads = useRef(new Map<string, Set<Promise<string>>>())
  const serializers = useRef(new Map<string, () => string>())
  const [documents, setDocuments] = useState<OpenDocument[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const activeIdRef = useRef<string | null>(null)
  useLayoutEffect(() => { activeIdRef.current = activeId }, [activeId])
  const saving = useRef(new Map<string, Promise<void>>())
  const [savingIds, setSavingIds] = useState<string[]>([])
  const blocked = useRef(new Set<string>())
  const [ready, setReady] = useState(false)
  const activation = useRef(0)
  const creationQueue = useRef<Promise<void>>(Promise.resolve())
  const publish = useCallback(() => setDocuments([...buffers.current.values()].map(buffer => buffer.document)), [])
  const select = useCallback((id: string | null) => {
    activation.current += 1
    activeIdRef.current = id
    setActiveId(id)
    if (latest.current.restoreDrafts !== false) writeDraftSession(id, buffers.current.keys(), latest.current.report)
  }, [])

  const capture = useCallback((id: string) => {
    const buffer = buffers.current.get(id)
    const serializer = serializers.current.get(id)
    if (buffer && serializer) buffer.edit(serializer())
  }, [])
  const remember = useCallback((buffer: DraftBuffer) => {
    if (buffer.document.kind !== 'file') return
    try {
      if (buffer.pending) saveDocumentDraft(buffer.document.entry.path, buffer.document.content)
      else acknowledgeDocumentDraft(buffer.document.entry.path, buffer.document.content)
    } catch (error) { latest.current.report(error) }
  }, [])
  const backup = useCallback(async (id: string, buffer: DraftBuffer) => {
    while (buffer.pending) {
      if (buffer.document.kind === 'draft') await buffer.flush((expected, source) => draftBackend.write(id, expected, source))
      else {
        const path = buffer.document.entry.path
        await buffer.flush(async (expected, source) => {
          const links = await draftBackend.export(id, draftImageUrls(source.content))
          buffer.addLinks(links)
          remember(buffer)
          return draftBackend.writeFile(id, path, expected, { ...source, content: rewriteDraftAssets(source.content, links) })
        })
      }
    }
    remember(buffer)
  }, [remember])
  const flushBuffer = useCallback(async (id: string, buffer: DraftBuffer): Promise<boolean> => {
    capture(id)
    const wasPending = buffer.pending
    const needsMaintenance = wasPending && buffer.document.kind === 'draft'
    await backup(id, buffer)
    if (needsMaintenance) await draftBackend.maintain(id).catch(error => latest.current.report(error))
    return wasPending
  }, [capture, backup])
  const flushBuffers = useCallback(async () => {
    const results: PromiseSettledResult<boolean>[] = []
    for (const [id, buffer] of buffers.current) {
      if (saving.current.has(id) || blocked.current.has(id)) continue
      results.push(...await Promise.allSettled([flushBuffer(id, buffer)]))
    }
    const errors = results.flatMap(result => result.status === 'rejected' ? [result.reason] : [])
    const progressed = results.some(result => result.status === 'fulfilled' && result.value)
    if (!errors.length || progressed) publish()
    for (const error of errors.slice(1)) latest.current.report(error)
    if (errors.length) throw errors[0]
  }, [flushBuffer, publish])
  const flush = useCallback(async () => {
    await creationQueue.current
    await Promise.all(saving.current.values())
    await flushBuffers()
  }, [flushBuffers])
  const save = useCallback((id: string): Promise<void> => {
    const existing = saving.current.get(id)
    if (existing) return existing
    const buffer = buffers.current.get(id)
    if (!buffer) return Promise.resolve()
    const operation = Promise.resolve().then(async () => {
      if (buffer.document.kind === 'file') { capture(id); await backup(id, buffer); return }
      const entry = await firstSaveDraft({ buffer, capture: () => capture(id), report: error => latest.current.report(error),
        pick: (document,hint) => latest.current.pickSave?.(document,hint) ?? Promise.resolve(null),
        confirm: path => latest.current.confirmReplace?.(path) ?? Promise.resolve(false) })
      if (entry) {
        remember(buffer)
        trackEvent('document_draft_saved')
        trackEvent('note_created', { creation_path: 'draft_first_save' })
        try { await latest.current.onSaved?.(entry) } catch (error) { latest.current.report(error) }
      }
    }).catch(error => { trackEvent('document_draft_save_failed', { reason: 'write' }); throw error }).finally(() => {
      saving.current.delete(id); setSavingIds([...saving.current.keys()]); publish()
    })
    saving.current.set(id, operation)
    setSavingIds([...saving.current.keys()])
    return operation
  }, [capture, backup, remember, publish])
  const saveActive = useCallback(async () => {
    await creationQueue.current
    const id = activeIdRef.current
    if (id) await save(id)
  }, [save])
  const upload = useCallback((id: string, file: File): Promise<string> => {
    if (blocked.current.has(id) || blocked.current.has('*')) return Promise.reject(new Error('DOCUMENT_CLOSING'))
    if (!buffers.current.has(id)) return Promise.reject(new Error('DOCUMENT_CLOSED'))
    const pending = uploads.current.get(id) ?? new Set<Promise<string>>()
    const operation = uploadImageFile(file).then(result => {
      const url = typeof result === 'string' ? result : result.props.url
      return url ? draftBackend.stage(id, url) : url
    }).finally(() => { pending.delete(operation) })
    pending.add(operation); uploads.current.set(id, pending)
    return operation
  }, [])

  useEffect(() => {
    if (!options.enabled || ready) return
    let cancelled = false
    const epoch = activation.current
    void (options.restoreDrafts === false ? Promise.resolve([]) : draftBackend.restore()).then(snapshots => {
      if (cancelled) return
      const session = readDraftSession(latest.current.report)
      addRestoredBuffers(buffers.current, snapshots, session.order)
      publish()
      const id = typeof session.active === 'string' && buffers.current.has(session.active) ? session.active : buffers.current.keys().next().value ?? null
      if (epoch === activation.current) setActiveId(id)
    }).catch(error => latest.current.report(error)).finally(() => { if (!cancelled) setReady(true) })
    return () => { cancelled = true }
  }, [options.enabled, options.restoreDrafts, ready, publish])

  useEffect(() => {
    if (!documents.some(document => document.revision !== (document.kind === 'draft' ? document.backedUpRevision : document.persistedRevision))) return
    const timer = window.setTimeout(() => {
      void flush().catch(error => {
        trackEvent('document_draft_backup_failed', { reason: 'write' })
        latest.current.report(error)
      })
    }, 1500)
    return () => window.clearTimeout(timer)
  }, [documents, flush])

  const performCreate = useCallback(async (title: string | undefined, creationPath: string, epoch: number) => {
    await latest.current.beforeCreate()
    await flushBuffers()
    const snapshot = await draftBackend.create({ content: title ? buildDocumentContent({ title }) : '', suggestedName: title ?? null, suggestedDirectory: latest.current.suggestedDirectory || null })
    buffers.current.set(snapshot.id, new DraftBuffer(snapshot))
    publish()
    if (activation.current === epoch) select(snapshot.id)
    trackEvent('document_draft_created', { creation_path: creationPath })
  }, [flushBuffers, publish, select])
  const create = useCallback((title?: string, creationPath = 'cmd_n') => {
    if (blocked.current.has('*')) return Promise.reject(new Error('DOCUMENT_EXIT_PENDING'))
    const epoch = ++activation.current
    const job = creationQueue.current.then(() => performCreate(title, creationPath, epoch))
    // Only the scheduling tail absorbs failure; the caller's job still rejects visibly.
    creationQueue.current = job.catch(() => undefined)
    return job
  }, [performCreate])

  const edit = useCallback((id: string, content: string) => {
    const buffer = buffers.current.get(id)
    if (buffer && !blocked.current.has(id) && !blocked.current.has('*')) { buffer.edit(content); remember(buffer) }
    publish()
  }, [publish, remember])
  const remove = useCallback((id: string) => {
    serializers.current.delete(id); uploads.current.delete(id); buffers.current.delete(id); publish()
    if (activeIdRef.current === id) select([...buffers.current.keys()].at(-1) ?? null)
  }, [publish, select])
  const lifecycle = useDraftCloseLifecycle({
    blocked: () => blocked.current,
    ids: () => [...buffers.current.keys()],
    settle: async id => {
      await creationQueue.current; await saving.current.get(id)
      while (uploads.current.get(id)?.size) await Promise.allSettled(uploads.current.get(id) ?? [])
      if (uploads.current.has(id)) await new Promise<void>(resolve => { window.requestAnimationFrame(() => resolve()) })
      await buffers.current.get(id)?.settle()
    },
    capture: id => { capture(id); publish(); return buffers.current.get(id)?.document },
    choose: document => latest.current.chooseClose?.(document) ?? Promise.resolve('cancel'),
    save,
    discard: async id => {
      const buffer = buffers.current.get(id)
      if (!buffer) throw new Error('DOCUMENT_CLOSED')
      await draftBackend.discard(id, buffer.nativeRevision)
      trackEvent('document_draft_discarded')
      remove(id)
    },
    closeFile: async id => { await draftBackend.close(id); remove(id) },
  })
  const registerSerializer = useCallback((id: string, serialize: () => string) => {
    serializers.current.set(id, serialize)
    return () => { if (serializers.current.get(id) === serialize) serializers.current.delete(id) }
  }, [])
  const report = useCallback((error: unknown) => latest.current.report(error), [])
  return { documents, activeId, ...lifecycle, savingIds, ready, create, edit, flush, save, saveActive, upload, select, registerSerializer, report,
    active: documents.find(document => document.id === activeId) ?? null,
    pending: documents.some(document => document.revision !== (document.kind === 'draft' ? document.backedUpRevision : document.persistedRevision)) }
}

export type DraftWorkspace = ReturnType<typeof useDraftWorkspace>
