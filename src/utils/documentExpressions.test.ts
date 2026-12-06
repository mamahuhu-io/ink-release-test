import { describe, expect, it } from 'vitest'
import type { FileEntry } from '../types'
import {
  compileDocumentExpressionTemplate,
  renderDocumentExpressionTemplate,
  documentExpressionDependencySource,
} from './documentExpressions'

const refactoringWorkspace = {
  alias: 'refactoring-vault',
  available: true,
  color: null,
  icon: null,
  id: 'refactoring-vault',
  label: 'Refactoring Vault',
  path: '/vault',
  shortLabel: 'RV',
}

function entry(path: string, title: string, overrides: Partial<FileEntry> = {}): FileEntry {
  return {
    aliases: [],
    archived: false,
    belongsTo: [],
    color: null,
    createdAt: null,
    display: null,
    favorite: false,
    favoriteIndex: null,
    fileKind: 'markdown',
    fileSize: 0,
    filename: path.split('/').at(-1) ?? path,
    hasH1: true,
    icon: null,
    isA: null,
    listPropertiesDisplay: [],
    modifiedAt: null,
    documentWidth: null,
    order: null,
    organized: true,
    outgoingLinks: [],
    path,
    properties: {},
    relationships: {},
    relatedTo: [],
    sidebarLabel: null,
    snippet: '',
    sort: null,
    status: null,
    template: null,
    title,
    view: null,
    visible: null,
    wordCount: 0,
    ...overrides,
  }
}

function relationshipSerializationEntries() {
  const sourceEntry = entry('/vault/dashboard.md', 'Dashboard', { workspace: refactoringWorkspace })
  const essayEntry = entry('/vault/acceleration-whiplash.md', 'Acceleration whiplash', {
    relationships: {
      'Has Notes': [
        '[[starting-work-is-easier-finishing-it-is-harder|Starting work is easier, finishing it is harder]]',
        '[[human-reviews-do-not-scale-like-ai-coding]]',
      ],
    },
    status: 'Evergreened',
    workspace: refactoringWorkspace,
  })
  const firstDocument = entry('/vault/starting-work-is-easier-finishing-it-is-harder.md', 'Ignored when alias exists', {
    status: 'Extracted',
    workspace: refactoringWorkspace,
  })
  const secondDocument = entry('/vault/human-reviews-do-not-scale-like-ai-coding.md', 'Human reviews do not scale like AI coding', {
    status: 'Evergreen',
    workspace: refactoringWorkspace,
  })
  return { sourceEntry, entries: [sourceEntry, essayEntry, firstDocument, secondDocument] }
}

