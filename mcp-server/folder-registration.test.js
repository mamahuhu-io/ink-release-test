import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs, { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import * as lifecycle from './folder-registration.js'

async function locationFixture(context) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ink-document-locations-'))
  context.after(() => rm(root, { recursive: true, force: true }))
  const folder = path.join(root, 'Documents')
  await mkdir(folder)
  return { root, folder, configPath: path.join(root, 'document-locations.json') }
}

const invalidLocations = [
  ['null registry', null],
  ['array registry', []],
  ['missing recent folders', {}],
  ['non-array recent folders', { recent_folders: {} }],
  ['unknown registry property', { recent_folders: [], active_vault: '/old' }],
  ['non-string selection', { recent_folders: [], selected_root: 12 }],
  ['null folder', { recent_folders: [null] }],
  ['array folder', { recent_folders: [[]] }],
  ['missing label', { recent_folders: [{ path: '/docs' }] }],
  ['non-string label', { recent_folders: [{ label: false, path: '/docs' }] }],
  ['missing path', { recent_folders: [{ label: 'Docs' }] }],
  ['non-string path', { recent_folders: [{ label: 'Docs', path: 42 }] }],
  ['unknown folder property', { recent_folders: [{ label: 'Docs', path: '/docs', mounted: true }] }],
  ['runtime availability', { recent_folders: [{ label: 'Docs', path: '/docs', available: true }] }],
  ['invalid short label', { recent_folders: [{ label: 'Docs', path: '/docs', shortLabel: [] }] }],
  ['invalid color', { recent_folders: [{ label: 'Docs', path: '/docs', color: {} }] }],
  ['invalid icon', { recent_folders: [{ label: 'Docs', path: '/docs', icon: false }] }],
]

describe('document location schema', () => {
  for (const [name, value] of invalidLocations) {
    it(`rejects ${name} without replacing persisted bytes`, async context => {
      const { folder, configPath } = await locationFixture(context)
      const original = JSON.stringify(value)
      await writeFile(configPath, original)
      await assert.rejects(lifecycle.registerFolder({ path: folder }, { configPath }), /document locations/i)
      assert.equal(await readFile(configPath, 'utf-8'), original)
    })
  }

  it('preserves valid optional metadata and a null selection when adding a folder', async context => {
    const { root, folder, configPath } = await locationFixture(context)
    const existing = { label: 'Missing', path: path.join(root, 'missing'), shortLabel: null, color: 'blue', icon: '📄' }
    await writeFile(configPath, JSON.stringify({ recent_folders: [existing], selected_root: null }))
    const attached = await lifecycle.registerFolder({ path: folder }, { configPath })
    assert.deepEqual(JSON.parse(await readFile(configPath, 'utf-8')), {
      recent_folders: [existing, attached], selected_root: null,
    })
  })

  it('registers a clone using its canonical path through a parent symlink', async context => {
    const { root, folder, configPath } = await locationFixture(context)
    const linkedParent = path.join(root, 'linked')
    await fs.symlink(path.normalize(folder), path.normalize(linkedParent), 'junction')
    const destinationPath = path.join(linkedParent, 'Cloned')
    const entry = await lifecycle.cloneRepository({ remoteUrl: 'https://example.com/project.git', destinationPath }, {
      configPath, cloneRepository: async (_remote, target) => writeFile(path.join(target, 'README.md'), '# Original\n'),
    })
    assert.equal(entry.path, await realpath(destinationPath))
    assert.equal(await readFile(path.join(destinationPath, 'README.md'), 'utf-8'), '# Original\n')
  })
})

describe('folder registration', () => {
  it('attaches an existing folder without changing the active document root', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'ink-folder-attach-'))
    const configPath = path.join(root, 'config', 'document-locations.json')
    const activePath = path.join(root, 'Active')
    const attachedPath = path.join(root, 'Attached')
    await mkdir(activePath)
    await mkdir(attachedPath)
    await mkdir(path.dirname(configPath), { recursive: true })
    await writeFile(configPath, JSON.stringify({
      recent_folders: [{ label: 'Active', path: activePath }],
      selected_root: activePath,
    }))

    try {
      const entry = await lifecycle.registerFolder({ path: attachedPath, label: 'Attached' }, { configPath })
      const registry = JSON.parse(await readFile(configPath, 'utf-8'))
      const canonicalAttachedPath = await realpath(attachedPath)
      assert.deepEqual(entry, { label: 'Attached', path: canonicalAttachedPath })
      assert.equal(registry.selected_root, activePath)
      assert.deepEqual(registry.recent_folders, [
        { label: 'Active', path: activePath },
        entry,
      ])
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('registers parent and child folders as distinct recent locations', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'ink-folder-nested-'))
    const configPath = path.join(root, 'document-locations.json')
    const activePath = path.join(root, 'Active')
    const nestedPath = path.join(activePath, 'nested')
    await mkdir(nestedPath, { recursive: true })
    await writeFile(configPath, JSON.stringify({ recent_folders: [{ label: 'Active', path: activePath }] }))

    try {
      const entry = await lifecycle.registerFolder({ path: nestedPath }, { configPath })
      assert.equal(entry.path, await realpath(nestedPath))
      const registry = JSON.parse(await readFile(configPath, 'utf-8'))
      assert.equal(registry.recent_folders.length, 2)
      assert.equal(registry.selected_root, null)
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('registers a cloned repository only after clone succeeds', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'ink-folder-clone-'))
    const configPath = path.join(root, 'config', 'document-locations.json')
    const destinationPath = path.join(root, 'Cloned')
    const cloneRepository = async (_remoteUrl, targetPath) => {
      await mkdir(path.join(targetPath, '.git'))
    }

    try {
      const entry = await lifecycle.cloneRepository({
        remoteUrl: 'https://example.com/team/vault.git',
        destinationPath,
      }, { configPath, cloneRepository })
      const registry = JSON.parse(await readFile(configPath, 'utf-8'))
      assert.equal(entry.label, 'Cloned')
      assert.equal(entry.path, await realpath(destinationPath))
      assert.deepEqual(registry.recent_folders, [entry])
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })
})

it('rejects a dangling symlink destination without replacing it', async context => {
  const { root, configPath } = await locationFixture(context)
  const destinationPath = path.join(root, 'destination')
  await fs.symlink('missing-target', destinationPath)
  let cloneCalls = 0
  await assert.rejects(() => lifecycle.cloneRepository({
    remoteUrl: 'https://example.com/project.git', destinationPath,
  }, {
    configPath,
    cloneRepository: async () => { cloneCalls += 1 },
  }), /already exists/)
  assert.equal(cloneCalls, 0)
  assert.equal(await fs.readlink(destinationPath), 'missing-target')
})
