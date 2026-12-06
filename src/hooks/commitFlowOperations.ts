import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { invoke } from '@tauri-apps/api/core';
import type { GitAuthorIdentity, GitPushResult, GitRemoteStatus, ModifiedFile } from '../types';
import { trackEvent } from '../lib/telemetry';
import { isTauri, mockInvoke } from '../mock-tauri/index';
import { generateAutomaticCommitMessage } from '../utils/automaticCommitMessage';
import type { createTranslator, AppLocale } from '../lib/i18n';
import type { AiTarget } from '../lib/aiTargets';
import { trackCommitMessageGenerated } from '../lib/productAnalytics';
import { generateCommitMessageDraft } from '../utils/commitMessageDraft';

export type CommitMode = 'push' | 'local'

interface LocalCommitResult {
  status: 'local_only'
  message: string
}

type CommitResult = GitPushResult | LocalCommitResult

type CheckpointAction = 'commit' | 'push_only'

export interface AutomaticCheckpointOptions {
  savePendingBeforeCommit?: boolean
}

interface LoadModifiedFilesOptions {
  includeStats?: boolean
}

export interface CommitFlowConfig {
  aiFeaturesEnabled?: boolean
  autoGitAiCommitMessagesEnabled?: boolean
  commitMessageTarget?: AiTarget
  commitMessageTargetReady?: boolean
  savePending: () => Promise<undefined | boolean>
  loadModifiedFiles: () => Promise<void>
  loadModifiedFilesForDocumentRootPath: (documentRootPath: string, options?: LoadModifiedFilesOptions) => Promise<ModifiedFile[]>
  resolveRemoteStatusForDocumentRootPath: (documentRootPath: string) => Promise<GitRemoteStatus | null>
  setToastMessage: (msg: string | null) => void
  onPushRejected?: () => void
  automaticDocumentRootPaths?: string[]
  locale?: AppLocale
  manualDocumentRootPath?: string
  documentRootPath: string
}

interface DocumentRootPathArgs {
  documentRootPath: string
}

interface CommitArgs extends DocumentRootPathArgs {
  message: string
}

interface CommitExecutionArgs extends CommitArgs {
  commitMode: CommitMode
}

interface AutomaticCheckpointContext extends DocumentRootPathArgs {
  remoteStatus: GitRemoteStatus | null
}

interface AutomaticCheckpointCommand extends AutomaticCheckpointContext {
  action: CheckpointAction
  message?: string
}

interface ExecutedCheckpoint {
  action: CheckpointAction
  result: CommitResult
}

export interface AuthorIdentityLoaderConfig {
  authorIdentityCacheRef: MutableRefObject<Map<string, GitAuthorIdentity>>
  authorIdentityInFlightRef: MutableRefObject<Map<string, Promise<GitAuthorIdentity>>>
  authorIdentityDocumentRootPathRef: MutableRefObject<string | null>
  setAuthorIdentity: (identity: GitAuthorIdentity | null) => void
}

interface RepositoryCheckpointResult {
  action?: CheckpointAction
  error?: unknown
  remoteStatus: GitRemoteStatus | null
  result?: CommitResult
  status: 'executed' | 'failed' | 'skipped'
  documentRootPath: string
}

interface CommitMessageDraftSetters {
  setGeneratedCommitMessage: (message: string) => void
  setGeneratedCommitMessageKey: Dispatch<SetStateAction<number>>
  setGeneratingCommitMessage: (generating: boolean) => void
}

export interface CommitMessageDraftActionConfig
  extends Pick<
  CommitFlowConfig,
  | 'aiFeaturesEnabled'
  | 'commitMessageTarget'
  | 'commitMessageTargetReady'
  | 'loadModifiedFilesForDocumentRootPath'
  | 'manualDocumentRootPath'
  | 'savePending'
  | 'setToastMessage'
  | 'documentRootPath'
    >,
    CommitMessageDraftSetters {
  commitMessageGenerationRef: MutableRefObject<boolean>
  t: Translator
}

type AutomaticCheckpointRunConfig = Pick<
  CommitFlowConfig,
  | 'aiFeaturesEnabled'
  | 'autoGitAiCommitMessagesEnabled'
  | 'commitMessageTarget'
  | 'commitMessageTargetReady'
  | 'loadModifiedFiles'
  | 'loadModifiedFilesForDocumentRootPath'
  | 'onPushRejected'
  | 'resolveRemoteStatusForDocumentRootPath'
  | 'setToastMessage'
  | 'documentRootPath'
>

type FinalizeCheckpointConfig = Pick<
  CommitFlowConfig,
  'loadModifiedFiles' | 'resolveRemoteStatusForDocumentRootPath' | 'setToastMessage' | 'onPushRejected'
>

