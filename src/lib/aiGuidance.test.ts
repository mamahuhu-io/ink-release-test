import { describe, expect, it } from 'vitest'
import {
  buildAiGuidanceRefreshKey,
  createCheckingAiGuidanceStatus,
  getAiGuidanceSummary,
  normalizeAiGuidanceStatus,
  aiGuidanceNeedsRestore,
  aiGuidanceUsesCustomFiles,
} from './aiGuidance'
import type { FileEntry } from '../types'
import { loadLocale } from './i18n'

function makeEntry(filename: string, overrides: Partial<FileEntry> = {}): FileEntry {
  return {
    path: `/vault/${filename}`,
    filename,
    title: filename.replace(/\.md$/, ''),
    isA: null,
    aliases: [],
    belongsTo: [],
    relatedTo: [],
    status: null,
    archived: false,
    modifiedAt: 10,
    createdAt: 5,
    fileSize: 20,
    snippet: '',
    wordCount: 0,
    relationships: {},
    icon: null,
    color: null,
    order: null,
    sidebarLabel: null,
    template: null,
    sort: null,
    view: null,
    visible: true,
    organized: false,
    favorite: false,
    favoriteIndex: null,
    listPropertiesDisplay: [],
    outgoingLinks: [],
    properties: {},
    hasH1: true,
    fileKind: 'markdown',
    ...overrides,
  }
}

describe('aiGuidance helpers', () => {
  it('starts in checking state', () => {
    expect(createCheckingAiGuidanceStatus()).toEqual({
      agentsState: 'checking',
      claudeState: 'checking',
      geminiState: 'checking',
      canRestore: false,
    })
  })

  it('normalizes raw backend payloads', () => {
    expect(normalizeAiGuidanceStatus({
      agents_state: 'managed',
      claude_state: 'broken',
      gemini_state: 'missing',
      can_restore: true,
    })).toEqual({
      agentsState: 'managed',
      claudeState: 'broken',
      geminiState: 'missing',
      canRestore: true,
    })
  })

  it('detects restoreable and custom states', () => {
    const restoreable = normalizeAiGuidanceStatus({
      agents_state: 'missing',
      claude_state: 'managed',
      gemini_state: 'managed',
      can_restore: true,
    })
    const custom = normalizeAiGuidanceStatus({
      agents_state: 'custom',
      claude_state: 'managed',
      gemini_state: 'managed',
      can_restore: false,
    })

    expect(aiGuidanceNeedsRestore(restoreable)).toBe(true)
    expect(getAiGuidanceSummary(restoreable)).toBe('Ink guidance missing or broken')
    expect(aiGuidanceUsesCustomFiles(custom)).toBe(true)
    expect(getAiGuidanceSummary(custom)).toBe('Using custom AGENTS.md')
  })

  it('summarizes optional Gemini guidance states', () => {
    const missing = normalizeAiGuidanceStatus({
      agents_state: 'managed',
      claude_state: 'managed',
      gemini_state: 'missing',
      can_restore: true,
    })
    const custom = normalizeAiGuidanceStatus({
      agents_state: 'managed',
      claude_state: 'managed',
      gemini_state: 'custom',
      can_restore: false,
    })

    expect(aiGuidanceNeedsRestore(missing)).toBe(true)
    expect(getAiGuidanceSummary(missing)).toBe('Gemini guidance can be created')
    expect(aiGuidanceUsesCustomFiles(custom)).toBe(true)
    expect(getAiGuidanceSummary(custom)).toBe('Using custom GEMINI.md')
  })

  it('builds a refresh key from AGENTS and CLAUDE entries only', () => {
    const key = buildAiGuidanceRefreshKey([
      makeEntry('alpha.md'),
      makeEntry('CLAUDE.md', { modifiedAt: 20, fileSize: 30 }),
      makeEntry('GEMINI.md', { modifiedAt: 25, fileSize: 35 }),
      makeEntry('AGENTS.md', { modifiedAt: 15, fileSize: 40 }),
    ])

    expect(key).toBe('/vault/AGENTS.md:15:40|/vault/CLAUDE.md:20:30|/vault/GEMINI.md:25:35')
  })
})


it.each([
  ['checking', 'managed', 'managed', 'en', 'Checking folder guidance…'],
  ['checking', 'managed', 'managed', 'zh-CN', '正在检查文件夹指引…'],
  ['missing', 'managed', 'managed', 'zh-CN', 'Ink指引缺失或损坏'],
  ['managed', 'broken', 'managed', 'zh-CN', 'Claude兼容指引文件缺失或损坏'],
  ['managed', 'managed', 'missing', 'zh-CN', '可以创建Gemini指引'],
  ['managed', 'managed', 'broken', 'zh-CN', 'Gemini指引缺失或损坏'],
  ['custom', 'custom', 'custom', 'zh-CN', '正在使用自定义文件：AGENTS.md、CLAUDE.md和GEMINI.md'],
  ['custom', 'custom', 'custom', 'it-IT', 'File personalizzati attivi: AGENTS.md, CLAUDE.md e GEMINI.md'],
  ['custom', 'custom', 'custom', 'be-Latn', 'Vykarystoŭvajucca ŭlasnyja fajly: AGENTS.md, CLAUDE.md, GEMINI.md'],
  ['managed', 'custom', 'managed', 'zh-CN', '正在使用自定义CLAUDE.md'],
  ['managed', 'managed', 'managed', 'zh-CN', 'Ink指引已就绪'],
] as const)('localizes guidance %s/%s/%s in %s', async (agentsState, claudeState, geminiState, locale, expected) => {
  await loadLocale(locale)
  expect(getAiGuidanceSummary({ agentsState, claudeState, geminiState, canRestore: false }, locale)).toBe(expected)
})
