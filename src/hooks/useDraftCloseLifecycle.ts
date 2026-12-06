import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { commitDraftClose, prepareDraftClose, type DraftCloseItem, type DraftCloseOperations } from '../lib/draftClosePlan'

interface Options extends DraftCloseOperations {
  ids: () => string[]
  settle: (id: string) => Promise<void>
  blocked: () => Set<string>
}
/** One local decision queue; global exit defers irreversible decisions until commit. */
export function useDraftCloseLifecycle(options: Options) {
  const latest = useRef(options)
  useLayoutEffect(() => { latest.current = options }, [options])
  const [closingIds, setClosingIds] = useState<string[]>([])
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const jobs = useRef(new Map<string, Promise<boolean>>())
  const exitPlan = useRef<DraftCloseItem[] | null>(null)
  const preparing = useRef<Promise<boolean> | null>(null)
  const cancelExit = useCallback(() => {
    exitPlan.current = null
    latest.current.blocked().clear()
    for (const id of jobs.current.keys()) latest.current.blocked().add(id)
    setClosingIds([...jobs.current.keys()])
  }, [])
  const close = useCallback((id: string): Promise<boolean> => {
    const existing = jobs.current.get(id)
    if (existing) return existing
    if (latest.current.blocked().has('*')) return Promise.resolve(false)
    latest.current.blocked().add(id)
    const job = queue.current.then(async () => {
      await latest.current.settle(id)
      const plan = await prepareDraftClose([id], latest.current)
      if (!plan) return false
      await commitDraftClose(plan, latest.current)
      return true
    }).finally(() => {
      jobs.current.delete(id); latest.current.blocked().delete(id)
      setClosingIds([...jobs.current.keys()])
    })
    jobs.current.set(id, job); setClosingIds([...jobs.current.keys()])
    queue.current = job.catch(() => false)
    return job
  }, [])
  const prepareExit = useCallback((): Promise<boolean> => {
    if (preparing.current) return preparing.current
    if (exitPlan.current) return Promise.resolve(true)
    latest.current.blocked().add('*')
    const pendingClose = jobs.current.size > 0
    const operation = queue.current.then(async result => {
      if (pendingClose && result === false) { cancelExit(); return false }
      const ids = latest.current.ids()
      for (const id of ids) latest.current.blocked().add(id)
      setClosingIds(ids)
      for (const id of ids) await latest.current.settle(id)
      exitPlan.current = await prepareDraftClose(ids, latest.current)
      if (!exitPlan.current) cancelExit()
      return exitPlan.current !== null
    }).catch(error => { cancelExit(); throw error }).finally(() => { preparing.current = null })
    preparing.current = operation
    return operation
  }, [cancelExit])
  const commitExit = useCallback(async () => {
    if (!exitPlan.current) throw new Error('DRAFT_EXIT_NOT_PREPARED')
    await commitDraftClose(exitPlan.current, latest.current, true)
  }, [])
  return { close, closingIds, prepareExit, commitExit, cancelExit }
}
