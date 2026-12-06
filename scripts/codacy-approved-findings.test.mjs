import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { applyApprovedFindings } from './codacy-approved-findings.mjs'
import * as approvalFilters from './codacy-approved-findings.mjs'

const source = 'const preview = true\n'
const message = { line: 1, ruleId: 'xss/no-mixed-html', message: 'fixed reviewed diagnostic' }
const approval = {
  path: 'src/fixture.ts', line: 1, rule: message.ruleId, message: message.message,
  sha256: createHash('sha256').update(source).digest('hex'),
  expires: '2026-10-02T09:30:00Z',
}
const report = [{ filePath: '/repo/src/fixture.ts', source, messages: [message] }]
const now = Date.parse('2026-09-29T09:30:00Z')

test('removes only the exact approved finding and retains the input report', () => {
  const result = applyApprovedFindings(report, '/repo', [approval], now)
  assert.equal(result.approved, 1)
  assert.deepEqual(result.report[0].messages, [])
  assert.deepEqual(report[0].messages, [message])
})

test('fails closed for expired approvals or any changed finding identity', () => {
  for (const update of [
    { expires: '2026-09-29T09:30:00Z' }, { expires: 'invalid' },
    { path: 'other.ts' }, { line: 2 }, { rule: 'other' },
    { message: 'other' }, { sha256: 'other' },
  ]) {
    const result = applyApprovedFindings(report, '/repo', [{ ...approval, ...update }], now)
    assert.equal(result.approved, 0)
    assert.deepEqual(result.report[0].messages, [message])
  }
})

test('missing source, changed source and scanner errors are never approved', () => {
  for (const changed of [undefined, `${source}// changed`, '']) {
    const result = applyApprovedFindings([{ ...report[0], source: changed }], '/repo', [approval], now)
    assert.equal(result.approved, 0)
  }
  const failure = { fatal: true, message: 'scanner failed' }
  const result = applyApprovedFindings([{ ...report[0], messages: [message, failure] }], '/repo', [approval], now)
  assert.deepEqual(result.report[0].messages, [failure])
})

const sarifApproval = { ...approval, tool: 'Opengrep OSS' }
const sarifFinding = { path: '/repo/src/fixture.ts', line: 1, rule: message.ruleId, message: message.message, tool: 'Opengrep OSS' }
const sources = new Map([['/repo/src/fixture.ts', source]])

test('SARIF exact approvals preserve unrelated findings and input data', () => {
  const unrelated = { ...sarifFinding, line: 2 }
  const failures = [sarifFinding, unrelated]
  const reviewed = approvalFilters.applyApprovedSarifFailures(failures, '/repo', [sarifApproval], sources, now)
  assert.equal(reviewed.approved, 1)
  assert.deepEqual(reviewed.failures, [unrelated])
  assert.deepEqual(failures, [sarifFinding, unrelated])
})

test('SARIF approval requires exact analyzer, diagnostic, source revision and unexpired time', () => {
  for (const change of [
    { tool: undefined }, { tool: 'Trivy' }, { path: 'other.ts' }, { line: 2 },
    { rule: 'other' }, { message: 'other' }, { sha256: 'other' },
    { expires: 'invalid' }, { expires: '2026-09-29T09:30:00Z' },
  ]) {
    const reviewed = approvalFilters.applyApprovedSarifFailures([sarifFinding], '/repo', [{ ...sarifApproval, ...change }], sources, now)
    assert.equal(reviewed.approved, 0)
    assert.deepEqual(reviewed.failures, [sarifFinding])
  }
})

test('SARIF missing sources and scanner failures remain blocking', () => {
  const failedScan = { tool: 'Opengrep OSS', message: 'Opengrep OSS did not complete successfully' }
  for (const changedSources of [new Map(), new Map([['/repo/src/fixture.ts', `${source}// changed`]])]) {
    const failures = [sarifFinding, failedScan]
    const reviewed = approvalFilters.applyApprovedSarifFailures(failures, '/repo', [sarifApproval], changedSources, now)
    assert.equal(reviewed.approved, 0)
    assert.deepEqual(reviewed.failures, failures)
  }
})

test('SARIF approvals cannot authorize an ESLint finding with the same message', () => {
  const reviewed = applyApprovedFindings(report, '/repo', [sarifApproval], now)
  assert.equal(reviewed.approved, 0)
  assert.deepEqual(reviewed.report[0].messages, [message])
})
