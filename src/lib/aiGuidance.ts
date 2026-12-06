import type { FileEntry } from '../types'
import { createTranslator, getLocaleDateLocale, type AppLocale } from './i18n'

export type AiGuidanceFileState = 'checking' | 'managed' | 'missing' | 'broken' | 'custom'

export interface AiGuidanceStatus {
  agentsState: AiGuidanceFileState
  claudeState: AiGuidanceFileState
  geminiState: AiGuidanceFileState
  canRestore: boolean
}

type RawAiGuidanceStatus = Partial<{
  agents_state: AiGuidanceFileState | null
  claude_state: AiGuidanceFileState | null
  gemini_state: AiGuidanceFileState | null
  can_restore: boolean | null
}>

const GUIDANCE_FILENAMES = new Set(['AGENTS.md', 'CLAUDE.md', 'GEMINI.md'])

export function createCheckingAiGuidanceStatus(): AiGuidanceStatus {
  return {
    agentsState: 'checking',
    claudeState: 'checking',
    geminiState: 'checking',
    canRestore: false,
  }
}

function normalizeFileState(value: string | null | undefined): AiGuidanceFileState {
  switch (value) {
    case 'managed':
    case 'missing':
    case 'broken':
    case 'custom':
      return value
    default:
      return 'checking'
  }
}

export function normalizeAiGuidanceStatus(
  payload: RawAiGuidanceStatus | null | undefined,
): AiGuidanceStatus {
  return {
    agentsState: normalizeFileState(payload?.agents_state),
    claudeState: normalizeFileState(payload?.claude_state),
    geminiState: normalizeFileState(payload?.gemini_state),
    canRestore: payload?.can_restore === true,
  }
}

export function isAiGuidanceStatusChecking(status: AiGuidanceStatus): boolean {
  return status.agentsState === 'checking'
    || status.claudeState === 'checking'
    || status.geminiState === 'checking'
}

export function aiGuidanceNeedsRestore(status: AiGuidanceStatus): boolean {
  if (!status.canRestore || isAiGuidanceStatusChecking(status)) return false
  return status.agentsState === 'missing'
    || status.agentsState === 'broken'
    || status.claudeState === 'missing'
    || status.claudeState === 'broken'
    || status.geminiState === 'missing'
    || status.geminiState === 'broken'
}

export function aiGuidanceUsesCustomFiles(status: AiGuidanceStatus): boolean {
  return status.agentsState === 'custom'
    || status.claudeState === 'custom'
    || status.geminiState === 'custom'
}

function isMissingOrBroken(state: AiGuidanceFileState): boolean {
  return state === 'missing' || state === 'broken'
}

function getBrokenGuidanceSummary(status: AiGuidanceStatus, t: ReturnType<typeof createTranslator>): string | null {
  if (isMissingOrBroken(status.agentsState)) return t('ai.guidance.missing')
  if (isMissingOrBroken(status.claudeState)) return t('ai.guidance.claudeBroken')
  if (status.geminiState === 'missing') return t('ai.guidance.geminiMissing')
  if (status.geminiState === 'broken') return t('ai.guidance.geminiBroken')
  return null
}

function getCustomGuidanceSummary(status: AiGuidanceStatus, locale: AppLocale): string | null {
  const t = createTranslator(locale)
  const customNames = [
    status.agentsState === 'custom' ? 'AGENTS.md' : null,
    status.claudeState === 'custom' ? 'CLAUDE.md' : null,
    status.geminiState === 'custom' ? 'GEMINI.md' : null,
  ].filter((name): name is string => name !== null)
  if (customNames.length > 1) {
    // ICU uses a Cyrillic conjunction for be-Latn; comma separation preserves the supported Latin script.
    const files = locale === 'be-Latn' ? customNames.join(', ')
      : new Intl.ListFormat(getLocaleDateLocale(locale), { style: 'long', type: 'conjunction' }).format(customNames)
    return t('ai.guidance.customFiles', { files })
  }
  if (customNames.length === 1) return t('ai.guidance.customFile', { file: customNames[0] })
  return null
}

export function getAiGuidanceSummary(status: AiGuidanceStatus, locale: AppLocale = 'en'): string {
  const t = createTranslator(locale)
  if (isAiGuidanceStatusChecking(status)) return t('ai.guidance.checking')
  const brokenSummary = getBrokenGuidanceSummary(status, t)
  if (brokenSummary) return brokenSummary
  const customSummary = getCustomGuidanceSummary(status, locale)
  if (customSummary) return customSummary
  return t('ai.guidance.ready')
}

export function buildAiGuidanceRefreshKey(entries: FileEntry[]): string {
  return entries
    .filter((entry) => GUIDANCE_FILENAMES.has(entry.filename))
    .map((entry) => `${entry.path}:${entry.modifiedAt ?? 0}:${entry.fileSize}`)
    .sort()
    .join('|')
}
