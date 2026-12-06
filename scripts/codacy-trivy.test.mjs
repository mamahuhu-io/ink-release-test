import assert from 'node:assert/strict'
import test from 'node:test'
import { hasIncompleteTrivyScan } from './codacy-trivy.mjs'

test('Trivy logs cannot hide errors, partial results or skipped scanning', () => {
  for (const log of ['FATAL database unavailable', 'ERROR unable to scan', 'failed to scan',
    'partial analysis', 'skipping vulnerability scanning', 'skipped target']) {
    assert.equal(hasIncompleteTrivyScan(log), true, log)
  }
})

test('ordinary progress output does not reject complete Trivy scans', () => {
  assert.equal(hasIncompleteTrivyScan('INFO Vulnerability scanning is enabled\nINFO Number of language-specific files num=1'), false)
})
