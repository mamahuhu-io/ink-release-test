import { describe, it, beforeEach, afterEach } from 'node:test'
import * as configPaths from './config-paths.js'
import { evaluateBridgeRequest } from './ws-bridge.js'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import * as filesystem from 'node:fs/promises'
import path from 'node:path'
import * as serviceApi from './tool-service.js'

let tmpDir
let firstDocumentRoot
let secondDocumentRoot

beforeEach(async () => {
  tmpDir = await filesystem.realpath(await mkdtemp(path.join(os.tmpdir(), 'ink-mcp-service-')))
  firstDocumentRoot = path.join(tmpDir, 'First Vault')
  secondDocumentRoot = path.join(tmpDir, 'Second Vault')

  await seedDocumentRoot(firstDocumentRoot, {
    'note/shared.md': noteFixture('Shared Note', 'Shared content from the first vault.'),
    'note/alpha.md': noteFixture('Alpha Project', 'Project planning in the first vault.'),
  })
  await seedDocumentRoot(secondDocumentRoot, {
    'AGENTS.md': '# Second Vault Rules\n',
    'note/shared.md': noteFixture('Shared Note', 'Shared content from the second vault.'),
    'note/beta.md': noteFixture('Beta Project', 'Project planning in the second vault.'),
  })
})

afterEach(async () => {
  await rm(tmpDir, { recursive: true, force: true })
})

