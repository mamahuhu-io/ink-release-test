import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import * as scopes from './tool-scope.js'

test('tool scope has no implicit grant from context or application history', () => {
  const scope = scopes.toolScopeFromEnvironment({ INK_DOCUMENT_ROOT_PATH: '/context' })
  assert.deepEqual(scope, { documentRootPath: '/context', allowedRoots: [], writableRoots: [] })
  assert.throws(() => scopes.toolScopeFromEnvironment({ INK_ALLOWED_ROOTS: 'not-json' }))
})

test('read-only grants reject writes and sibling files of an exact-file grant', async context => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'ink-mcp-scope-'))
  context.after(() => fs.rm(directory, { recursive: true, force: true }))
    const document = path.join(directory, 'document.md')
    await fs.writeFile(document, 'original')
    await fs.writeFile(path.join(directory, 'sibling.md'), 'private')
    const scope = scopes.createDocumentToolScope({ allowedRoots: [document], writableRoots: [] })
    assert.equal((await scope.read({ path: document })).absolutePath, await fs.realpath(document))
    await assert.rejects(() => scope.write({ path: document }))
    await assert.rejects(() => scope.read({ path: path.join(directory, 'sibling.md') }))
})

test('tool scope remains fixed when the supplied grant list changes', async context => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'ink-mcp-snapshot-'))
  context.after(() => fs.rm(directory, { recursive: true, force: true }))
    const first = path.join(directory, 'first')
    const second = path.join(directory, 'second')
    await fs.mkdir(first)
    await fs.mkdir(second)
    await fs.writeFile(path.join(second, 'private.md'), 'private')
    const allowedRoots = [first]
    const scope = scopes.createDocumentToolScope({ allowedRoots, writableRoots: [first] })
    allowedRoots.push(second)
    await assert.rejects(() => scope.read({ path: path.join(second, 'private.md') }))
    assert.equal((await scope.write({ path: 'new.md' })).absolutePath, path.join(await fs.realpath(first), 'new.md'))
})

test('a readable parent selector honors a narrower writable child grant', async context => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'ink-mcp-child-'))
  context.after(() => fs.rm(directory, { recursive: true, force: true }))
    const child = path.join(directory, 'editable')
    await fs.mkdir(child)
    const scope = scopes.createDocumentToolScope({ allowedRoots: [directory], writableRoots: [child] })
    const result = await scope.write({ documentRootPath: directory, path: 'editable/new.md' })
    assert.equal(result.absolutePath, path.join(await fs.realpath(child), 'new.md'))
    await assert.rejects(() => scope.write({ documentRootPath: directory, path: 'private.md' }))
})

test('directory grants reject symlink escapes for reads and prospective writes', async context => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'ink-mcp-links-'))
  context.after(() => fs.rm(directory, { recursive: true, force: true }))
    const root = path.join(directory, 'selected')
    const outside = path.join(directory, 'outside')
    await fs.mkdir(root)
    await fs.mkdir(outside)
    await fs.writeFile(path.join(outside, 'private.md'), 'private')
    await fs.symlink(outside, path.join(root, 'link'))
    const scope = scopes.createDocumentToolScope({ allowedRoots: [root], writableRoots: [root] })
    await assert.rejects(() => scope.read({ path: 'link/private.md' }))
    await assert.rejects(() => scope.write({ path: 'link/new.md' }))
    assert.throws(() => scopes.createDocumentToolScope({ allowedRoots: [root], writableRoots: [outside] }))
})
