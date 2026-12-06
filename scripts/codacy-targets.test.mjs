import assert from 'node:assert/strict'
import test from 'node:test'
import { hasIncompleteOpengrepTargets, hasOpengrepTargets } from './codacy-targets.mjs'

test('documentation and JSON evidence alone have no supported Opengrep target', () => {
  assert.equal(hasOpengrepTargets(['docs/progress.md', 'docs/evidence.json']), false)
  assert.equal(hasOpengrepTargets([]), false)
})

test('known static review artifacts do not manufacture unsupported Opengrep scans', () => {
  for (const root of ['internal/audits/', 'internal/qa/']) {
    for (const extension of ['sarif', 'log', 'txt', 'csv', 'png', 'jpg', 'jpeg', 'webp']) {
      assert.equal(hasOpengrepTargets([`${root}current/report.${extension}`]), false)
    }
  }
})

test('review metadata never hides code, unknown targets or malformed paths', () => {
  for (const path of ['src/document.ts', 'internal/audits/check.mjs', 'internal/qa/run.log.sh',
    'internal/qa/report.svg', 'internal/qa/report.zip', 'notes/run.log',
    'internal/qa/../run.log', 'internal/qa//report.log']) {
    assert.equal(hasOpengrepTargets(['internal/audits/report.log', path]), true, path)
  }
})

test('mixed changes still require complete code scans', () => {
  for (const path of ['src/document.ts', 'scripts/check.mjs', 'src-tauri/main.rs', '.circleci/config.yml']) {
    assert.equal(hasOpengrepTargets(['docs/progress.md', 'docs/evidence.json', path]), true)
  }
})

test('only the repository-root Lara metadata is excluded from Opengrep targets', () => {
  assert.equal(hasOpengrepTargets(['lara.lock']), false)
  assert.equal(hasOpengrepTargets(['docs/audit.md', 'docs/audit.json', 'lara.lock']), false)
  for (const path of ['src/document.ts', 'scripts/check.mjs', 'src-tauri/main.rs', '.circleci/config.yml']) {
    assert.equal(hasOpengrepTargets(['docs/audit.md', 'lara.lock', path]), true)
  }
  for (const path of ['scripts/lara.lock', 'custom.lock', 'Cargo.lock']) {
    assert.equal(hasOpengrepTargets([path]), true)
  }
})

test('unknown and extensionless targets fail closed instead of being silently excluded', () => {
  for (const path of ['.husky/pre-push', 'Dockerfile', 'custom.unknown', 'docs.md/script.sh']) {
    assert.equal(hasOpengrepTargets([path]), true)
  }
})

test('skipped and partial targets fail even when the summary reports zero findings', () => {
  for (const reason of [
    'Some files were skipped or only partially analyzed.',
    'Scan skipped: 1 files matching .semgrepignore patterns',
    'Partially scanned: 1 files only partially analyzed due to parsing or internal Opengrep errors',
  ]) {
    assert.equal(hasIncompleteOpengrepTargets(`${reason}\nRan 399 rules on 1 file: 0 findings.`), true)
  }
})

test('a completed target summary does not manufacture a scanner failure', () => {
  assert.equal(hasIncompleteOpengrepTargets('Ran 399 rules on 1 file: 0 findings.'), false)
})
