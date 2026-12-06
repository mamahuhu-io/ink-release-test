import type { Dispatch,MutableRefObject,SetStateAction } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { isTauri,mockInvoke } from '../mock-tauri/index'
import type { GitPullResult,GitPushResult,GitRemoteStatus,SyncStatus } from '../types'

type MaybePromise=void|Promise<void>

export type SyncCallbacks=Pick<UseAutoSyncOptions,'onDocumentRootUpdated'|'onSyncUpdated'|'onConflict'|'onToast'>

export function tauriCall<T>(cmd: string,args: Record<string,unknown>): Promise<T> {
  return isTauri()? invoke<T>(cmd,args):mockInvoke<T>(cmd,args)
}

export interface UseAutoSyncOptions {
  enabled?: boolean
  documentRootPath: string
  documentRootPaths?: string[]
  intervalMinutes: number|null
  onDocumentRootUpdated: (updatedFiles: string[],documentRootPath: string) => MaybePromise
  onSyncUpdated?: () => MaybePromise
  onConflict: (files: string[]) => void
  onToast: (msg: string) => void
}

export type SyncSetState<T>=Dispatch<SetStateAction<T>>

interface PullErrorResolution {
  checkExistingConflicts: () => Promise<boolean>
  notifyError?: string
  callbacksRef: MutableRefObject<SyncCallbacks>
  setSyncStatus: SyncSetState<SyncStatus>
}

interface SyncTaskOptions {
  blockWhenPaused: boolean
  pauseRef: MutableRefObject<boolean>
  syncingRef: MutableRefObject<boolean>
  setLastSyncTime: SyncSetState<number|null>
  setSyncStatus: SyncSetState<SyncStatus>
  task: () => Promise<void>
}

interface PullOutcome {
  result: GitPullResult
  documentRootPath: string
}

interface PushOutcome {
  result: GitPushResult
  documentRootPath: string
}

export interface SyncBudgetOptions {
  force?: boolean
  refreshAfterUpToDate?: boolean
  source?: 'startup'|'focus'|'interval'|'manual'
}

interface UpdatedDocumentRootRefreshOptions {
  outcomes: PullOutcome[]
  callbacksRef: MutableRefObject<SyncCallbacks>
  setConflictFiles: SyncSetState<string[]>
  setConflictDocumentRootPath: SyncSetState<string|null>
  setSyncStatus: SyncSetState<SyncStatus>
}

interface SuccessfulPullRefreshOptions extends UpdatedDocumentRootRefreshOptions {
  refreshAfterUpToDate: boolean
}

interface ConflictStateOptions {
  callbacksRef: MutableRefObject<SyncCallbacks>
  files: string[]
  setConflictFiles: SyncSetState<string[]>
  setConflictDocumentRootPath: SyncSetState<string|null>
  setSyncStatus: SyncSetState<SyncStatus>
  documentRootPath: string
}

export function uniqueDocumentRootPaths(paths: string[]): string[] {
  const seen=new Set<string>()
  return paths.filter((path) => {
    const trimmed=path.trim()
    if(!trimmed||seen.has(trimmed)) return false
    seen.add(trimmed)
    return true
  })
}

export function aggregateRemoteStatuses(statuses: GitRemoteStatus[]): GitRemoteStatus|null {
  if(statuses.length===0) return null

  const explicitUpstreamStates=statuses
    .map((status) => status.hasUpstream)
    .filter((hasUpstream): hasUpstream is boolean => typeof hasUpstream==='boolean')
  const hasUpstream=explicitUpstreamStates.length>0? explicitUpstreamStates.every(Boolean):undefined

  return {
    branch: statuses.length===1? statuses[0].branch:'',
    ahead: statuses.reduce((sum,status) => sum+(status.ahead??0),0),
    behind: statuses.reduce((sum,status) => sum+(status.behind??0),0),
    hasRemote: statuses.some((status) => status.hasRemote===true),
    ...(hasUpstream===undefined? {}:{ hasUpstream }),
    ...(statuses.length===1&&Object.hasOwn(statuses[0],'upstream')
      ? { upstream: statuses[0].upstream??null }
      :{}),
  }
}

