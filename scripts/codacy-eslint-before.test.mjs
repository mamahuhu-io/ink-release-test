import assert from 'node:assert/strict'
import test from 'node:test'
import { eslintFileRegressions } from './codacy-eslint-before.mjs'

function report(line, source, ruleId = 'existing-rule') {
  return [{ filePath: '/repo/script.mjs', source, messages: [{ line, ruleId, severity: 1, message: ruleId }] }]
}

test('identical source statements moved by refactoring are not newly introduced diagnostics', () => {
  assert.deepEqual(eslintFileRegressions(report(2, '\nread(target)'), report(1, 'read(target)')), [])
})

test('new or changed source findings cannot consume an unrelated baseline statement', () => {
  assert.equal(eslintFileRegressions(report(2, '\nread(newTarget)'), report(1, 'read(target)')).length, 1)
  assert.equal(eslintFileRegressions(report(1, 'read(target)'), []).length, 1)
})

test('incomplete baseline reports fail and one baseline occurrence cannot hide a duplicate', () => {
  assert.equal(eslintFileRegressions([], [{ filePath: '/repo/script.mjs' }]).length, 1)
  const after = report(1, 'read(target)')
  after[0].messages.push({ ...after[0].messages[0] })
  assert.equal(eslintFileRegressions(after, report(1, 'read(target)')).length, 1)
})
