#!/usr/bin/env node
/* global document, fetch, HTMLElement, performance, requestAnimationFrame, setTimeout */

import { spawn } from 'node:child_process'
import console from 'node:console'
import { mkdir, writeFile } from 'node:fs/promises'
import process from 'node:process'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'
import {
  aggregateSamples,
  buildSamplePlan,
} from './editor-performance-statistics.mjs'
import {
  printSummary,
  printThresholdFailures,
  readThresholds,
  thresholdFailures,
  updateThresholds,
  writeThresholds,
} from './editor-performance-thresholds.mjs'

import { parseArgs } from './editor-performance-options.mjs'
import {
  installSyntheticDocumentRoot, largeMarkdown, scenarios, syntheticEntry, syntheticFileEntries,
} from './editor-performance-fixtures.mjs'

const rootDir = process.cwd()
const metricLabels = {
  blockApplyMs: 'block apply',
  blockResolveMs: 'block resolve',
  editFrameMs: 'edit frame',
  editorVisibleMs: 'editor visible',
  firstContentMs: 'first content rendered',
  fullAppliedMs: 'full note applied',
  noteOpenEditorSwapMs: 'note open editor swap',
  noteOpenTotalMs: 'note open total',
  activeDocumentRootUsableMs: 'active document root usable',
  appInteractiveMs: 'app interactive',
  listScrollReadyMs: 'list scroll rendered',
  reactShellMs: 'React shell',
}

const options = parseArgs(process.argv.slice(2))
const thresholdsPath = resolve(rootDir, options.thresholdsPath)
let devServer = null
let stoppingDevServer = false

function round(value) {
  return value === null ? null : Math.round(value * 10) / 10
}

const waitForServer = async (url) => {
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url)
      if (response.ok) return
    } catch (error) {
      void error
    }
    await new Promise(resolveWait => setTimeout(resolveWait, 250))
  }
  throw new Error(`Timed out waiting for dev server: ${url}`)
}