export function updatedPullOutcomes(outcomes: PullOutcome[]): PullOutcome[] {
  return outcomes.filter((outcome) => outcome.result.status==='updated')
}

function upToDatePullOutcomes(outcomes: PullOutcome[]): PullOutcome[] {
  return outcomes.filter((outcome) => outcome.result.status==='up_to_date')
}

export function firstConflictOutcome(outcomes: PullOutcome[]): PullOutcome|null {
  return outcomes.find((outcome) => outcome.result.status==='conflict')??null
}

export function hasPullError(outcomes: PullOutcome[]): boolean {
  return outcomes.some((outcome) => outcome.result.status==='error')
}

export function firstPullError(outcomes: PullOutcome[]): PullOutcome|null {
  return outcomes.find((outcome) => outcome.result.status==='error')??null
}

function pulledUpdateToast(outcomes: PullOutcome[]): string {
  const updateCount=outcomes.reduce((sum,outcome) => sum+outcome.result.updatedFiles.length,0)
  return `Pulled ${updateCount} update(s) from remote`
}

function pushSuccessToast(): string {
  return 'Pulled and pushed successfully'
}

function rejectedPushCount(outcomes: PushOutcome[]): number {
  return outcomes.filter((outcome) => outcome.result.status==='rejected').length
}

function firstFailedPush(outcomes: PushOutcome[]): PushOutcome|null {
  return outcomes.find((outcome) => outcome.result.status!=='ok'&&outcome.result.status!=='rejected')??null
}

function clearConflictState(
  setSyncStatus: SyncSetState<SyncStatus>,
  setConflictFiles: SyncSetState<string[]>,
  setConflictDocumentRootPath: SyncSetState<string|null>,
): void {
  setSyncStatus('idle')
  setConflictFiles([])
  setConflictDocumentRootPath(null)
}

export function setConflictState({
  callbacksRef,
  files,
  setConflictFiles,
  setConflictDocumentRootPath,
  setSyncStatus,
  documentRootPath,
}: ConflictStateOptions): void {
  setSyncStatus('conflict')
  setConflictFiles(files)
  setConflictDocumentRootPath(documentRootPath)
  void callbacksRef.current.onConflict(files)
}

export function markPullTimestamp(
  setLastSyncTime: SyncSetState<number|null>,
  refreshCommitInfo: (documentRootPath?: string) => void,
  documentRootPath?: string,
): void {
  setLastSyncTime(Date.now())
  refreshCommitInfo(documentRootPath)
}

export async function refreshUpdatedDocumentRoots(options: UpdatedDocumentRootRefreshOptions): Promise<void> {
  const { outcomes,callbacksRef,setConflictFiles,setConflictDocumentRootPath,setSyncStatus }=options
  clearConflictState(setSyncStatus,setConflictFiles,setConflictDocumentRootPath)
  await Promise.all(
    outcomes.map((outcome) => callbacksRef.current.onDocumentRootUpdated(outcome.result.updatedFiles,outcome.documentRootPath)),
  )
  await callbacksRef.current.onSyncUpdated?.()
}

async function refreshUpToDateDocumentRoots(options: {
  callbacksRef: MutableRefObject<SyncCallbacks>
  notifySyncUpdated?: boolean
  outcomes: PullOutcome[]
}): Promise<void> {
  const upToDateOutcomes=upToDatePullOutcomes(options.outcomes)
  if(upToDateOutcomes.length===0) return

  await Promise.all(
    upToDateOutcomes.map((outcome) => options.callbacksRef.current.onDocumentRootUpdated([],outcome.documentRootPath)),
  )
  if(options.notifySyncUpdated) await options.callbacksRef.current.onSyncUpdated?.()
}

async function handleUpdatedPull(options: UpdatedDocumentRootRefreshOptions): Promise<void> {
  const { outcomes,callbacksRef }=options
  await refreshUpdatedDocumentRoots(options)
  await callbacksRef.current.onToast(pulledUpdateToast(outcomes))
}

