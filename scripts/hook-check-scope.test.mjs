import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { classifyChanges, parseChangedPaths } from './hook-check-scope.mjs'

const metadata = { app: false, rust: false, site: false }
const full = { app: true, rust: true, site: false }

test('review reports and static QA screenshots do not require application retesting', () => {
  assert.deepEqual(classifyChanges([
    'internal/audits/final-report.sarif', 'internal/audits/baseline-evidence.json',
    'internal/qa/current run/manifest.json', 'internal/qa/current run/native.png',
    'internal/development/closeout.md',
  ]), metadata)
})

test('scripts, executable configuration and unrecognized review files fail closed', () => {
  for (const path of [
    'internal/audits/recheck.mjs', 'internal/qa/package.json', 'internal/audits/scan-config.json',
    'internal/qa/screenshot.svg', 'internal/qa/evidence.zip', 'internal/audits/arbitrary.source',
    '.husky/pre-push', '.husky/README.md', '.circleci/config.yml', 'scripts/codacy-gate.mjs',
  ]) assert.deepEqual(classifyChanges([path]), full, path)
})

test('mixed changes retain the checks required by executable inputs', () => {
  assert.deepEqual(classifyChanges(['internal/qa/native.png', 'src/App.tsx']), { ...metadata, app: true })
  assert.deepEqual(classifyChanges(['internal/audits/evidence.json', 'src-tauri/src/lib.rs']), full)
  assert.deepEqual(classifyChanges(['site/index.md', 'src/App.tsx']), { ...metadata, app: true, site: true })
  assert.deepEqual(classifyChanges(['tests/fixtures/document-folder/alpha.md']), { ...metadata, app: true })
})

test('documentation builds and missing push bases keep their own scope', () => {
  assert.deepEqual(classifyChanges(['site/index.md']), { ...metadata, site: true })
  assert.deepEqual(classifyChanges(['docs/ARCHITECTURE.md']), metadata)
  assert.deepEqual(classifyChanges([], true), { ...full, site: true })
  assert.deepEqual(classifyChanges([]), metadata)
})

test('NUL-delimited paths preserve spaces and reject malformed input', () => {
  assert.deepEqual(parseChangedPaths('internal/qa/current run/native.png\0src/App.tsx\0'), [
    'internal/qa/current run/native.png', 'src/App.tsx',
  ])
  assert.deepEqual(parseChangedPaths(''), [])
  assert.throws(() => parseChangedPaths('internal/audits/evidence.json'), /NUL/)
})

test('abnormal path spellings cannot turn executable inputs into reports', () => {
  for (const path of ['', '../internal/audits/report.json', 'internal/audits/../code.js',
    '/internal/audits/report.json', 'internal/qa/manifest.json\nother.md', 'internal\\qa\\manifest.json']) {
    assert.deepEqual(classifyChanges([path]), full, JSON.stringify(path))
  }
})

test('the shared pre-push and CI smoke list protects the untitled document lifecycle', () => {
  const manifest = JSON.parse(readFileSync('package.json', 'utf8'))
  const selected = new Set(manifest.scripts['playwright:smoke'].split(/\s+/u))
  for (const file of [
    'tests/smoke/untitled-drafts.spec.ts',
    'tests/smoke/draft-undo-isolation.spec.ts',
    'tests/smoke/draft-wikilink-target.spec.ts',
    'tests/smoke/draft-first-save.spec.ts',
    'tests/smoke/draft-close.spec.ts',
    'tests/smoke/draft-file-capabilities.spec.ts',
  ]) assert.ok(selected.has(file), `Core document lifecycle missing from smoke lane: ${file}`)
})