describe('createMcpToolService', () => {
  it('registers a folder without expanding MCP authorization', async () => {
    const emittedActions = []
    const attachedFolder = path.join(firstDocumentRoot, 'Attached Folder')
    await mkdir(attachedFolder, { recursive: true })
    const service = makeService({
      emittedActions,
      registerFolder: async () => ({ label: 'Attached', path: attachedFolder, mounted: true }),
    })

    const entry = await service.registerFolder({ path: attachedFolder, label: 'Attached' })

    assert.deepEqual(entry, { label: 'Attached', path: attachedFolder, mounted: true })
    assert.deepEqual(service.activeDocumentRoots(), [firstDocumentRoot, secondDocumentRoot])
    assert.deepEqual(emittedActions, [
      { action: 'recent_folders_changed', payload: { path: attachedFolder, registrationType: 'attach' } },
    ])
  })

  it('clones and registers a repository folder without reconnecting the MCP service', async () => {
    const emittedActions = []
    const clonedRepositoryRoot = path.join(firstDocumentRoot, 'Cloned Folder')
    const service = makeService({
      emittedActions,
      cloneRepository: async () => ({ label: 'Cloned', path: clonedRepositoryRoot, mounted: true }),
    })

    const entry = await service.cloneRepository({
      remoteUrl: 'https://example.com/team/vault.git',
      destinationPath: clonedRepositoryRoot,
      label: 'Cloned',
    })

    assert.equal(entry.path, clonedRepositoryRoot)
    assert.deepEqual(service.activeDocumentRoots(), [firstDocumentRoot, secondDocumentRoot])
    assert.deepEqual(emittedActions, [
      { action: 'recent_folders_changed', payload: { path: clonedRepositoryRoot, registrationType: 'clone' } },
    ])
  })

  it('requires documentRootPath when reading an ambiguous note path', async () => {
    const service = makeService()

    await assert.rejects(
      () => service.readDocument({ path: 'note/shared.md' }),
      /missing or ambiguous/,
    )

    const note = await service.readDocument({
      path: 'note/shared.md',
      documentRootPath: secondDocumentRoot,
    })

    assert.equal(note.documentRootPath, secondDocumentRoot)
    assert.equal(note.documentRootLabel, 'Second Vault')
    assert.match(note.content, /second vault/)
  })

  it('creates notes with fallback markdown and emits refresh and tab actions', async () => {
    const emittedActions = []
    const service = makeService({ emittedActions })
    const absolutePath = path.join(secondDocumentRoot, 'note/created.md')

    const note = await service.createDocument({
      path: absolutePath,
      title: 'Created From MCP',
    })

    assert.equal(note.path, 'note/created.md')
    assert.equal(note.documentRootPath, secondDocumentRoot)
    assert.equal(path.basename(note.absolutePath), 'created.md')
    assert.equal(
      await readFile(note.absolutePath, 'utf-8'),
      '# Created From MCP\n',
    )
    assert.deepEqual(emittedActions, [
      { action: 'document_files_changed', payload: { path: absolutePath } },
      { action: 'open_document_tab', payload: { path: absolutePath } },
    ])
  })

  it('updates an existing note and emits a document_files_changed action', async () => {
    const emittedActions = []
    const service = makeService({ emittedActions })
    const absolutePath = path.join(firstDocumentRoot, 'note/alpha.md')
    const newContent = '---\ntitle: "Alpha"\ntype: Note\n---\n\n# Alpha\n\nRewritten.\n'

    const note = await service.updateDocument({
      path: 'note/alpha.md',
      content: newContent,
      documentRootPath: firstDocumentRoot,
    })

    assert.equal(note.path, 'note/alpha.md')
    assert.equal(note.documentRootPath, firstDocumentRoot)
    assert.ok(note.mtimeMs > 0)
    assert.equal(await readFile(absolutePath, 'utf-8'), newContent)
    assert.deepEqual(emittedActions, [
      { action: 'document_files_changed', payload: { path: absolutePath } },
    ])
  })

  it('fails updateDocument with ENOENT-style error for missing notes', async () => {
    const service = makeService()

    await assert.rejects(
      () => service.updateDocument({ path: 'note/ghost.md', content: '# Ghost\n', documentRootPath: firstDocumentRoot }),
      (error) => error.code === 'ENOENT' || /not found/i.test(error.message),
    )
  })

  it('rejects updateDocument when expectedMtime does not match the on-disk note', async () => {
    const service = makeService()
    await writeFile(
      path.join(firstDocumentRoot, 'note/alpha.md'),
      '---\ntitle: "Alpha"\ntype: Note\n---\n\n# Alpha\nOriginal.\n',
      'utf-8',
    )

    await assert.rejects(
      () => service.updateDocument({
        path: 'note/alpha.md',
        content: '# Replaced\n',
        documentRootPath: firstDocumentRoot,
        expectedMtime: 1,
      }),
      /expectedMtime/,
    )

    // The conflict must leave the original note untouched.
    const after = await readFile(path.join(firstDocumentRoot, 'note/alpha.md'), 'utf-8')
    assert.match(after, /Original\./)
  })

  it('appends content to an existing note and emits a document_files_changed action', async () => {
    const emittedActions = []
    const service = makeService({ emittedActions })
    const absolutePath = path.join(secondDocumentRoot, 'note/beta.md')

    const note = await service.appendToDocument({
      path: 'note/beta.md',
      content: 'Follow-up bullet.\n',
      documentRootPath: secondDocumentRoot,
    })

    assert.equal(note.path, 'note/beta.md')
    assert.equal(note.documentRootPath, secondDocumentRoot)
    assert.ok(note.mtimeMs > 0)
    assert.equal(
      await readFile(absolutePath, 'utf-8'),
      '---\ntitle: "Beta Project"\ntype: Note\n---\n\n# Beta Project\n\nProject planning in the second vault.\nFollow-up bullet.\n',
    )
    assert.deepEqual(emittedActions, [
      { action: 'document_files_changed', payload: { path: absolutePath } },
    ])
  })

  it('searches authorized document roots with consistent root metadata', async () => {
    const service = makeService()

    const results = await service.searchDocuments({ query: 'Project', limit: 2 })

    assert.equal(results.length, 2)
    assert.deepEqual(
      results.map(result => [result.path, result.documentRootPath, result.documentRootLabel]),
      [
        ['note/alpha.md', firstDocumentRoot, 'First Vault'],
        ['note/beta.md', secondDocumentRoot, 'Second Vault'],
      ],
    )
  })

  it('lists authorized document roots with their directory kind', async () => {
    const service = makeService()

    assert.deepEqual(await service.listDocumentRoots(), {
      documentRoots: [
        {
          path: firstDocumentRoot,
          label: 'First Vault',
          kind: 'directory',
        },
        {
          path: secondDocumentRoot,
          label: 'Second Vault',
          kind: 'directory',
        },
      ],
    })
  })

  it('emits transport-neutral UI intents for document opening', async () => {
    const emittedActions = []
    const service = makeService({ emittedActions })

    await service.openDocumentAsTab({ path: 'note/beta.md', documentRootPath: secondDocumentRoot })
    await service.openDocumentInEditor({ path: 'note/beta.md', documentRootPath: secondDocumentRoot })
    await service.highlightEditor({ element: 'editor', path: 'note/beta.md' })
    await service.refreshDocuments({ path: 'note/beta.md', documentRootPath: secondDocumentRoot })

    assert.deepEqual(emittedActions, [
      { action: 'document_files_changed', payload: { path: path.join(secondDocumentRoot, 'note/beta.md') } },
      { action: 'open_document_tab', payload: { path: path.join(secondDocumentRoot, 'note/beta.md') } },
      { action: 'document_files_changed', payload: { path: path.join(secondDocumentRoot, 'note/beta.md') } },
      { action: 'open_document', payload: { path: path.join(secondDocumentRoot, 'note/beta.md') } },
      { action: 'highlight', payload: { element: 'editor', path: path.join(secondDocumentRoot, 'note/beta.md') } },
      { action: 'document_files_changed', payload: { path: path.join(secondDocumentRoot, 'note/beta.md') } },
    ])
  })
})

function makeService({ emittedActions = [], registerFolder, cloneRepository } = {}) {
  return serviceApi.createMcpToolService({
    resolveToolScope: () => ({ allowedRoots: [firstDocumentRoot, secondDocumentRoot], writableRoots: [firstDocumentRoot, secondDocumentRoot] }),
    registerFolder,
    cloneRepository,
    emitUiAction: (action, payload) => {
      emittedActions.push({ action, payload })
    },
  })
}

async function seedDocumentRoot(documentRootPath, files) {
  for (const [relativePath, content] of Object.entries(files)) {
    const filePath = path.join(documentRootPath, relativePath)
    await mkdir(path.dirname(filePath), { recursive: true })
    await writeFile(filePath, content, 'utf-8')
  }
}

