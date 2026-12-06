import { useCallback,useEffect,useMemo,useRef,useState } from 'react'
import type { MutableRefObject } from 'react'
import type { GitPullResult,GitRemoteStatus,LastCommitInfo,SyncStatus } from '../types'
import { trackEvent } from '../lib/telemetry'
import { useSyncExitState } from './useSyncExitState'
import type { UseAutoSyncOptions,SyncCallbacks,SyncSetState,SyncBudgetOptions } from './autoSyncOperations'
import {
  tauriCall,
  uniqueDocumentRootPaths,
  aggregateRemoteStatuses,
  firstConflictOutcome,
  hasPullError,
  firstPullError,
  updatedPullOutcomes,
  setConflictState,
  markPullTimestamp,
  refreshSuccessfulPull,
  resolvePullError,
  refreshUpdatedDocumentRoots,
  runSyncTask,
  pushPulledDocumentRoots,
} from './autoSyncOperations'

const DEFAULT_INTERVAL_MS=5*60_000
const AUTO_SYNC_COOLDOWN_MS=30_000

export interface AutoSyncState {
  syncStatus: SyncStatus
  lastSyncTime: number|null
  conflictFiles: string[]
  conflictDocumentRootPath: string|null
  lastCommitInfo: LastCommitInfo|null
  remoteStatus: GitRemoteStatus|null
  triggerSync: (documentRootPath?: string) => void
  /** Pull from remote, then push if there are local commits ahead. */
  pullAndPush: (documentRootPath?: string) => void
  /** Pause auto-pull (e.g. while conflict resolver modal is open). */
  pausePull: () => void
  /** Resume auto-pull after pausing. */
  resumePull: () => void
  /** Notify that a push was rejected so the status updates to pull_required. */
  handlePushRejected: () => void
}

function useRemoteStatusRefresher(setRemoteStatus: SyncSetState<GitRemoteStatus|null>) {
  return useCallback(
    async (targetDocumentRootPaths: string[]) => {
      const statuses=await Promise.all(
        targetDocumentRootPaths.map(async (targetDocumentRootPath) => {
          try {
            return await tauriCall<GitRemoteStatus>('git_remote_status',{
              documentRootPath: targetDocumentRootPath,
            })
          } catch {
            return null
          }
        }),
      )
      const aggregate=aggregateRemoteStatuses(statuses.filter((status): status is GitRemoteStatus => status!==null))
      setRemoteStatus(aggregate)
      return aggregate
    },
    [setRemoteStatus],
  )
}

function useConflictChecker(
  setSyncStatus: SyncSetState<SyncStatus>,
  setConflictFiles: SyncSetState<string[]>,
  setConflictDocumentRootPath: SyncSetState<string|null>,
  callbacksRef: MutableRefObject<SyncCallbacks>,
) {
  return useCallback(
    async (targetDocumentRootPaths: string[]): Promise<boolean> => {
      const conflictChecks=await Promise.all(
        targetDocumentRootPaths.map(async (targetDocumentRootPath) => {
          try {
            return {
              files: await tauriCall<string[]>('get_conflict_files',{
                documentRootPath: targetDocumentRootPath,
              }),
              documentRootPath: targetDocumentRootPath,
            }
          } catch {
            return { files: [],documentRootPath: targetDocumentRootPath }
          }
        }),
      )
      const conflict=conflictChecks.find(({ files }) => Array.isArray(files)&&files.length>0)
      if(!conflict) return false

      setConflictState({
        callbacksRef,
        files: conflict.files,
        setSyncStatus,
        setConflictFiles,
        setConflictDocumentRootPath,
        documentRootPath: conflict.documentRootPath,
      })
      return true
    },
    [setSyncStatus,setConflictFiles,setConflictDocumentRootPath,callbacksRef],
  )
}

function useCommitInfoRefresher(documentRootPath: string,setLastCommitInfo: SyncSetState<LastCommitInfo|null>) {
  return useCallback(
    (targetDocumentRootPath=documentRootPath) => {
      tauriCall<LastCommitInfo|null>('get_last_commit_info',{
        documentRootPath: targetDocumentRootPath,
      })
        .then((info) => setLastCommitInfo(info))
        .catch((err) => console.warn('[sync] Failed to refresh last commit info:',err))
    },
    [documentRootPath,setLastCommitInfo],
  )
}