async function startDevServer() {
  if (options.baseUrl) return options.baseUrl

  const baseUrl = `http://127.0.0.1:${options.port}`
  devServer = spawn(
    'pnpm',
    ['preview', '--host', '127.0.0.1', '--port', options.port, '--strictPort'],
    {
      cwd: rootDir,
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  )
  devServer.stdout?.on('data', chunk => process.stdout.write(`[perf-server] ${chunk}`))
  devServer.stderr?.on('data', chunk => process.stderr.write(`[perf-server] ${chunk}`))
  devServer.on('exit', (code, signal) => {
    if (stoppingDevServer) return
    if (signal || code === 0) return
    console.error(`[perf-server] exited with status ${code}`)
  })

  await waitForServer(baseUrl)
  return baseUrl
}

function stopDevServer() {
  if (!devServer || devServer.killed) return
  stoppingDevServer = true
  devServer.stdout?.removeAllListeners('data')
  devServer.stderr?.removeAllListeners('data')
  devServer.kill('SIGTERM')
}

async function measureEditFrame(page) {
  return await page.evaluate(async () => {
    const root = document.querySelector('.bn-editor')
    const editable = root?.querySelector('[contenteditable="true"]') ?? root
    if (!root || !(editable instanceof HTMLElement)) return null

    editable.focus()
    const startedAt = performance.now()
    document.execCommand('insertText', false, 'x')
    await new Promise(resolveFrame => requestAnimationFrame(() => resolveFrame()))
    return performance.now() - startedAt
  })
}

function durationFromLog(logs, pattern) {
  for (const line of logs) {
    const match = line.match(pattern)
    if (match?.[1]) return Number(match[1])
  }
  return null
}

function parsePerfMetrics(perfLogs) {
  return {
    blockApplyMs: durationFromLog(perfLogs, /editorBlockApply .* duration=([\d.]+)ms/),
    blockResolveMs: durationFromLog(perfLogs, /editorBlockResolve .* duration=([\d.]+)ms/),
    noteOpenEditorSwapMs: durationFromLog(perfLogs, /noteOpen .* editorSwap=([\d.]+)ms/),
    noteOpenTotalMs: durationFromLog(perfLogs, /noteOpen .* total=([\d.]+)ms/),
  }
}

async function openFixturePage({ baseUrl, browser, contentByPath, entries }) {
  const context = await browser.newContext()
  const page = await context.newPage()
  const perfLogs = []
  page.on('console', (message) => {
    const text = message.text()
    if (text.includes('[perf]')) perfLogs.push(text)
  })
  await installSyntheticDocumentRoot(page, entries, contentByPath)
  await page.goto(baseUrl, { timeout: 90_000, waitUntil: 'domcontentloaded' })
  await page.getByText('Set up later', { exact: true }).click({ timeout: 2_000 }).catch(() => {})
  return { context, page, perfLogs }
}

async function startupMarkMs(page, phase) {
  const markName = `ink:${phase}`
  await page.waitForFunction(
    name => performance.getEntriesByName(name, 'mark').length > 0,
    markName,
    { timeout: 30_000 },
  )
  return await page.evaluate(
    name => performance.getEntriesByName(name, 'mark')[0]?.startTime ?? null,
    markName,
  )
}

const runStartupIteration = async ({ baseUrl, browser, scenario }) => {
  const entries = syntheticFileEntries(scenario.entryCount)
  const fixture = await openFixturePage({
    baseUrl,
    browser,
    contentByPath: {},
    entries,
  })
  try {
    return {
      activeDocumentRootUsableMs: await startupMarkMs(fixture.page, 'active_usable'),
      appInteractiveMs: await startupMarkMs(fixture.page, 'app_interactive'),
      perfLogs: fixture.perfLogs,
      reactShellMs: await startupMarkMs(fixture.page, 'react_shell'),
    }
  } finally {
    await fixture.context.close()
  }
}

async function measureListScroll(page, entryCount) {
  const scroller = page.locator('[data-testid="virtuoso-scroller"]')
  await scroller.waitFor({ state: 'visible', timeout: 30_000 })
  return await scroller.evaluate(async (element, expectedCount) => {
    const lastRenderedIndex = () => {
      const items = [...document.querySelectorAll('[data-testid="virtuoso-item-list"] [data-index]')]
      return Math.max(...items.map(item => Number(item.getAttribute('data-index') ?? '-1')))
    }
    const startedAt = performance.now()
    element.scrollTop = element.scrollHeight - element.clientHeight
    element.dispatchEvent(new globalThis.Event('scroll'))
    const targetIndex = Math.floor(expectedCount * 0.9)
    for (let frame = 0; frame < 120 && lastRenderedIndex() < targetIndex; frame += 1) {
      await new Promise(resolveFrame => requestAnimationFrame(resolveFrame))
    }
    if (lastRenderedIndex() < targetIndex) return null
    await new Promise(resolveFrame => requestAnimationFrame(resolveFrame))
    await new Promise(resolveFrame => requestAnimationFrame(resolveFrame))
    return performance.now() - startedAt
  }, entryCount)
}

const runListIteration = async ({ baseUrl, browser, scenario }) => {
  const entries = syntheticFileEntries(scenario.entryCount)
  const fixture = await openFixturePage({
    baseUrl,
    browser,
    contentByPath: {},
    entries,
  })
  try {
    await startupMarkMs(fixture.page, 'app_interactive')
    return {
      listScrollReadyMs: await measureListScroll(fixture.page, scenario.entryCount),
      perfLogs: fixture.perfLogs,
    }
  } finally {
    await fixture.context.close()
  }
}

const runNoteIteration = async ({ baseUrl, browser, scenario }) => {
  const markdown = largeMarkdown(scenario.sectionCount, scenario.title)
  const entry = syntheticEntry({
    index: scenario.entryCount + 1,
    markdown,
    title: scenario.title,
  })
  const entries = syntheticFileEntries(scenario.entryCount, entry)
  const contentByPath = {}
  Reflect.set(contentByPath, entry.path, markdown)
  const fixture = await openFixturePage({
    baseUrl,
    browser,
    contentByPath,
    entries,
  })
  try {
    const file = fixture.page.getByRole('button', { name: entry.filename, exact: true })
    await file.waitFor({ state: 'visible', timeout: 30_000 })
    const startedAt = await fixture.page.evaluate(() => performance.now())
    await file.click()

    await fixture.page.locator('.editor__blocknote-container').waitFor({ state: 'visible', timeout: 30_000 })
    await fixture.page.locator('.bn-editor').waitFor({ state: 'visible', timeout: 30_000 })
    const editorVisibleAt = await fixture.page.evaluate(() => performance.now())
    await waitForEditorSection(fixture.page, 1)
    const firstContentAt = await fixture.page.evaluate(() => performance.now())
    await waitForEditorSection(fixture.page, scenario.sectionCount)
    const fullAppliedAt = await fixture.page.evaluate(() => performance.now())

    await fixture.page.locator('.bn-editor').click({ timeout: 10_000 })
    const editFrameMs = []
    for (let sample = 0; sample < 8; sample += 1) {
      const value = await measureEditFrame(fixture.page)
      if (typeof value === 'number') editFrameMs.push(value)
      await fixture.page.waitForTimeout(80)
    }

    return {
      ...parsePerfMetrics(fixture.perfLogs),
      editFrameMs,
      editorVisibleMs: editorVisibleAt - startedAt,
      firstContentMs: firstContentAt - startedAt,
      fullAppliedMs: fullAppliedAt - startedAt,
      perfLogs: fixture.perfLogs,
    }
  } finally {
    await fixture.context.close()
  }
}

async function waitForEditorSection(page, sectionCount) {
  await page.waitForFunction((expectedSectionCount) => {
    const editor = document.querySelector('.bn-editor')
    return editor?.textContent?.includes(`Section ${expectedSectionCount}`) === true
  }, sectionCount, { timeout: 30_000 })
}

function runScenarioIteration(args) {
  if (args.scenario.kind === 'startup') return runStartupIteration(args)
  if (args.scenario.kind === 'list') return runListIteration(args)
  return runNoteIteration(args)
}

function metricSamples(runs, metricName) {
  if (metricName === 'editFrameMs') return runs.flatMap(run => run.editFrameMs)
  return runs.map(run => Reflect.get(run, metricName))
}

function summarizeScenario(scenarioName, scenario, runs) {
  const aggregates = Object.fromEntries(scenario.metricNames.map((metricName) => [
    metricName,
    aggregateSamples(metricSamples(runs, metricName)),
  ]))
  const medians = Object.fromEntries(Object.entries(aggregates).map(([name, values]) => [
    name,
    round(values.median),
  ]))
  const p90s = Object.fromEntries(Object.entries(aggregates).map(([name, values]) => [
    name,
    round(values.p90),
  ]))

  return {
    fixtureLabel: scenario.fixtureLabel,
    medians,
    p90s,
    runs: runs.map(roundRun),
    scenario: scenarioName,
  }
}

function roundRun(run) {
  return Object.fromEntries(Object.entries(run).map(([name, value]) => {
    if (Array.isArray(value) && name === 'editFrameMs') return [name, value.map(round)]
    if (typeof value === 'number') return [name, round(value)]
    return [name, value]
  }))
}

function runMetricSummary(scenario, run) {
  return scenario.metricNames
    .map((metricName) => {
      const value = metricName === 'editFrameMs'
        ? aggregateSamples(run.editFrameMs).median
        : Reflect.get(run, metricName)
      return `${metricName}=${round(value)}ms`
    })
    .join(' ')
}

const runBenchmarks = async (baseUrl) => {
  const browser = await chromium.launch({ headless: !options.headful })
  const summaries = {}
  try {
    for (const scenarioName of options.scenarioNames) {
      const scenario = Reflect.get(scenarios, scenarioName)
      process.stdout.write(`[perf] scenario=${scenarioName} fixture="${scenario.fixtureLabel}"\n`)
      const runs = []
      const samplePlan = buildSamplePlan({
        iterations: options.iterations,
        warmups: options.warmups,
      })
      for (const sample of samplePlan) {
        const run = await runScenarioIteration({ baseUrl, browser, scenario })
        const sampleLabel = `${sample.phase}=${sample.ordinal}`
        process.stdout.write(`[perf] ${scenarioName} ${sampleLabel} ${runMetricSummary(scenario, run)}\n`)
        if (sample.phase === 'measured') runs.push(run)
      }
      Reflect.set(summaries, scenarioName, summarizeScenario(scenarioName, scenario, runs))
    }
  } finally {
    await browser.close()
  }
  return summaries
}

async function writeResultFile({ failures, summaries }) {
  await mkdir('test-results', { recursive: true })
  const result = {
    failures,
    generatedAt: new Date().toISOString(),
    iterations: options.iterations,
    scenarios: summaries,
    status: failures.length === 0 ? 'passed' : 'failed',
    thresholdsPath,
    warmups: options.warmups,
  }
  await writeFile('test-results/performance-summary.json', `${JSON.stringify(result, null, 2)}\n`)
  process.stdout.write('\nWrote test-results/performance-summary.json\n')
}

const startedBaseUrl = await startDevServer()
try {
  const summaries = await runBenchmarks(startedBaseUrl)
  const thresholds = await readThresholds(thresholdsPath)
  const activeThresholds = options.update ? updateThresholds(thresholds, summaries) : thresholds

  printSummary({ metricLabels, summaries, thresholds: activeThresholds })

  if (options.update) {
    await writeThresholds(thresholdsPath, activeThresholds)
    process.stdout.write(`\nUpdated ${thresholdsPath}\n`)
  }

  const failures = thresholdFailures(activeThresholds, summaries)
  let exitCode = 0
  if (failures.length > 0) {
    printThresholdFailures({ failures, metricLabels })
    exitCode = 1
  }

  await writeResultFile({ failures, summaries })
  if (exitCode !== 0) process.exitCode = exitCode
} finally {
  stopDevServer()
}