export async function refreshSuccessfulPull(options: SuccessfulPullRefreshOptions): Promise<void> {
  const { outcomes,callbacksRef,refreshAfterUpToDate,setConflictFiles,setConflictDocumentRootPath,setSyncStatus }=
    options
  const updatedOutcomes=updatedPullOutcomes(outcomes)

  if(updatedOutcomes.length>0) {
    await handleUpdatedPull({
      outcomes: updatedOutcomes,
      callbacksRef,
      setConflictFiles,
      setConflictDocumentRootPath,
      setSyncStatus,
    })
    if(refreshAfterUpToDate) await refreshUpToDateDocumentRoots({ outcomes,callbacksRef })
    return
  }

  clearConflictState(setSyncStatus,setConflictFiles,setConflictDocumentRootPath)
  if(refreshAfterUpToDate) {
    await refreshUpToDateDocumentRoots({
      outcomes,
      callbacksRef,
      notifySyncUpdated: true,
    })
  }
}

export async function resolvePullError(options: PullErrorResolution): Promise<void> {
  const { checkExistingConflicts,notifyError,callbacksRef,setSyncStatus }=options
  const hasConflicts=await checkExistingConflicts()
  if(hasConflicts) return
  setSyncStatus('error')
  if(notifyError) await callbacksRef.current.onToast(notifyError)
}

function handlePushResult(options: {
  outcomes: PushOutcome[]
  callbacksRef: MutableRefObject<SyncCallbacks>
  setConflictFiles: SyncSetState<string[]>
  setConflictDocumentRootPath: SyncSetState<string|null>
  setSyncStatus: SyncSetState<SyncStatus>
}): void {
  const { outcomes,callbacksRef,setConflictFiles,setConflictDocumentRootPath,setSyncStatus }=options
  const rejectedCount=rejectedPushCount(outcomes)
  if(rejectedCount>0) {
    setSyncStatus('pull_required')
    void callbacksRef.current.onToast('Push still rejected after pull — try again')
    return
  }

  const failedPush=firstFailedPush(outcomes)
  if(failedPush) {
    setSyncStatus('error')
    void callbacksRef.current.onToast(failedPush.result.message)
    return
  }

  clearConflictState(setSyncStatus,setConflictFiles,setConflictDocumentRootPath)
  void callbacksRef.current.onToast(pushSuccessToast())
}

export async function runSyncTask(options: SyncTaskOptions): Promise<void> {
  const { blockWhenPaused,pauseRef,syncingRef,setLastSyncTime,setSyncStatus,task }=options
  if(syncingRef.current||(blockWhenPaused&&pauseRef.current)) return
  syncingRef.current=true
  setSyncStatus('syncing')

  try {
    await task()
  } catch {
    setSyncStatus('error')
    setLastSyncTime(Date.now())
  } finally {
    syncingRef.current=false
  }
}

export async function pushPulledDocumentRoots(options: UpdatedDocumentRootRefreshOptions&{
  pullDocumentRootPaths: string[]
  refreshRemoteStatus: (paths: string[]) => Promise<GitRemoteStatus|null>
}): Promise<void> {
  const {
    outcomes: pullOutcomes,callbacksRef,setConflictFiles,setConflictDocumentRootPath,
    setSyncStatus,pullDocumentRootPaths,refreshRemoteStatus,
  }=options
  const pushDocumentRootPaths=pullOutcomes
    .filter((outcome) => outcome.result.status!=='no_remote')
    .map((outcome) => outcome.documentRootPath)

  if(pushDocumentRootPaths.length===0) {
    clearConflictState(setSyncStatus,setConflictFiles,setConflictDocumentRootPath)
    void refreshRemoteStatus(pullDocumentRootPaths)
    return
  }

  const pushOutcomes=await Promise.all(
    pushDocumentRootPaths.map(async (path) => ({
      result: await tauriCall<GitPushResult>('git_push',{
        documentRootPath: path,
      }),
      documentRootPath: path,
    })),
  )
  handlePushResult({
    outcomes: pushOutcomes,
    callbacksRef,
    setConflictFiles,
    setConflictDocumentRootPath,
    setSyncStatus,
  })

  void refreshRemoteStatus(pullDocumentRootPaths)
}