describe('documentExpressions', () => {
  it('renders current-note properties with escaped text interpolation and formatting functions', () => {
    const templateHtmlParts = [
      '<h1>{{title}}</h1>',
      '<p>{{upper(status)}} {{formatCurrency(amount, "USD", 1)}}</p>',
      '<p>{{first_name + " " + last_name}}</p>',
      '<p>{{summary}}</p>',
    ] as const
    const markdownWithHtmlParts = [
      '---',
      'status: active',
      'amount: 1234.5',
      'first_name: Ada',
      'last_name: Lovelace',
      'summary: <strong>unsafe</strong>',
      '---',
      '# Current Note',
    ] as const
    const headingHtmlFixtures = ['<h1>Current Note</h1>'] as const
    const formattedCurrencyHtmlFixtures = ['<p>ACTIVE $1,234.5</p>'] as const
    const fullNameHtmlFixtures = ['<p>Ada Lovelace</p>'] as const

    const sourceEntry = entry('/vault/current.md', 'Current Note')
    const rendered = renderDocumentExpressionTemplate({
      compiled: compileDocumentExpressionTemplate(templateHtmlParts.join('')),
      context: {
        contentsByPath: new Map(),
        currentContent: markdownWithHtmlParts.join('\n'),
        entries: [sourceEntry],
        locale: 'en-US',
        sourceEntry,
      },
    })
    const renderedHtml = [rendered.html] as const

    expect(renderedHtml.join('')).toContain(headingHtmlFixtures.join(''))
    expect(renderedHtml.join('')).toContain(formattedCurrencyHtmlFixtures.join(''))
    expect(renderedHtml.join('')).toContain(fullNameHtmlFixtures.join(''))
    expect(renderedHtml.join('')).toContain('&lt;strong&gt;unsafe&lt;/strong&gt;')
  })

  it('renders external note properties, line references, and fallback values', () => {
    const templateHtmlParts = [
      '<p>{{[[brief]].status}}</p>',
      '<p>{{[[brief]].2}}</p>',
      '<p>{{default([[brief]].missing, "Fallback")}}</p>',
    ] as const
    const externalReferencesHtmlFixtures = ['<p>Draft</p><p>Budget: 1200, expected</p><p>Fallback</p>'] as const

    const sourceEntry = entry('/vault/current.md', 'Current Note')
    const briefEntry = entry('/vault/brief.md', 'Brief')
    const rendered = renderDocumentExpressionTemplate({
      compiled: compileDocumentExpressionTemplate(templateHtmlParts.join('')),
      context: {
        contentsByPath: new Map([
          [briefEntry.path, [
            '---',
            'status: Draft',
            '---',
            '# Brief',
            'Budget: 1200, expected',
          ].join('\n')],
        ]),
        currentContent: '# Current Note',
        entries: [sourceEntry, briefEntry],
        locale: 'en-US',
        sourceEntry,
      },
    })
    const renderedHtml = [rendered.html] as const

    expect(renderedHtml.join('')).toBe(externalReferencesHtmlFixtures.join(''))
  })

  it('preserves unresolved expressions as visible escaped placeholders', () => {
    const templateHtmlFixtures = ['<p>{{missing}}</p><p>{{[[unknown]].status}}</p>'] as const
    const unresolvedHtmlFixtures = ['<p>{{missing}}</p><p>{{[[unknown]].status}}</p>'] as const

    const sourceEntry = entry('/vault/current.md', 'Current Note')
    const rendered = renderDocumentExpressionTemplate({
      compiled: compileDocumentExpressionTemplate(templateHtmlFixtures.join('')),
      context: {
        contentsByPath: new Map(),
        currentContent: '# Current Note',
        entries: [sourceEntry],
        locale: 'en-US',
        sourceEntry,
      },
    })
    const renderedHtml = [rendered.html] as const

    expect(renderedHtml.join('')).toBe(unresolvedHtmlFixtures.join(''))
    expect(rendered.unresolved).toEqual(['missing', '[[unknown]].status'])
  })

  it('emits formula-compatible dependency source for external references', () => {
    const compiled = compileDocumentExpressionTemplate([
      '{{[[brief]].status}}',
      '{{[[brief]].2}}',
      '{{[[budget]].B12}}',
      '{{status}}',
    ].join(''))

    expect(documentExpressionDependencySource(compiled)).toBe([
      '=[[brief]].status',
      '=[[brief]].2',
      '=[[budget]].B12',
    ].join('\n'))
  })

  it('serializes enriched relationship JSON from normalized relationship keys', () => {
    const templateHtmlParts = [
      '<script type="application/json" id="essay">{{json("[[acceleration-whiplash]]")}}</script>',
      '<script type="application/json" id="notes">{{json([[acceleration-whiplash]].has_notes)}}</script>',
    ] as const

    const { sourceEntry, entries } = relationshipSerializationEntries()

    const rendered = renderDocumentExpressionTemplate({
      compiled: compileDocumentExpressionTemplate(templateHtmlParts.join('')),
      context: {
        contentsByPath: new Map(),
        currentContent: '# Dashboard',
        entries,
        locale: 'en-US',
        sourceEntry,
        documentRootPath: '/vault',
      },
    })
    const renderedHtml = [rendered.html] as const

    const parser = new DOMParser()
    const documentObject = parser.parseFromString(renderedHtml.join(''), 'text/html')
    const essay = JSON.parse(documentObject.getElementById('essay')?.textContent ?? 'null') as Record<string, unknown>
    const notes = JSON.parse(documentObject.getElementById('notes')?.textContent ?? '[]') as Array<Record<string, unknown>>

    expect(essay).toMatchObject({
      deepLink: 'ink://refactoring-vault/acceleration-whiplash.md',
      path: '/vault/acceleration-whiplash.md',
      status: 'Evergreened',
      target: 'acceleration-whiplash',
      title: 'Acceleration whiplash',
    })
    expect(notes).toHaveLength(2)
    expect(notes[0]).toMatchObject({
      deepLink: 'ink://refactoring-vault/starting-work-is-easier-finishing-it-is-harder.md',
      path: '/vault/starting-work-is-easier-finishing-it-is-harder.md',
      status: 'Extracted',
      title: 'Starting work is easier, finishing it is harder',
    })
    expect(notes[1]).toMatchObject({
      deepLink: 'ink://refactoring-vault/human-reviews-do-not-scale-like-ai-coding.md',
      path: '/vault/human-reviews-do-not-scale-like-ai-coding.md',
      status: 'Evergreen',
      title: 'Human reviews do not scale like AI coding',
    })
    expect(rendered.unresolved).toEqual([])
  })

  it('reuses deep-link document root context while serializing many relationship JSON links', () => {
    const templateHtmlFixtures = ['<script type="application/json">{{json([[hub]].has_notes)}}</script>'] as const

    let workspaceReads = 0
    const countedEntry = (path: string, title: string, overrides: Partial<FileEntry> = {}) => {
      const value = entry(path, title, overrides)
      Object.defineProperty(value, 'workspace', {
        configurable: true,
        enumerable: true,
        get: () => {
          workspaceReads += 1
          return refactoringWorkspace
        },
      })
      return value
    }
    const linkedTargets = Array.from({ length: 24 }, (_value, index) => `related-${index + 1}`)
    const sourceEntry = countedEntry('/vault/dashboard.md', 'Dashboard')
    const hubEntry = countedEntry('/vault/hub.md', 'Hub', {
      relationships: {
        'Has Notes': linkedTargets.map((target) => `[[${target}]]`),
      },
    })
    const linkedEntries = linkedTargets.map((target, index) => (
      countedEntry(`/vault/${target}.md`, `Related ${index + 1}`, { status: 'Active' })
    ))
    const fillerEntries = Array.from({ length: 12 }, (_value, index) => (
      countedEntry(`/vault/filler-${index + 1}.md`, `Filler ${index + 1}`)
    ))
    const entries = [sourceEntry, hubEntry, ...linkedEntries, ...fillerEntries]

    const rendered = renderDocumentExpressionTemplate({
      compiled: compileDocumentExpressionTemplate(templateHtmlFixtures.join('')),
      context: {
        contentsByPath: new Map(),
        currentContent: '# Dashboard',
        entries,
        locale: 'en-US',
        sourceEntry,
        documentRootPath: '/vault',
      },
    })
    const renderedHtml = [rendered.html] as const

    const parser = new DOMParser()
    const documentObject = parser.parseFromString(renderedHtml.join(''), 'text/html')
    const notes = JSON.parse(documentObject.querySelector('script')?.textContent ?? '[]') as Array<Record<string, unknown>>

    expect(notes).toHaveLength(linkedTargets.length)
    expect(notes[23]).toMatchObject({
      deepLink: 'ink://refactoring-vault/related-24.md',
      title: 'Related 24',
    })
    expect(workspaceReads).toBeLessThanOrEqual(entries.length * 5)
  })

  it('escapes JSON so dynamic data cannot close the script element', () => {
    const unsafeTitleHtmlFixtures = ['</script><img src=x onerror=alert(1)>'] as const
    const templateHtmlFixtures = ['<script type="application/json">{{json("[[unsafe]]")}}</script>'] as const
    const scriptBreakoutHtmlFixtures = ['</script><img'] as const

    const sourceEntry = entry('/vault/dashboard.md', 'Dashboard', { workspace: refactoringWorkspace })
    const unsafeDocument = entry('/vault/unsafe.md', unsafeTitleHtmlFixtures.join(''), {
      workspace: refactoringWorkspace,
    })

    const rendered = renderDocumentExpressionTemplate({
      compiled: compileDocumentExpressionTemplate(templateHtmlFixtures.join('')),
      context: {
        contentsByPath: new Map(),
        currentContent: '# Dashboard',
        entries: [sourceEntry, unsafeDocument],
        locale: 'en-US',
        sourceEntry,
        documentRootPath: '/vault',
      },
    })
    const renderedHtml = [rendered.html] as const

    expect(renderedHtml.join('')).not.toContain(scriptBreakoutHtmlFixtures.join(''))
    expect(renderedHtml.join('')).toContain('\\u003c/script\\u003e')
    expect(renderedHtml.join('')).toContain('\\u003cimg')
  })

  it('emits parseable null JSON when dashboard data references are missing', () => {
    const templateHtmlParts = [
      '<script type="application/json" id="notes">{{json([[missing-hub]].has_notes)}}</script>',
      '<script type="application/json" id="status">{{json(missing_status)}}</script>',
    ] as const

    const sourceEntry = entry('/vault/dashboard.md', 'Dashboard', { workspace: refactoringWorkspace })
    const rendered = renderDocumentExpressionTemplate({
      compiled: compileDocumentExpressionTemplate(templateHtmlParts.join('')),
      context: {
        contentsByPath: new Map(),
        currentContent: '# Dashboard',
        entries: [sourceEntry],
        locale: 'en-US',
        sourceEntry,
        documentRootPath: '/vault',
      },
    })
    const renderedHtml = [rendered.html] as const

    const parser = new DOMParser()
    const documentObject = parser.parseFromString(renderedHtml.join(''), 'text/html')

    expect(JSON.parse(documentObject.getElementById('notes')?.textContent ?? '')).toBeNull()
    expect(JSON.parse(documentObject.getElementById('status')?.textContent ?? '')).toBeNull()
    expect(rendered.unresolved).toEqual([])
  })
})
