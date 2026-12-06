import type { Settings, DocumentWidthMode } from '../types'
import { trackEvent } from '../lib/telemetry'
import {
  trackAiFeaturesEnabledChanged,
  trackDateDisplayFormatChanged,
  trackDefaultDocumentWidthChanged,
  trackGitFeaturesEnabledChanged,
} from '../lib/productAnalytics'
import { areAiFeaturesEnabled } from '../lib/aiFeatures'
import { areGitFeaturesEnabled } from '../lib/gitSettings'
import { areAutomaticUpdateChecksEnabled } from '../lib/automaticUpdateChecks'
import {
  DEFAULT_DATE_DISPLAY_FORMAT,
  normalizeDateDisplayFormat,
  type DateDisplayFormat,
} from '../utils/dateDisplay'
import { DEFAULT_DOCUMENT_WIDTH_MODE, normalizeDocumentWidthMode } from '../utils/documentWidth'

export interface SettingsPreferenceDraft {
  analytics: boolean
  aiFeaturesEnabled: boolean
  autoGitAiCommitMessagesEnabled: boolean
  automaticUpdateChecksEnabled: boolean
  dateDisplayFormat: DateDisplayFormat
  defaultDocumentWidth: DocumentWidthMode
  gitFeaturesEnabled: boolean
  persistedWorkspacePreference: boolean
}

function numericFlag(value: boolean): number {
  return value ? 1 : 0
}

function trackPreferenceChange<Value>(
  previous: Value,
  next: Value,
  trackChange: (value: Value) => void,
): void {
  if (previous !== next) trackChange(next)
}

function trackEnabledPreferenceChange(
  previous: boolean,
  next: boolean,
  eventName: string,
): void {
  trackPreferenceChange(previous, next, (enabled) => {
    trackEvent(eventName, { enabled: numericFlag(enabled) })
  })
}

export function trackTelemetryConsentChange(previousAnalytics: boolean, nextAnalytics: boolean): void {
  if (!previousAnalytics && nextAnalytics) trackEvent('telemetry_opted_in')
  if (previousAnalytics && !nextAnalytics) trackEvent('telemetry_opted_out')
}

export function trackSettingsPreferenceChanges(settings: Settings, draft: SettingsPreferenceDraft): void {
  trackPreferenceChange(areAiFeaturesEnabled(settings), draft.aiFeaturesEnabled, trackAiFeaturesEnabledChanged)
  trackPreferenceChange(areGitFeaturesEnabled(settings), draft.gitFeaturesEnabled, trackGitFeaturesEnabledChanged)
  trackEnabledPreferenceChange(
    settings.autogit_use_ai_commit_messages === true,
    draft.autoGitAiCommitMessagesEnabled,
    'autogit_ai_commit_messages_changed',
  )
  trackEnabledPreferenceChange(
    areAutomaticUpdateChecksEnabled(settings),
    draft.automaticUpdateChecksEnabled,
    'automatic_update_checks_changed',
  )
  trackPreferenceChange(
    normalizeDateDisplayFormat(settings.date_display_format) ?? DEFAULT_DATE_DISPLAY_FORMAT,
    draft.dateDisplayFormat,
    trackDateDisplayFormatChanged,
  )
  trackPreferenceChange(
    normalizeDocumentWidthMode(settings.document_width_mode) ?? DEFAULT_DOCUMENT_WIDTH_MODE,
    draft.defaultDocumentWidth,
    trackDefaultDocumentWidthChanged,
  )
  trackEnabledPreferenceChange(
    settings.multi_workspace_enabled === true,
    draft.persistedWorkspacePreference,
    'multi_workspace_mode_changed',
  )
}
