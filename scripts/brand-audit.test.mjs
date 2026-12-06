import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { activeBrandFiles, auditBrandFiles, brandViolations } from './brand-audit.mjs'

test('rejects upstream product identities in active configuration', () => {
  assert.equal(brandViolations('config.json', '{"identifier":"club.refactoring.tolaria"}').length, 1)
  assert.equal(brandViolations('config.json', '{"identifier":"io.mamahuhu.ink"}').length, 0)
})

test('rejects upstream domains and workspace assumptions', () => {
  assert.equal(brandViolations('hook.ts', "const url = 'https://tolaria.md/releases/'").length, 1)
  assert.equal(brandViolations('runtime.rs', 'home.join("Laputa")').length, 1)
})

test('excludes Rust test fixtures without excluding production code', () => {
  assert.equal(brandViolations('runtime.rs', '#[cfg(test)]\nmod tests { let legacy = "Laputa"; }').length, 0)
  assert.equal(brandViolations('runtime.rs', 'let old = "Laputa";\n#[cfg(test)]\nmod tests {}').length, 1)
})

function fixture(t, files) {
  const root = mkdtempSync(path.join(tmpdir(), 'ink-brand-audit-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  for (const [file, content] of Object.entries(files)) {
    const target = path.join(root, file)
    mkdirSync(path.dirname(target), { recursive: true })
    writeFileSync(target, content)
  }
  return root
}

test('public exports omit private sidecars while retaining required configuration checks', t => {
  const root = fixture(t, {})
  const files = activeBrandFiles(root)
  assert.equal(files.some(file => file.startsWith('.chunk/')), false)
  assert.equal(files.includes('package.json'), true)
  assert.equal(files.includes('src-tauri/tauri.conf.json'), true)
})

test('private checkouts still require their entire sidecar configuration', t => {
  const root = fixture(t, { '.chunk/config.json': '{}' })
  const files = activeBrandFiles(root)
  assert.equal(files.includes('.chunk/config.json'), true)
  assert.equal(files.includes('.chunk/run-sidecar-gates-local.sh'), true)
})

test('finds legacy names in newly added source, locale and site files', t => {
  const root = fixture(t, {
    'src/new.ts': 'export const title = "Tolaria"',
    'src/lib/locales/en.json': '{"title":"Tolaria"}',
    'site/start/new.md': 'Download Tolaria',
  })
  assert.deepEqual(auditBrandFiles(root, ['src', 'site']).sort(), [
    'site/start/new.md:1', 'src/lib/locales/en.json:1', 'src/new.ts:1',
  ])
})

test('finds obsolete asset filenames even when the image content is new', t => {
  const root = fixture(t, { 'site/public/tolaria-icon.png': 'image bytes' })
  assert.deepEqual(auditBrandFiles(root, ['site']), ['site/public/tolaria-icon.png'])
})

test('allows exact provenance statements but rejects added legacy branding', t => {
  const root = fixture(t, {
    'site/.vitepress/config.ts': '        "Ink derives from Tolaria. Source code: AGPL-3.0-or-later.",\nconst title = "Tolaria"',
  })
  assert.deepEqual(auditBrandFiles(root, ['site']), ['site/.vitepress/config.ts:2'])
})

test('ignores generated website output and intentional test fixtures', t => {
  const root = fixture(t, {
    'site/.vitepress/dist/tolaria.html': 'Tolaria',
    'src/identity.test.ts': 'const rejectedUrl = "tolaria://old"',
    'src/current.ts': 'export const title = "Ink"',
  })
  assert.deepEqual(auditBrandFiles(root, ['src', 'site']), [])
})

test('preserves Rust fixture classification after the document module move', t => {
  const root = fixture(t, {
    'src-tauri/src/file_index/document_files/mod_tests/existing_document_consistency.rs': 'let root = "Laputa";',
    'src-tauri/src/file_index/document_files.rs': 'let root = "Laputa";',
  })
  assert.deepEqual(auditBrandFiles(root, ['src-tauri/src']), [
    'src-tauri/src/file_index/document_files.rs:1',
  ])
})