function noteFixture(title, body) {
  return `---\ntitle: ${JSON.stringify(title)}\ntype: Note\n---\n\n# ${title}\n\n${body}\n`
}

describe('evaluateBridgeRequest', () => {
  it('accepts loopback UI requests from trusted origins', () => {
    assert.deepEqual(
      evaluateBridgeRequest({
        bridgeType: 'ui',
        origin: 'http://localhost:5202',
        remoteAddress: '127.0.0.1',
      }),
      { ok: true, reason: null },
    )
  })

  it('rejects browser origins on the tool bridge', () => {
    assert.deepEqual(
      evaluateBridgeRequest({
        bridgeType: 'tool',
        origin: 'https://evil.example',
        remoteAddress: '127.0.0.1',
      }),
      { ok: false, reason: 'browser origins are not allowed on the tool bridge' },
    )
  })

  it('rejects non-loopback clients even without an origin', () => {
    assert.deepEqual(
      evaluateBridgeRequest({
        bridgeType: 'ui',
        origin: undefined,
        remoteAddress: '192.168.1.10',
      }),
      { ok: false, reason: 'non-local client' },
    )
  })
})

describe('application config paths', () => {
  it('uses one app config resolver for settings and document-location files', async () => {
    const configDir = await mkdtemp(path.join(os.tmpdir(), 'ink-mcp-shared-config-'))
    const files = ['settings.json', 'document-locations.json']

    for (const fileName of files) {
      const legacyPath = path.join(configDir, 'com.laputa.app', fileName)
      await mkdir(path.dirname(legacyPath), { recursive: true })
      await writeFile(legacyPath, '{}', 'utf-8')
    }

    try {
      for (const fileName of files) {
        assert.equal(
          configPaths.appConfigFilePath(fileName, { configDir }),
          path.join(configDir, 'io.mamahuhu.ink', fileName),
        )
      }
    } finally {
      await rm(configDir, { recursive: true, force: true })
    }
  })

  it('loads macOS document locations from the XDG-backed Ink config before Application Support', async () => {
    const homeDir = await mkdtemp(path.join(os.tmpdir(), 'ink-mcp-macos-home-'))
    const primaryDocumentRoot = path.join(homeDir, 'Primary Vault')
    const platformFallbackRoot = path.join(homeDir, 'Legacy Platform Vault')
    const xdgConfigPath = path.join(homeDir, '.config', 'io.mamahuhu.ink', 'document-locations.json')
    const platformConfigPath = path.join(
      homeDir,
      'Library',
      'Application Support',
      'io.mamahuhu.ink',
      'document-locations.json',
    )

    await mkdir(path.dirname(xdgConfigPath), { recursive: true })
    await mkdir(path.dirname(platformConfigPath), { recursive: true })
    await writeFile(xdgConfigPath, JSON.stringify({ selected_root: primaryDocumentRoot, recent_folders: [] }), 'utf-8')
    await writeFile(
      platformConfigPath,
      JSON.stringify({ selected_root: platformFallbackRoot, recent_folders: [] }),
      'utf-8',
    )

    try {
      assert.deepEqual(
        configPaths.documentLocationsPath({
          configDirs: configPaths.appConfigBaseDirs({ env: {}, homeDir, platformName: 'darwin' }),
        }),
        xdgConfigPath,
      )
    } finally {
      await rm(homeDir, { recursive: true, force: true })
    }
  })
})

it('exact-file context neither reads neighboring instructions nor grants writes', async () => {
  const target = path.join(secondDocumentRoot, 'note/shared.md')
  const service = serviceApi.createMcpToolService({ resolveToolScope: () => ({ allowedRoots: [target], writableRoots: [] }) })
  const context = await service.documentContext()
  assert.equal(context.documentCount, 1)
  assert.equal(context.agentInstructions, null)
  assert.equal((await service.searchDocuments({ query: 'Shared' })).length, 1)
  await assert.rejects(() => service.updateDocument({ path: target, content: 'overwrite' }))
  await assert.rejects(() => service.readDocument({ path: path.join(secondDocumentRoot, 'AGENTS.md') }))
})

it('preserves explicit empty content and rejects retired type arguments', async () => {
  const service = makeService()
  const target = path.join(firstDocumentRoot, 'empty.md')
  await service.createDocument({ path: target, content: '' })
  assert.equal(await readFile(target, 'utf8'), '')
  await assert.rejects(() => service.createDocument({ path: path.join(firstDocumentRoot, 'typed.md'), type: 'Note' }), /Unsupported argument/)
})

it('rejects registering and cloning outside the fixed grants', async () => {
  let calls = 0
  const service = makeService({
    registerFolder: async () => { calls += 1 },
    cloneRepository: async () => { calls += 1 },
  })
  await assert.rejects(() => service.registerFolder({ path: tmpDir }))
  await assert.rejects(() => service.cloneRepository({ destinationPath: path.join(tmpDir, 'outside') }))
  assert.equal(calls, 0)
})