function useAutoSyncLifecycle(options: {
  enabled: boolean
  checkExistingConflicts: () => Promise<boolean>
  intervalMinutes: number|null
  performPull: (documentRootPath?: string,options?: SyncBudgetOptions) => Promise<void>
  refreshRemoteStatus: () => Promise<GitRemoteStatus|null>
}) {
  const { enabled,checkExistingConflicts,intervalMinutes,performPull,refreshRemoteStatus }=options

  useEffect(() => {
    if(!enabled) return

    void checkExistingConflicts().then((hasConflicts) => {
      if(hasConflicts) {
        void refreshRemoteStatus()
        return
      }
      void performPull(undefined,{ source: 'startup' })
    })
  },[checkExistingConflicts,enabled,performPull,refreshRemoteStatus])

  useEffect(() => {
    if(!enabled) return

    const handleFocus=() => {
      void performPull(undefined,{ source: 'focus' })
    }
    window.addEventListener('focus',handleFocus)
    return () => window.removeEventListener('focus',handleFocus)
  },[enabled,performPull])

  useEffect(() => {
    if(!enabled) return

    const ms=(intervalMinutes??5)*60_000||DEFAULT_INTERVAL_MS
    const id=setInterval(() => {
      void performPull(undefined,{ source: 'interval' })
    },ms)
    return () => clearInterval(id)
  },[enabled,performPull,intervalMinutes])
}