export type Translator = ReturnType<typeof createTranslator>

interface FinalizeCheckpointArgs extends FinalizeCheckpointConfig {
  result: CommitResult
  toastMessage: string
  documentRootPaths: string[]
}

export function commitModeFromRemoteStatus(remoteStatus: GitRemoteStatus | null): CommitMode {
  return remoteStatus?.hasRemote === false ? 'local' : 'push'
}

async function commitLocally({ documentRootPath, message }: CommitArgs): Promise<void> {
  if (!isTauri()) {
    await mockInvoke<string>('git_commit', { documentRootPath, message })
    return
  }

  await invoke<string>('git_commit', { documentRootPath, message })
}

async function loadGitAuthorIdentity({ documentRootPath }: DocumentRootPathArgs): Promise<GitAuthorIdentity> {
  if (!isTauri()) {
    return mockInvoke<GitAuthorIdentity>('git_author_identity', { documentRootPath })
  }

  return invoke<GitAuthorIdentity>('git_author_identity', { documentRootPath })
}

export function cachedGitAuthorIdentity({
  authorIdentityCacheRef,
  authorIdentityInFlightRef,
  documentRootPath,
}: Pick<AuthorIdentityLoaderConfig, 'authorIdentityCacheRef' | 'authorIdentityInFlightRef'> & DocumentRootPathArgs) {
  const cachedIdentity = authorIdentityCacheRef.current.get(documentRootPath)
  if (cachedIdentity) return Promise.resolve(cachedIdentity)

  const inFlightIdentity = authorIdentityInFlightRef.current.get(documentRootPath)
  if (inFlightIdentity) return inFlightIdentity

  const request = loadGitAuthorIdentity({ documentRootPath })
    .then((identity) => {
    authorIdentityCacheRef.current.set(documentRootPath, identity)
    return identity
    })
    .finally(() => {
    authorIdentityInFlightRef.current.delete(documentRootPath)
  })
  authorIdentityInFlightRef.current.set(documentRootPath, request)
  return request
}

async function pushCommittedChanges({ documentRootPath }: DocumentRootPathArgs): Promise<GitPushResult> {
  if (!isTauri()) {
    return mockInvoke<GitPushResult>('git_push', { documentRootPath })
  }

  return invoke<GitPushResult>('git_push', { documentRootPath })
}

export async function loadFileDiff({ documentRootPath, path }: DocumentRootPathArgs & { path: string }): Promise<string> {
  const args = { filePath: path, documentRootPath }
  if (!isTauri()) return mockInvoke<string>('get_file_diff', args)
  return invoke<string>('get_file_diff', args)
}

export async function executeCommitAction({ documentRootPath, message, commitMode }: CommitExecutionArgs): Promise<CommitResult> {
  await commitLocally({ documentRootPath, message })
  if (commitMode === 'local') {
    return {
      status: 'local_only',
      message: 'Committed locally (no remote configured)',
    }
  }

  return pushCommittedChanges({ documentRootPath })
}

export function commitToastMessage(result: CommitResult): string {
  if (result.status === 'ok') return 'Committed and pushed'
  if (result.status === 'local_only') return result.message
  if (result.status === 'rejected') return 'Committed, but push rejected — remote has new commits. Pull first.'
  return result.message
}

