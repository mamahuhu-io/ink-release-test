import assert from 'node:assert/strict'
import test from 'node:test'
import { sarifGateFailures } from './codacy-sarif.mjs'

function reportWithNotification(notification, channel = 'toolExecutionNotifications') {
  const invocation = { executionSuccessful: true, [channel]: [notification] }
  return { runs: [{ tool: { driver: { name: 'Opengrep OSS' } }, invocations: [invocation], results: [] }] }
}

test('rejects a partially parsed report even when the scanner reports successful execution', () => {
  const report = reportWithNotification({
    descriptor: { id: 'Syntax error' }, level: 'warning',
    message: { text: 'Import attributes were unexpected; file only partially analyzed' },
  })
  const failures = sarifGateFailures(report, new Map(), '/repo')
  assert.equal(failures.length, 1)
  assert.match(failures[0].message, /partially analyzed/)
  assert.equal(failures[0].tool, 'Opengrep OSS')
})

test('blocks execution and configuration warning/error notifications independently of changed lines', () => {
  for (const channel of ['toolExecutionNotifications', 'toolConfigurationNotifications']) {
    for (const level of ['warning', 'error', undefined, 'unknown']) {
      const report = reportWithNotification({ level, message: { text: 'Analysis incomplete' } }, channel)
      assert.equal(sarifGateFailures(report, new Map()).length, 1)
    }
  }
})

test('missing analyzer runs are not a clean report', () => {
  for (const report of [{}, { runs: [] }]) {
    assert.equal(sarifGateFailures(report, new Map()).length, 1)
  }
})

test('a report without an analyzer identity is not a clean report', () => {
  assert.equal(sarifGateFailures({ runs: [{ results: [] }] }, new Map()).length, 1)
})

test('informational notifications do not manufacture findings on a completed scan', () => {
  const report = reportWithNotification({ level: 'note', message: { text: 'Analysis finished' } })
  assert.deepEqual(sarifGateFailures(report, new Map()), [])
})

function fileFinding(path, line, ruleId = 'dependency-issue') {
  return { ruleId, level: 'warning', message: { text: ruleId }, locations: [{ physicalLocation: {
    artifactLocation: { uri: path }, ...(line ? { region: { startLine: line } } : {}),
  } }] }
}

function completeReport(results) {
  return { runs: [{ tool: { driver: { name: 'Trivy', version: '0.72.0' } }, results }] }
}

test('compares lockfile and no-line findings even when they miss the added line', () => {
  const additions = new Map([['/repo/pnpm-lock.yaml', new Set([42])]])
  for (const line of [1, undefined]) {
    const report = completeReport([fileFinding('pnpm-lock.yaml', line)])
    assert.equal(sarifGateFailures(report, additions, '/repo', { emptyBefore: true }).length, 1)
  }
})

test('unchanged baseline findings pass but a new duplicate cannot reuse one baseline occurrence', () => {
  const finding = fileFinding('pnpm-lock.yaml', 1)
  const options = { report: completeReport([finding]), root: '/before' }
  const additions = new Map([['/repo/pnpm-lock.yaml', new Set([42])]])
  assert.deepEqual(sarifGateFailures(completeReport([finding]), additions, '/repo', options), [])
  assert.equal(sarifGateFailures(completeReport([finding, finding]), additions, '/repo', options).length, 1)
})

test('new files and newly appearing file-level findings on existing files block', () => {
  const additions = new Map([['/repo/scripts/new.mjs', new Set([1])]])
  const finding = fileFinding('scripts/new.mjs', 10, 'new-file-issue')
  assert.equal(sarifGateFailures(completeReport([finding]), additions, '/repo', { emptyBefore: true }).length, 1)
})

test('incomplete or absent baseline results are never a clean comparison', () => {
  const report = completeReport([])
  assert.equal(sarifGateFailures(report, new Map(), '/repo', { report: {}, root: '/before' }).length, 1)
  const baseline = { runs: [{ tool: { driver: { name: 'Trivy' } } }] }
  assert.equal(sarifGateFailures(report, new Map(), '/repo', { report: baseline, root: '/before' }).length, 1)
})

test('findings without a file location fail closed', () => {
  const report = completeReport([{ ruleId: 'unlocated', message: { text: 'Cannot resolve target' } }])
  assert.equal(sarifGateFailures(report, new Map(), '/repo', { emptyBefore: true }).length, 1)
})

test('added-line findings still fail even if an identical baseline finding exists elsewhere', () => {
  const finding = fileFinding('src/document.ts', 12)
  const options = { report: completeReport([fileFinding('src/document.ts', 1)]), root: '/before' }
  const additions = new Map([['/repo/src/document.ts', new Set([12])]])
  assert.equal(sarifGateFailures(completeReport([finding]), additions, '/repo', options).length, 1)
})

test('different baseline and current analyzer versions fail instead of producing a false comparison', () => {
  const baseline = completeReport([])
  baseline.runs[0].tool.driver.version = 'old-version'
  assert.equal(sarifGateFailures(completeReport([]), new Map(), '/repo', { report: baseline, root: '/before' }).length, 1)
})