export function useAutoSync(functionOptions: UseAutoSyncOptions): AutoSyncState {
  const {
    enabled=true,
    documentRootPath,
    documentRootPaths,
    intervalMinutes,
    onDocumentRootUpdated,
    onSyncUpdated,
    onConflict,
    onToast,
  }=functionOptions
  const [syncStatus,setSyncStatus]=useState<SyncStatus>('idle')
  const [lastSyncTime,setLastSyncTime]=useState<number|null>(null)
  const [conflictFiles,setConflictFiles]=useState<string[]>([])
  const [conflictDocumentRootPath,setConflictDocumentRootPath]=useState<string|null>(null)
  const [lastCommitInfo,setLastCommitInfo]=useState<LastCommitInfo|null>(null)
  const [remoteStatus,setRemoteStatus]=useState<GitRemoteStatus|null>(null)
  const syncingRef=useRef(false)
  const exitingRef=useSyncExitState()
  const pauseRef=useRef(false)
  const callbacksRef=useRef<SyncCallbacks>({
    onDocumentRootUpdated,
    onSyncUpdated,
    onConflict,
    onToast,
  })
  useEffect(() => {
    callbacksRef.current={
      onDocumentRootUpdated,
      onSyncUpdated,
      onConflict,
      onToast,
    }
  },[onDocumentRootUpdated,onSyncUpdated,onConflict,onToast])

  const targetDocumentRootPaths=useMemo(() => {
    const configuredPaths=documentRootPaths&&documentRootPaths.length>0? documentRootPaths:[documentRootPath]
    return uniqueDocumentRootPaths(configuredPaths)
  },[documentRootPath,documentRootPaths])
  const resolveTargetDocumentRootPaths=useCallback(
    (targetDocumentRootPath?: string) => (targetDocumentRootPath? uniqueDocumentRootPaths([targetDocumentRootPath]):targetDocumentRootPaths),
    [targetDocumentRootPaths],
  )
  const lastAutoSyncStartedAtRef=useRef<Map<string,number>>(new Map())
  const resolveBudgetedTargetDocumentRootPaths=useCallback(
    (targetDocumentRootPath?: string,options: SyncBudgetOptions={}) => {
      const resolvedPaths=resolveTargetDocumentRootPaths(targetDocumentRootPath)
      const now=Date.now()
      const duePaths=options.force
        ? resolvedPaths
        :resolvedPaths.filter((path) => {
          const lastStartedAt=lastAutoSyncStartedAtRef.current.get(path)
          return lastStartedAt===undefined||now-lastStartedAt>=AUTO_SYNC_COOLDOWN_MS
        })
      for(const path of duePaths) {
        lastAutoSyncStartedAtRef.current.set(path,now)
      }
      return duePaths
    },
    [resolveTargetDocumentRootPaths],
  )
  const refreshRemoteStatus=useRemoteStatusRefresher(setRemoteStatus)
  const checkExistingConflicts=useConflictChecker(setSyncStatus,setConflictFiles,setConflictDocumentRootPath,callbacksRef)
  const refreshCommitInfo=useCommitInfoRefresher(documentRootPath,setLastCommitInfo)
  const checkActiveConflicts=useCallback(
    () => checkExistingConflicts(targetDocumentRootPaths),
    [checkExistingConflicts,targetDocumentRootPaths],
  )
  const refreshActiveRemoteStatus=useCallback(
    () => refreshRemoteStatus(targetDocumentRootPaths),
    [refreshRemoteStatus,targetDocumentRootPaths],
  )

  const performPull=useCallback(
    async (targetDocumentRootPath?: string,options: SyncBudgetOptions={}) => {
      if(!enabled||exitingRef.current) return
      const refreshAfterUpToDate=options.refreshAfterUpToDate===true
      const pullDocumentRootPaths=resolveBudgetedTargetDocumentRootPaths(targetDocumentRootPath,options)
      if(pullDocumentRootPaths.length===0) return

      console.debug('[git-sync] pull requested',{ source: options.source??'manual' })

      await runSyncTask({
        blockWhenPaused: true,
        pauseRef,
        syncingRef,
        setLastSyncTime,
        setSyncStatus,
        task: async () => {
          const outcomes=await Promise.all(
            pullDocumentRootPaths.map(async (path) => ({
              result: await tauriCall<GitPullResult>('git_pull',{
                documentRootPath: path,
              }),
              documentRootPath: path,
            })),
          )
          markPullTimestamp(setLastSyncTime,refreshCommitInfo,pullDocumentRootPaths[0])

          const conflictOutcome=firstConflictOutcome(outcomes)
          if(conflictOutcome) {
            setConflictState({
              callbacksRef,
              files: conflictOutcome.result.conflictFiles,
              setSyncStatus,
              setConflictFiles,
              setConflictDocumentRootPath,
              documentRootPath: conflictOutcome.documentRootPath,
            })
          } else if(hasPullError(outcomes)) {
            await resolvePullError({
              checkExistingConflicts: () => checkExistingConflicts(pullDocumentRootPaths),
              callbacksRef,
              setSyncStatus,
            })
          } else {
            await refreshSuccessfulPull({
              outcomes,
              callbacksRef,
              refreshAfterUpToDate,
              setConflictFiles,
              setConflictDocumentRootPath,
              setSyncStatus,
            })
          }

          void refreshRemoteStatus(pullDocumentRootPaths)
        },
      })
    },
    [enabled,exitingRef,resolveBudgetedTargetDocumentRootPaths,refreshCommitInfo,checkExistingConflicts,refreshRemoteStatus],
  )

  /** Pull from remote, then auto-push if successful. Used for divergence recovery. */
  const pullAndPush=useCallback(
    async (targetDocumentRootPath?: string) => {
      if(!enabled||exitingRef.current) return
      const pullDocumentRootPaths=resolveBudgetedTargetDocumentRootPaths(targetDocumentRootPath,{
        force: true,
      })
      if(pullDocumentRootPaths.length===0) return

      await runSyncTask({
        blockWhenPaused: false,
        pauseRef,
        syncingRef,
        setLastSyncTime,
        setSyncStatus,
        task: async () => {
          const pullOutcomes=await Promise.all(
            pullDocumentRootPaths.map(async (path) => ({
              result: await tauriCall<GitPullResult>('git_pull',{
                documentRootPath: path,
              }),
              documentRootPath: path,
            })),
          )
          markPullTimestamp(setLastSyncTime,refreshCommitInfo,pullDocumentRootPaths[0])

          const conflictOutcome=firstConflictOutcome(pullOutcomes)
          if(conflictOutcome) {
            setConflictState({
              callbacksRef,
              files: conflictOutcome.result.conflictFiles,
              setSyncStatus,
              setConflictFiles,
              setConflictDocumentRootPath,
              documentRootPath: conflictOutcome.documentRootPath,
            })
            return
          }

          const pullError=firstPullError(pullOutcomes)
          if(pullError) {
            await resolvePullError({
              checkExistingConflicts: () => checkExistingConflicts(pullDocumentRootPaths),
              notifyError: `Pull failed: ${pullError.result.message}`,
              callbacksRef,
              setSyncStatus,
            })
            return
          }

          const updatedOutcomes=updatedPullOutcomes(pullOutcomes)
          if(updatedOutcomes.length>0) {
            await refreshUpdatedDocumentRoots({
              outcomes: updatedOutcomes,
              callbacksRef,
              setConflictFiles,
              setConflictDocumentRootPath,
              setSyncStatus,
            })
          }

          await pushPulledDocumentRoots({
            outcomes: pullOutcomes,
            callbacksRef,
            setConflictFiles,
            setConflictDocumentRootPath,
            setSyncStatus,
            pullDocumentRootPaths,
            refreshRemoteStatus,
          })
        },
      })
    },
    [enabled,exitingRef,resolveBudgetedTargetDocumentRootPaths,refreshCommitInfo,checkExistingConflicts,refreshRemoteStatus],
  )

  const handlePushRejected=useCallback(() => {
    setSyncStatus('pull_required')
  },[])

  useAutoSyncLifecycle({
    enabled,
    checkExistingConflicts: checkActiveConflicts,
    intervalMinutes,
    performPull,
    refreshRemoteStatus: refreshActiveRemoteStatus,
  })

  const pausePull=useCallback(() => {
    pauseRef.current=true
  },[])
  const resumePull=useCallback(() => {
    pauseRef.current=false
  },[])

  const triggerSync=useCallback(
    (targetDocumentRootPath?: string) => {
      if(!enabled) return

      trackEvent('sync_triggered')
      void performPull(targetDocumentRootPath,{
        force: true,
        refreshAfterUpToDate: true,
        source: 'manual',
      })
    },
    [enabled,performPull],
  )

  return {
    syncStatus,
    lastSyncTime,
    conflictFiles,
    conflictDocumentRootPath,
    lastCommitInfo,
    remoteStatus,
    triggerSync,
    pullAndPush,
    pausePull,
    resumePull,
    handlePushRejected,
  }
}