function isPushRejected(result: CommitResult): boolean {
  return result.status === 'rejected'
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function isMissingGitAuthorIdentityError(message: string): boolean {
  const normalized = message.toLowerCase()
  return (
    normalized.includes('author identity unknown') ||
    normalized.includes('please tell me who you are') ||
    normalized.includes('unable to auto-detect email address') ||
    (normalized.includes('user.email') && normalized.includes('not set')) ||
    (normalized.includes('user.name') && normalized.includes('not set'))
  )
}

export function formatCommitFailureToast(error: unknown, t: Translator): string {
  const message = errorMessage(error)
  if (isMissingGitAuthorIdentityError(message)) return t('git.toast.missingAuthor')
  return t('git.toast.commitFailed', { error: message })
}

function formatAutoGitFailureToast(error: unknown, t: Translator): string {
  const message = errorMessage(error)
  if (isMissingGitAuthorIdentityError(message)) return t('git.toast.missingAuthor')
  return t('git.toast.autoGitFailed', { error: message })
}

function shouldRetryPush(remoteStatus: GitRemoteStatus | null): boolean {
  return remoteStatus?.hasRemote === true && remoteStatus.ahead > 0
}

function nothingToCommitToast(remoteStatus: GitRemoteStatus | null): string {
  return remoteStatus?.hasRemote === false ? 'Nothing to commit' : 'Nothing to commit or push'
}

function checkpointToastMessage(result: CommitResult, action: CheckpointAction): string {
  if (action === 'push_only') {
    if (result.status === 'ok') return 'Pushed committed changes'
    if (result.status === 'rejected') return 'Push rejected — remote has new commits. Pull first.'
    return result.message
  }

  return commitToastMessage(result)
}

function createAutomaticCheckpointCommand({
  remoteStatus,
  documentRootPath,
  message,
}: AutomaticCheckpointContext & {
  message: string
}): AutomaticCheckpointCommand | null {
  if (message.length > 0) {
    return { action: 'commit', remoteStatus, documentRootPath, message }
  }

  if (shouldRetryPush(remoteStatus)) {
    return { action: 'push_only', remoteStatus, documentRootPath }
  }

  return null
}

async function executeAutomaticCheckpoint(command: AutomaticCheckpointCommand): Promise<ExecutedCheckpoint> {
  if (command.action === 'push_only') {
    return {
      action: 'push_only',
      result: await pushCommittedChanges({ documentRootPath: command.documentRootPath }),
    }
  }

  const result = await executeCommitAction({
    documentRootPath: command.documentRootPath,
    message: command.message ?? '',
    commitMode: commitModeFromRemoteStatus(command.remoteStatus),
  })
  trackEvent('commit_made')
  return { action: 'commit', result }
}

function uniqueDocumentRootPaths(paths: string[]): string[] {
  const seen = new Set<string>()
  return paths.filter((path) => {
    const trimmed = path.trim()
    if (!trimmed || seen.has(trimmed)) return false
    seen.add(trimmed)
    return true
  })
}

export function checkpointDocumentRootPaths({
  automaticDocumentRootPaths,
  documentRootPath,
}: Pick<CommitFlowConfig, 'automaticDocumentRootPaths' | 'documentRootPath'>): string[] {
  const configuredPaths = automaticDocumentRootPaths && automaticDocumentRootPaths.length > 0 ? automaticDocumentRootPaths : [documentRootPath]
  const paths = uniqueDocumentRootPaths(configuredPaths)
  return paths.length > 0 ? paths : [documentRootPath]
}

function checkpointLoadOptions(config: Pick<CommitFlowConfig, 'autoGitAiCommitMessagesEnabled'>) {
  return config.autoGitAiCommitMessagesEnabled === true ? { includeStats: true } : undefined
}

function loadCheckpointModifiedFiles(
  documentRootPath: string,
  config: Pick<CommitFlowConfig, 'autoGitAiCommitMessagesEnabled' | 'loadModifiedFilesForDocumentRootPath'>,
) {
  const options = checkpointLoadOptions(config)
  return options
    ? config.loadModifiedFilesForDocumentRootPath(documentRootPath, options)
    : config.loadModifiedFilesForDocumentRootPath(documentRootPath)
}

async function automaticCheckpointMessage(
  files: ModifiedFile[],
  documentRootPath: string,
  config: Pick<
    CommitFlowConfig,
    'aiFeaturesEnabled' | 'autoGitAiCommitMessagesEnabled' | 'commitMessageTarget' | 'commitMessageTargetReady'
  >,
) {
  if (config.autoGitAiCommitMessagesEnabled !== true) {
    return {
      aiAttempted: false,
      fileCount: files.length,
      message: generateAutomaticCommitMessage(files),
      source: 'fallback' as const,
    }
  }

  const result = await generateCommitMessageDraft({
    aiFeaturesEnabled: config.aiFeaturesEnabled,
    files,
    loadFileDiff: (file) => loadFileDiff({ path: file.path, documentRootPath: file.documentRootPath ?? documentRootPath }),
    target: config.commitMessageTarget,
    targetReady: config.commitMessageTargetReady,
  })
  if (result.message) trackCommitMessageGenerated({ ...result, surface: 'autogit' })
  return result
}

async function checkpointRepository(
  documentRootPath: string,
  config: Pick<
    CommitFlowConfig,
    | 'aiFeaturesEnabled'
    | 'autoGitAiCommitMessagesEnabled'
    | 'commitMessageTarget'
    | 'commitMessageTargetReady'
    | 'loadModifiedFilesForDocumentRootPath'
    | 'resolveRemoteStatusForDocumentRootPath'
  >,
): Promise<RepositoryCheckpointResult> {
  const remoteStatus = await config.resolveRemoteStatusForDocumentRootPath(documentRootPath)
  const modifiedFiles = await loadCheckpointModifiedFiles(documentRootPath, config)
  const draft = await automaticCheckpointMessage(modifiedFiles, documentRootPath, config)
  const command = createAutomaticCheckpointCommand({
    remoteStatus,
    documentRootPath,
    message: draft.message,
  })

  if (!command) {
    return { remoteStatus, status: 'skipped', documentRootPath }
  }

  const { action, result } = await executeAutomaticCheckpoint(command)
  return { action, remoteStatus, result, status: 'executed', documentRootPath }
}

function multiRepositoryCheckpointToast(results: RepositoryCheckpointResult[], t: Translator): string {
  const executedCount = results.filter((result) => result.status === 'executed').length
  const failedCount = results.filter((result) => result.status === 'failed').length
  const rejectedCount = results.filter((result) => result.result && isPushRejected(result.result)).length

  if (executedCount === 0) {
    const firstError = results.find((result) => result.status === 'failed')?.error
    return firstError !== undefined ? formatAutoGitFailureToast(firstError, t) : 'Nothing to commit or push'
  }

  const suffixes = []
  if (rejectedCount > 0) suffixes.push(`${rejectedCount} push rejected`)
  if (failedCount > 0) suffixes.push(`${failedCount} failed`)

  const summary = `AutoGit checkpointed ${executedCount} ${executedCount === 1 ? 'repository' : 'repositories'}`
  return suffixes.length > 0 ? `${summary}; ${suffixes.join(', ')}` : summary
}

async function runCheckpointRefresh({
  loadModifiedFiles,
  resolveRemoteStatusForDocumentRootPath,
  documentRootPaths,
}: Pick<CommitFlowConfig, 'loadModifiedFiles' | 'resolveRemoteStatusForDocumentRootPath'> & {
  documentRootPaths: string[]
}): Promise<void> {
  await loadModifiedFiles()
  await Promise.all([...new Set(documentRootPaths)].map((documentRootPath) => resolveRemoteStatusForDocumentRootPath(documentRootPath)))
}

export async function finalizeCheckpoint(args: FinalizeCheckpointArgs): Promise<void> {
  const {
        result,
        toastMessage,
        loadModifiedFiles,
        resolveRemoteStatusForDocumentRootPath,
        setToastMessage,
        onPushRejected,
        documentRootPaths,
      } = args

      setToastMessage(toastMessage)
      if (isPushRejected(result)) {
        onPushRejected?.()
      }

      await runCheckpointRefresh({
        loadModifiedFiles,
        resolveRemoteStatusForDocumentRootPath,
        documentRootPaths,
      })
    }

export async function runSingleRepositoryCheckpoint(
      targetDocumentRootPath: string,
      config: AutomaticCheckpointRunConfig,
    ): Promise<boolean> {
      const remoteStatus = await config.resolveRemoteStatusForDocumentRootPath(targetDocumentRootPath)
      const modifiedFiles = await loadCheckpointModifiedFiles(targetDocumentRootPath, config)
      const draft = await automaticCheckpointMessage(modifiedFiles, targetDocumentRootPath, config)
      const command = createAutomaticCheckpointCommand({
        remoteStatus,
        documentRootPath: targetDocumentRootPath,
        message: draft.message,
      })

      if (!command) {
        config.setToastMessage(nothingToCommitToast(remoteStatus))
        return false
      }

      const { action, result } = await executeAutomaticCheckpoint(command)
      await finalizeCheckpoint({
        result,
        toastMessage: checkpointToastMessage(result, action),
        loadModifiedFiles: config.loadModifiedFiles,
        resolveRemoteStatusForDocumentRootPath: config.resolveRemoteStatusForDocumentRootPath,
        setToastMessage: config.setToastMessage,
        onPushRejected: config.onPushRejected,
        documentRootPaths: [targetDocumentRootPath],
      })
      return true
    }

async function checkpointRepositories(
      documentRootPaths: string[],
      config: AutomaticCheckpointRunConfig,
    ): Promise<RepositoryCheckpointResult[]> {
      const results: RepositoryCheckpointResult[] = []
      for (const targetDocumentRootPath of documentRootPaths) {
        try {
          results.push(await checkpointRepository(targetDocumentRootPath, config))
        } catch (error) {
          results.push({
            error,
            remoteStatus: null,
            status: 'failed',
            documentRootPath: targetDocumentRootPath,
          })
        }
      }
      return results
    }

export async function runMultipleRepositoryCheckpoint(
      targetDocumentRootPaths: string[],
      config: AutomaticCheckpointRunConfig,
      t: Translator,
    ): Promise<boolean> {
      const results = await checkpointRepositories(targetDocumentRootPaths, config)

      if (results.some((result) => result.result && isPushRejected(result.result))) {
        config.onPushRejected?.()
      }

      config.setToastMessage(multiRepositoryCheckpointToast(results, t))
      await runCheckpointRefresh({
        loadModifiedFiles: config.loadModifiedFiles,
        resolveRemoteStatusForDocumentRootPath: config.resolveRemoteStatusForDocumentRootPath,
        documentRootPaths: targetDocumentRootPaths,
      })
      return results.some((result) => result.status === 'executed' || result.status === 'failed')
    }
