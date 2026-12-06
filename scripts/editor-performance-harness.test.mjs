import assert from 'node:assert/strict'
import test from 'node:test'
import vm from 'node:vm'

import { parseArgs } from './editor-performance-options.mjs'
import {
  installSyntheticHandlers,
  largeMarkdown,
  scenarios,
  syntheticEntry,
  syntheticFileEntries,
} from './editor-performance-fixtures.mjs'

import {
  aggregateSamples,
  buildSamplePlan,
} from './editor-performance-statistics.mjs'
import {
  thresholdFailures,
  updateThresholds,
} from './editor-performance-thresholds.mjs'

test('builds explicit discarded warmups before measured samples', () => {
  assert.deepEqual(buildSamplePlan({ iterations: 3, warmups: 2 }), [
    { ordinal: 1, phase: 'warmup' },
    { ordinal: 2, phase: 'warmup' },
    { ordinal: 1, phase: 'measured' },
    { ordinal: 2, phase: 'measured' },
    { ordinal: 3, phase: 'measured' },
  ])
})

test('retains all scenario sizes, defaults and explicit benchmark overrides', () => {
  const defaults = parseArgs([], {}, '/benchmark')
  assert.equal(defaults.iterations, 5)
  assert.equal(defaults.warmups, 1)
  assert.equal(defaults.port, '41742')
  assert.equal(defaults.thresholdsPath, '/benchmark/.editor-performance-thresholds.json')
  assert.deepEqual(defaults.scenarioNames, ['startup', 'list', 'small', 'large'])
  assert.deepEqual(Object.values(scenarios).map(value => value.entryCount), [500, 2000, 500, 500])
  assert.equal(scenarios.small.sectionCount, 5)
  assert.equal(scenarios.large.sectionCount, 460)
  const explicit = parseArgs([
    '--', '--scenario', 'small,large', '--iterations', '2', '--warmups', '0',
    '--port', '41862', '--base-url', 'http://localhost:41862', '--headful', '--update',
    '--thresholds', 'custom.json',
  ], { EDITOR_PERF_ITERATIONS: '7', EDITOR_PERF_WARMUPS: '3' }, '/benchmark')
  assert.deepEqual(explicit, {
    baseUrl: 'http://localhost:41862', headful: true, iterations: 2, port: '41862',
    scenarioNames: ['small', 'large'], thresholdsPath: 'custom.json', update: true, warmups: 0,
  })
})

test('keeps deterministic document bodies and replaces only the primary fixture row', () => {
  const markdown = largeMarkdown(5, 'Perf Small Note')
  const primary = syntheticEntry({ index: 501, markdown, title: 'Perf Small Note' })
  const entries = syntheticFileEntries(500, primary)
  assert.equal(entries.length, 500)
  assert.equal(entries[0], primary)
  assert.equal(entries[1].title, 'Performance Note 0002')
  assert.equal(primary.path, '/performance-fixture/perf-small-note.md')
  assert.equal(primary.fileSize, markdown.length)
  assert.equal(markdown.startsWith('---\ntitle: Perf Small Note\ntype: Note\n---\n'), true)
  assert.equal((markdown.match(/## Section /g) ?? []).length, 5)
})

test('installs snapshot and content handlers before or after the mock registry arrives', async () => {
  const entry = syntheticEntry({ title: 'Fixture' })
  const originalFetch = async () => new globalThis.Response('fallback')
  const window = { fetch: originalFetch, location: { href: 'http://localhost:41862/' } }
  const stored = new Map()
  const context = vm.createContext({
    window, Response: globalThis.Response, URL: globalThis.URL,
    localStorage: { setItem: (key, value) => stored.set(key, value) },
  })
  const install = vm.runInContext(`(${installSyntheticHandlers.toString()})`, context)
  install({ syntheticContent: { [entry.path]: 'body' }, syntheticEntries: [entry] })
  window.__mockHandlers = {}
  const handlers = window.__mockHandlers
  assert.equal(handlers.load_document_locations().selected_root, '/performance-fixture')
  assert.equal(handlers.load_document_locations().recent_folders[0].path, '/performance-fixture')
  assert.equal(handlers.check_document_root_exists({ path: '/performance-fixture' }), true)
  assert.equal(handlers.check_document_root_exists({ path: '/outside-fixture' }), false)
  assert.equal(handlers.read_document_index_snapshot().every(row => row.path.startsWith('/performance-fixture/')), true)
  assert.deepEqual(handlers.read_document_index_snapshot(), [entry])
  assert.equal(handlers.read_vault_snapshot, undefined)
  assert.equal(handlers.read_document_source({ path: entry.path }), 'body')
  assert.equal(handlers.read_document_source({ path: '/missing.md' }), '')
  assert.equal(handlers.validate_document_source({ path: entry.path, content: 'body' }), true)
  assert.equal(handlers.validate_document_source({ path: entry.path, content: 'changed' }), false)
  assert.equal(handlers.read_file_entry({ path: entry.path }), entry)
  assert.equal(stored.get('ink:claude-code-onboarding-dismissed'), '1')
  assert.deepEqual(await (await window.fetch('/api/documents/list')).json(), [entry])
  assert.equal(await (await window.fetch('/api/documents/ping')).text(), 'ok')
  assert.equal(await (await window.fetch('/other')).text(), 'fallback')
  install({ syntheticContent: { [entry.path]: 'body' }, syntheticEntries: [entry] })
  assert.equal(window.__mockHandlers, handlers)
})

test('reports median and p90 aggregates instead of trusting one timing', () => {
  assert.deepEqual(aggregateSamples([100, 20, 30, 40, 50]), {
    median: 40,
    p90: 80,
  })
})

test('fails closed when a scenario budget or measurement is missing', () => {
  const missingBudget = thresholdFailures(
    { scenarios: {} },
    { startup: { medians: { appInteractiveMs: 120 } } },
  )
  const missingMeasurement = thresholdFailures(
    {
      scenarios: {
        startup: {
          metrics: {
            appInteractiveMs: { maxMs: 200 },
          },
        },
      },
    },
    { startup: { medians: { appInteractiveMs: null } } },
  )

  assert.deepEqual(missingBudget, [{
    metricName: 'appInteractiveMs',
    reason: 'missing-threshold',
    scenarioName: 'startup',
    value: 120,
  }])
  assert.deepEqual(missingMeasurement, [{
    maxMs: 200,
    metricName: 'appInteractiveMs',
    reason: 'missing-measurement',
    scenarioName: 'startup',
    value: null,
  }])
})

test('baseline updates ratchet an existing maximum down but never loosen it', () => {
  const thresholds = {
    scenarios: {
      startup: {
        metrics: {
          appInteractiveMs: { baselineMs: 100, maxMs: 150 },
        },
      },
    },
  }

  const faster = updateThresholds(thresholds, {
    startup: {
      fixtureCount: 500,
      medians: { appInteractiveMs: 80 },
      p90s: { appInteractiveMs: 90 },
    },
  })
  const slower = updateThresholds(faster, {
    startup: {
      fixtureCount: 500,
      medians: { appInteractiveMs: 130 },
      p90s: { appInteractiveMs: 140 },
    },
  })

  assert.ok(faster.scenarios.startup.metrics.appInteractiveMs.maxMs < 150)
  assert.equal(
    slower.scenarios.startup.metrics.appInteractiveMs.maxMs,
    faster.scenarios.startup.metrics.appInteractiveMs.maxMs,
  )
})
