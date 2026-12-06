import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'

const require = createRequire(import.meta.url)
const { Linter } = require('eslint')
const rule = require('eslint-plugin-security-node/lib/rules/detect-unhandled-async-errors.js')

const cases = [
  ['try/finally reports missing error handling without crashing',
    'async function task() { try { await work() } finally { cleanup() } }', 1],
  ['try/catch/finally retains valid error handling',
    'async function task() { try { await work() } catch (err) { report(err) } finally { cleanup() } }', 0],
  ['unhandled asynchronous assignment remains reported',
    'async function task() { const value = await work() }', 1],
  ['promise catch remains accepted',
    'async function task() { await work().catch(report) }', 0],
]

for (const [name, code, expectedCount] of cases) {
  test(name, () => {
    const linter = new Linter()
    const diagnostics = linter.verify(code, {
      languageOptions: { ecmaVersion: 2022, sourceType: 'module' },
      plugins: { regression: { rules: { 'unhandled-async': rule } } },
      rules: { 'regression/unhandled-async': 'error' },
    })
    assert.equal(diagnostics.length, expectedCount)
    for (const diagnostic of diagnostics) {
      assert.equal(diagnostic.messageId, 'msg')
      assert.equal(diagnostic.severity, 2)
    }
  })
}
