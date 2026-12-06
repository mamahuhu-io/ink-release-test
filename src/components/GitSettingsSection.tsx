import { invoke } from '@tauri-apps/api/core'
import { useEffect, useState } from 'react'
import type { createTranslator } from '../lib/i18n'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import type { GitProviderId, GitDocumentContext } from '../types'
import { GitProviderSettingsRows } from './GitProviderSettingsRows'
import {
  NumberInputControl,
  SectionHeading,
  SettingsGroup,
  SettingsRow,
  SettingsSwitchRow,
} from './SettingsControls'

type Translate = ReturnType<typeof createTranslator>

interface GitSettingsSectionProps {
  autoGitEnabled: boolean
  autoGitAiCommitMessagesEnabled: boolean
  autoGitIdleThresholdSeconds: number
  autoGitInactiveThresholdSeconds: number
  gitProvider: GitProviderId
  gitFeaturesEnabled: boolean
  gitWslDistro: string | null
  hasGitRepository: boolean
  documentRootPath: string
  setAutoGitEnabled: (value: boolean) => void
  setAutoGitAiCommitMessagesEnabled: (value: boolean) => void
  setAutoGitIdleThresholdSeconds: (value: number) => void
  setAutoGitInactiveThresholdSeconds: (value: number) => void
  setGitFeaturesEnabled: (value: boolean) => void
  setGitProvider: (value: GitProviderId) => void
  setGitWslDistro: (value: string | null) => void
  t: Translate
}

function describeAutoGitAvailability(
  gitFeaturesEnabled: boolean,
  hasGitRepository: boolean,
  t: Translate,
): string {
  if (!gitFeaturesEnabled) return t('settings.autogit.description.gitDisabled')
  return hasGitRepository
    ? t('settings.autogit.description.enabled')
    : t('settings.autogit.description.disabled')
}

function useGitDocumentContext(documentRootPath: string): GitDocumentContext | null {
  const [workspace, setWorkspace] = useState<{ info: GitDocumentContext; path: string } | null>(null)
  useEffect(() => {
    if (!documentRootPath) return
    let cancelled = false
    const request = isTauri()
      ? invoke<GitDocumentContext>('get_git_document_context', { documentRootPath: documentRootPath })
      : mockInvoke<GitDocumentContext>('get_git_document_context', { documentRootPath: documentRootPath })
    request
      .then((info) => {
        if (!cancelled) setWorkspace({ info, path: documentRootPath })
      })
      .catch(() => {
        if (!cancelled) setWorkspace(null)
      })
    return () => {
      cancelled = true
    }
  }, [documentRootPath])
  return workspace?.path === documentRootPath ? workspace.info : null
}

function GitRepositoryRootRow({ t, workspace }: { t: Translate; workspace: GitDocumentContext | null }) {
  if (!workspace?.repositoryRoot) return null
  const description = workspace.rootRelation === 'ancestor'
    ? t('settings.git.repositoryRootParentDescription')
    : t('settings.git.repositoryRootFolderDescription')

  return (
    <SettingsRow label={t('settings.git.repositoryRoot')} description={description}>
      <span
        className="block max-w-80 break-all text-right text-xs text-muted-foreground"
        data-testid="settings-git-root"
      >
        {workspace.repositoryRoot}
      </span>
    </SettingsRow>
  )
}

function AutoGitSettingsRows({
  autoGitAiCommitMessagesEnabled,
  autoGitEnabled,
  autoGitIdleThresholdSeconds,
  autoGitInactiveThresholdSeconds,
  gitControlsAvailable,
  gitFeaturesEnabled,
  hasGitRepository,
  setAutoGitAiCommitMessagesEnabled,
  setAutoGitEnabled,
  setAutoGitIdleThresholdSeconds,
  setAutoGitInactiveThresholdSeconds,
  t,
}: Pick<GitSettingsSectionProps,
  | 'autoGitAiCommitMessagesEnabled'
  | 'autoGitEnabled'
  | 'autoGitIdleThresholdSeconds'
  | 'autoGitInactiveThresholdSeconds'
  | 'gitFeaturesEnabled'
  | 'hasGitRepository'
  | 'setAutoGitAiCommitMessagesEnabled'
  | 'setAutoGitEnabled'
  | 'setAutoGitIdleThresholdSeconds'
  | 'setAutoGitInactiveThresholdSeconds'
  | 't'
> & { gitControlsAvailable: boolean }) {
  return (
    <>
      <SettingsSwitchRow
        label={t('settings.autogit.enable')}
        description={gitControlsAvailable
          ? t('settings.autogit.enableDescription')
          : describeAutoGitAvailability(gitFeaturesEnabled, hasGitRepository, t)}
        checked={autoGitEnabled}
        onChange={setAutoGitEnabled}
        disabled={!gitControlsAvailable}
        testId="settings-autogit-enabled"
      />
      <SettingsSwitchRow
        label={t('settings.autogit.aiCommitMessages')}
        description={t('settings.autogit.aiCommitMessagesDescription')}
        checked={autoGitAiCommitMessagesEnabled}
        onChange={setAutoGitAiCommitMessagesEnabled}
        disabled={!gitControlsAvailable}
        testId="settings-autogit-ai-commit-messages"
      />
      <SettingsRow label={t('settings.autogit.idleThreshold')} description={t('settings.autogit.idleThresholdDescription')} controlWidth="compact">
        <NumberInputControl ariaLabel={t('settings.autogit.idleThreshold')} value={autoGitIdleThresholdSeconds} onValueChange={setAutoGitIdleThresholdSeconds} testId="settings-autogit-idle-threshold" disabled={!gitControlsAvailable} />
      </SettingsRow>
      <SettingsRow label={t('settings.autogit.inactiveThreshold')} description={t('settings.autogit.inactiveThresholdDescription')} controlWidth="compact">
        <NumberInputControl ariaLabel={t('settings.autogit.inactiveThreshold')} value={autoGitInactiveThresholdSeconds} onValueChange={setAutoGitInactiveThresholdSeconds} testId="settings-autogit-inactive-threshold" disabled={!gitControlsAvailable} />
      </SettingsRow>
    </>
  )
}

export function GitSettingsSection(props: GitSettingsSectionProps) {
  const {
    gitProvider,
    gitFeaturesEnabled,
    gitWslDistro,
    hasGitRepository,
    documentRootPath,
    setGitFeaturesEnabled,
    setGitProvider,
    setGitWslDistro,
    t,
  } = props
  const workspace = useGitDocumentContext(documentRootPath)
  const gitControlsAvailable = gitFeaturesEnabled && hasGitRepository

  return (
    <>
      <SectionHeading title={t('settings.autogit.title')} />

      <SettingsGroup>
        <SettingsSwitchRow
          label={t('settings.git.enable')}
          description={t('settings.git.enableDescription')}
          checked={gitFeaturesEnabled}
          onChange={setGitFeaturesEnabled}
          testId="settings-git-enabled"
        />

        <GitProviderSettingsRows
          gitProvider={gitProvider}
          gitWslDistro={gitWslDistro}
          setGitProvider={setGitProvider}
          setGitWslDistro={setGitWslDistro}
          t={t}
        />

        <GitRepositoryRootRow t={t} workspace={workspace} />

        <AutoGitSettingsRows {...props} gitControlsAvailable={gitControlsAvailable} />
      </SettingsGroup>
    </>
  )
}
