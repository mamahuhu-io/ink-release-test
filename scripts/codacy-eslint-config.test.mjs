import assert from 'node:assert/strict'
import test from 'node:test'
import { ESLint } from 'eslint'

const eslint = new ESLint({ overrideConfigFile: '.codacy/tools-configs/eslint.config.mjs' })

test('Codacy configuration parses valid TypeScript using repository rules', async () => {
  const [report] = await eslint.lintText(
    'interface Document { path: string }\nexport function identity(item: Document): string { return item.path }\n',
    { filePath: 'src/utils/codacy-config-probe.ts' },
  )
  assert.deepEqual(report.messages, [])
})

test('Codacy configuration retains TypeScript diagnostics', async () => {
  const [report] = await eslint.lintText(
    "const unusedRoot: string = '/docs'\nexport const root: string = '/other'\n",
    { filePath: 'src/utils/codacy-config-probe.ts' },
  )
  assert.equal(report.fatalErrorCount, 0)
  assert.ok(report.messages.some(message => message.ruleId === '@typescript-eslint/no-unused-vars'))
})

test('Codacy configuration retains JavaScript diagnostics', async () => {
  const [report] = await eslint.lintText('export const root = missingRoot\n', {
    filePath: 'scripts/codacy-config-probe.mjs',
  })
  assert.ok(report.messages.some(message => message.ruleId === 'no-undef'))
})

const securityEslint = new ESLint({ overrideConfigFile: 'eslint.codacy.config.js' })

test('ESLint 9 security configuration retains unsafe async diagnostics', async () => {
  const [report] = await securityEslint.lintText(
    'export async function task() { try { await work() } finally { cleanup() } }\n',
    { filePath: 'scripts/codacy-security-probe.mjs' },
  )
  assert.equal(report.fatalErrorCount, 0)
  assert.ok(report.messages.some(message => message.ruleId === 'security-node/detect-unhandled-async-errors'))
})

test('ESLint 9 compatibility retains XSS findings', async () => {
  const [report] = await securityEslint.lintText(
    'location.href = untrusted\n',
    { filePath: 'scripts/codacy-security-probe.mjs' },
  )
  assert.equal(report.fatalErrorCount, 0)
  assert.ok(report.messages.some(message => message.ruleId === 'xss/no-location-href-assign'))
})
