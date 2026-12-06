import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import {
  access, mkdtemp, mkdir, open, readFile, rm, writeFile,
} from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import perf from 'node:perf_hooks'
import {
  appendToDocument, createDocument, findMarkdownFiles, getDocument, searchDocuments, updateDocument, documentContext,
} from './documents.js'
import * as guidance from './agent-instructions.js'

let tmpDir
const DOCUMENT_ROOT_ERROR = 'Document path must stay inside the authorized folder'

before(async () => {
  tmpDir = await mkdtemp(path.join(os.tmpdir(), 'ink-mcp-test-'))

  await mkdir(path.join(tmpDir, 'project'), { recursive: true })
  await mkdir(path.join(tmpDir, 'note'), { recursive: true })

  await writeTextFile(path.join(tmpDir, 'project', 'test-project.md'), `---
title: Test Project
is_a: Project
status: Active
---

# Test Project

This is a test project for the MCP server.
`)

  await writeTextFile(path.join(tmpDir, 'note', 'daily-log.md'), `---
title: Daily Log
is_a: Note
---

# Daily Log

Today I worked on the MCP server implementation.
`)

  await writeTextFile(path.join(tmpDir, 'note', 'hashtag-tags.md'), `---
title: Hashtag Tags
type: Note
tags: [#abc, def, ghi]
---

# Hashtag Tags

This note has AI-generated hashtag-style YAML tags.
`)

  await writeTextFile(path.join(tmpDir, 'project', 'second-project.md'), `---
title: Second Project
type: Project
status: Draft
belongs_to:
  - "[[project/test-project]]"
---

# Second Project

Another project for testing list and context.
`)
})

after(async () => {
  await rm(tmpDir, { recursive: true, force: true })
})

describe('findMarkdownFiles', () => {
  it('should find all .md files recursively', async () => {
    const files = await findMarkdownFiles(tmpDir)
    assert.equal(files.length, 4)
    assert.ok(files.some(f => f.endsWith('test-project.md')))
    assert.ok(files.some(f => f.endsWith('daily-log.md')))
    assert.ok(files.some(f => f.endsWith('second-project.md')))
    assert.ok(files.some(f => f.endsWith('hashtag-tags.md')))
  })

  it('keeps scanning siblings when protected or unreadable children are encountered', async () => {
    const root = path.resolve('synthetic-vault')
    const sibling = path.join(root, 'sibling')
    const entries = new Map([
      [root, [
        { name: '#recycle', isDirectory: () => true },
        { name: '$RECYCLE.BIN', isDirectory: () => true },
        { name: '.Trashes', isDirectory: () => true },
        { name: 'denied', isDirectory: () => true },
        { name: 'sibling', isDirectory: () => true },
      ]],
      [sibling, [{ name: 'kept.md', isDirectory: () => false, isFile: () => true }]],
    ])
    const openDirectory = async target => {
      if (target === path.join(root, 'denied')) {
        throw Object.assign(new Error('denied'), { code: 'EACCES' })
      }
      if (target !== root && target !== sibling) {
        throw Object.assign(new Error('system folder should not be opened'), { code: 'EIO' })
      }
      return asyncIterator(entries.get(target))
    }

    const files = await findMarkdownFiles(root, { openDirectory })

    assert.deepEqual(files, [path.join(sibling, 'kept.md')])
  })

  it('still reports an unreadable document root', async () => {
    const rootError = Object.assign(new Error('root denied'), { code: 'EACCES' })
    await assert.rejects(
      () => findMarkdownFiles(path.resolve('denied-root'), {
        openDirectory: async () => { throw rootError },
      }),
      error => error === rootError,
    )
  })
})

describe('getDocument', () => {
  it('returns the complete original Markdown for lossless agent edits', async () => {
    const raw = '---\ncustom: value\n---\n\n  text\n\n'
    await writeFile(path.join(tmpDir, 'raw-source.md'), raw)
    try {
      const note = await getDocument(tmpDir, 'raw-source.md')
      assert.equal(note.content, raw)
    } finally {
      await rm(path.join(tmpDir, 'raw-source.md'))
    }
  })
  it('should read a note with parsed frontmatter', async () => {
    const note = await getDocument(tmpDir, 'project/test-project.md')
    assert.equal(note.path, 'project/test-project.md')
    assert.equal(note.frontmatter.title, 'Test Project')
    assert.equal(note.frontmatter.is_a, 'Project')
    assert.ok(note.content.includes('test project for the MCP server'))
    assert.ok(note.mtimeMs > 0)
  })

  it('should tolerate hashtag-style tags in malformed YAML frontmatter', async () => {
    const note = await getDocument(tmpDir, 'note/hashtag-tags.md')
    assert.equal(note.path, 'note/hashtag-tags.md')
    assert.equal(note.frontmatter.title, 'Hashtag Tags')
    assert.equal(note.frontmatter.type, 'Note')
    assert.deepEqual(note.frontmatter.tags, ['#abc', 'def', 'ghi'])
    assert.ok(note.content.includes('has AI-generated hashtag-style YAML tags'))
  })

  it('should throw for missing notes', async () => {
    await assert.rejects(
      () => getDocument(tmpDir, 'nonexistent.md'),
      { code: 'ENOENT' }
    )
  })

  it('should reject absolute paths outside the document root', async () => {
    await assertRejectsOutsideDocumentRoot('ink-mcp-outside-', outsideNote => outsideNote)
  })

  it('should reject traversal paths outside the document root', async () => {
    await assertRejectsOutsideDocumentRoot(
      'ink-mcp-traversal-',
      outsideNote => path.relative(tmpDir, outsideNote),
    )
  })
})

describe('createDocument', () => {
  it('creates a new markdown note inside the document root', async () => {
    const documentRootPath = await mkdtemp(path.join(os.tmpdir(), 'ink-mcp-create-'))
    const content = `---
type: Note
---

# MCP Created
`

    try {
      const note = await createDocument(documentRootPath, 'note/mcp-created.md', content)
      assert.equal(note.path, 'note/mcp-created.md')
      assert.equal(await readFile(path.join(documentRootPath, note.path), 'utf-8'), content)
    } finally {
      await rm(documentRootPath, { recursive: true, force: true })
    }
  })

  it('does not overwrite an existing note', async () => {
    const documentRootPath = await mkdtemp(path.join(os.tmpdir(), 'ink-mcp-create-existing-'))
    const documentPath = path.join(documentRootPath, 'existing.md')
    await writeFile(documentPath, '# Existing\n', 'utf-8')

    try {
      await assert.rejects(
        () => createDocument(documentRootPath, 'existing.md', '# Replacement\n'),
        { code: 'EEXIST' },
      )
      assert.equal(await readFile(documentPath, 'utf-8'), '# Existing\n')
    } finally {
      await rm(documentRootPath, { recursive: true, force: true })
    }
  })

  it('rejects absolute paths outside the document root', async () => {
    await assertWriteRejectsOutsideDocumentRoot('ink-mcp-create-', (documentRootPath, outsideNote) => (
      createDocument(documentRootPath, outsideNote, '# Outside\n')
    ))
  })

  it('rejects outside paths before creating missing parent folders', async () => {
    const documentRootPath = await mkdtemp(path.join(os.tmpdir(), 'ink-mcp-create-document-root-'))
    const outsideDir = await mkdtemp(path.join(os.tmpdir(), 'ink-mcp-create-outside-'))
    const outsideParent = path.join(outsideDir, 'missing-parent')

    try {
      await assert.rejects(
        () => createDocument(documentRootPath, path.join(outsideParent, 'outside.md'), '# Outside\n'),
        { message: DOCUMENT_ROOT_ERROR },
      )
      await assert.rejects(() => access(outsideParent), { code: 'ENOENT' })
    } finally {
      await rm(documentRootPath, { recursive: true, force: true })
      await rm(outsideDir, { recursive: true, force: true })
    }
  })
})

describe('updateDocument', () => {
  it('replaces the content of an existing note', async () => {
    const documentRootPath = await mkdtemp(path.join(os.tmpdir(), 'ink-mcp-update-'))
    const documentPath = path.join(documentRootPath, 'note', 'existing.md')
    await mkdir(path.dirname(documentPath), { recursive: true })
    await writeFile(documentPath, '---\ntype: Note\n---\n\n# Old\n', 'utf-8')
    const newContent = '---\ntype: Project\n---\n\n# Updated\n'

    try {
      const note = await updateDocument(documentRootPath, 'note/existing.md', newContent)
      assert.equal(note.path, 'note/existing.md')
      assert.equal(await readFile(documentPath, 'utf-8'), newContent)
      assert.ok(note.mtimeMs > 0)
    } finally {
      await rm(documentRootPath, { recursive: true, force: true })
    }
  })

  it('throws ENOENT when updating a missing note', async () => {
    await assertMissingNoteRejects('ink-mcp-update-missing-', documentRootPath => (
      updateDocument(documentRootPath, 'note/missing.md', '# New\n')
    ))
  })

  it('fails with a clear conflict message when expectedMtime does not match', async () => {
    const documentRootPath = await mkdtemp(path.join(os.tmpdir(), 'ink-mcp-update-conflict-'))
    const documentPath = path.join(documentRootPath, 'stale.md')
    await writeFile(documentPath, '# Stale\n', 'utf-8')

    try {
      await assert.rejects(
        () => updateDocument(documentRootPath, 'stale.md', '# New\n', { expectedMtime: 1 }),
        /expectedMtime/,
      )
      // Original content survives the failed update.
      assert.equal(await readFile(documentPath, 'utf-8'), '# Stale\n')
    } finally {
      await rm(documentRootPath, { recursive: true, force: true })
    }
  })

  it('succeeds when expectedMtime matches the on-disk mtimeMs', async () => {
    const documentRootPath = await mkdtemp(path.join(os.tmpdir(), 'ink-mcp-update-match-'))
    const documentPath = path.join(documentRootPath, 'match.md')
    await writeFile(documentPath, '# Original\n', 'utf-8')
    const originalDocument = await getDocument(documentRootPath, 'match.md')
    const newContent = '# Updated\n'

    try {
      const note = await updateDocument(documentRootPath, 'match.md', newContent, {
        expectedMtime: originalDocument.mtimeMs,
      })
      assert.equal(await readFile(documentPath, 'utf-8'), newContent)
      assert.ok(note.mtimeMs >= originalDocument.mtimeMs)
    } finally {
      await rm(documentRootPath, { recursive: true, force: true })
    }
  })

  it('rejects absolute paths outside the document root', async () => {
    await assertWriteRejectsOutsideDocumentRoot('ink-mcp-update-', (documentRootPath, outsideNote) => (
      updateDocument(documentRootPath, outsideNote, '# Outside\n')
    ))
  })
})

describe('appendToDocument', () => {
  it('appends content to an existing note body', async () => {
    const documentRootPath = await mkdtemp(path.join(os.tmpdir(), 'ink-mcp-append-'))
    const documentPath = path.join(documentRootPath, 'log.md')
    await writeFile(documentPath, '---\ntype: Note\n---\n\n# Log\n\nFirst entry.\n', 'utf-8')

    try {
      const note = await appendToDocument(documentRootPath, 'log.md', 'Second entry.\n')
      assert.equal(
        await readFile(documentPath, 'utf-8'),
        '---\ntype: Note\n---\n\n# Log\n\nFirst entry.\nSecond entry.\n',
      )
      assert.ok(note.mtimeMs > 0)
    } finally {
      await rm(documentRootPath, { recursive: true, force: true })
    }
  })

  it('throws ENOENT when appending to a missing note', async () => {
    await assertMissingNoteRejects('ink-mcp-append-missing-', documentRootPath => (
      appendToDocument(documentRootPath, 'missing.md', 'More')
    ))
  })

  it('rejects absolute paths outside the document root', async () => {
    await assertWriteRejectsOutsideDocumentRoot('ink-mcp-append-', (documentRootPath, outsideNote) => (
      appendToDocument(documentRootPath, outsideNote, 'More')
    ))
  })
})

describe('searchDocuments', () => {
  it('should find notes matching title', async () => {
    const results = await searchDocuments(tmpDir, 'Test Project')
    assert.ok(results.length >= 1)
    assert.equal(results[0].title, 'Test Project')
  })

  it('should find notes matching content', async () => {
    const results = await searchDocuments(tmpDir, 'MCP server')
    assert.ok(results.length >= 1)
  })

  it('should return empty for no matches', async () => {
    const results = await searchDocuments(tmpDir, 'xyzzy-nonexistent-12345')
    assert.equal(results.length, 0)
  })

  it('should respect limit', async () => {
    const results = await searchDocuments(tmpDir, 'project', 1)
    assert.ok(results.length <= 1)
  })
})

describe('documentContext', () => {
  it('returns the document root and recent documents without legacy type metadata', async () => {
    const ctx = await documentContext(tmpDir)
    assert.equal(Object.hasOwn(ctx, 'types'), false)
    assert.ok(Array.isArray(ctx.recentDocuments))
    assert.equal(ctx.documentRootPath, tmpDir)
  })

  it('omits legacy type and config metadata', async () => {
    const ctx = await documentContext(tmpDir)
    assert.equal(Object.hasOwn(ctx, 'types'), false)
    assert.equal(Object.hasOwn(ctx, 'configFiles'), false)
  })

  it('should include notes with hashtag-style tags in malformed YAML frontmatter', async () => {
    const ctx = await documentContext(tmpDir)
    const note = ctx.recentDocuments.find(entry => entry.path === 'note/hashtag-tags.md')
    assert.ok(note)
    assert.equal(note.title, 'Hashtag Tags')
    assert.equal(Object.hasOwn(note, 'type'), false)
  })

  it('should cap recent notes at 20', async () => {
    const ctx = await documentContext(tmpDir)
    assert.ok(ctx.recentDocuments.length <= 20)
  })

  it('should include path and title in recent notes', async () => {
    const ctx = await documentContext(tmpDir)
    for (const note of ctx.recentDocuments) {
      assert.ok(note.path)
      assert.ok(note.title)
    }
  })

  it('should include folders', async () => {
    const ctx = await documentContext(tmpDir)
    assert.ok(ctx.folders.includes('project/'))
    assert.ok(ctx.folders.includes('note/'))
  })

  it('should report correct note count', async () => {
    const ctx = await documentContext(tmpDir)
    assert.equal(ctx.documentCount, 4)
  })

  it('scales context collection with frontmatter size instead of note body size', async () => {
    const noteCount = 120
    const smallDocumentRoot = await mkdtemp(path.join(os.tmpdir(), 'ink-mcp-context-small-'))
    const largeDocumentRoot = await mkdtemp(path.join(os.tmpdir(), 'ink-mcp-context-large-'))

    try {
      await writeContextFixtureDocuments(smallDocumentRoot, noteCount, 64)
      await writeContextFixtureDocuments(largeDocumentRoot, noteCount, 1024 * 1024)

      await measureDocumentContextMs(smallDocumentRoot, noteCount)
      await measureDocumentContextMs(largeDocumentRoot, noteCount)
      const smallMs = await measureDocumentContextMs(smallDocumentRoot, noteCount)
      const largeMs = await measureDocumentContextMs(largeDocumentRoot, noteCount)

      assert.ok(
        largeMs <= smallMs * 3.5,
        `large note bodies should not dominate context scans: small=${smallMs.toFixed(1)}ms large=${largeMs.toFixed(1)}ms`,
      )
    } finally {
      await rm(smallDocumentRoot, { recursive: true, force: true })
      await rm(largeDocumentRoot, { recursive: true, force: true })
    }
  })

  it('includes root AGENTS.md instructions when present', async () => {
    const agentsPath = path.join(tmpDir, 'AGENTS.md')
    await writeFile(agentsPath, '# Vault Rules\n\nUse this vault carefully.\n', 'utf-8')

    try {
      const ctx = await guidance.documentContextWithInstructions(tmpDir)
      assert.deepEqual(ctx.agentInstructions, {
        path: agentsPath,
        content: '# Vault Rules\n\nUse this vault carefully.\n',
      })
    } finally {
      await rm(agentsPath, { force: true })
    }
  })

  it('reports null agent instructions when AGENTS.md is absent', async () => {
    const ctx = await guidance.documentContextWithInstructions(tmpDir)
    assert.equal(ctx.agentInstructions, null)
  })
})

async function assertRejectsOutsideDocumentRoot(prefix, resolveNotePath) {
  const outsideDir = await mkdtemp(path.join(os.tmpdir(), prefix))
  const outsideNote = path.join(outsideDir, 'outside.md')

  try {
    await writeTextFile(outsideNote, '# Outside\n')
    await assert.rejects(
      () => getDocument(tmpDir, resolveNotePath(outsideNote)),
      { message: DOCUMENT_ROOT_ERROR },
    )
  } finally {
    await rm(outsideDir, { recursive: true, force: true })
  }
}

async function assertMissingNoteRejects(prefix, writeMissingNote) {
  const documentRootPath = await mkdtemp(path.join(os.tmpdir(), prefix))
  try {
    await assert.rejects(() => writeMissingNote(documentRootPath), { code: 'ENOENT' })
  } finally {
    await rm(documentRootPath, { recursive: true, force: true })
  }
}

async function assertWriteRejectsOutsideDocumentRoot(prefix, writeOutsideNote) {
  const documentRootPath = await mkdtemp(path.join(os.tmpdir(), `${prefix}document-root-`))
  const outsideDir = await mkdtemp(path.join(os.tmpdir(), `${prefix}outside-`))
  const outsideNote = path.join(outsideDir, 'outside.md')

  try {
    await writeFile(outsideNote, '# Outside\n', 'utf-8')
    await assert.rejects(
      () => writeOutsideNote(documentRootPath, outsideNote),
      { message: DOCUMENT_ROOT_ERROR },
    )
  } finally {
    await rm(documentRootPath, { recursive: true, force: true })
    await rm(outsideDir, { recursive: true, force: true })
  }
}

async function writeTextFile(filePath, content) {
  const handle = await open(filePath, 'w')
  try {
    await handle.writeFile(content, 'utf-8')
  } finally {
    await handle.close()
  }
}

async function writeContextFixtureDocuments(documentRootPath, noteCount, bodyBytes) {
  const notesDir = path.join(documentRootPath, 'notes')
  const body = 'A'.repeat(bodyBytes)
  await mkdir(notesDir, { recursive: true })

  for (let index = 0; index < noteCount; index += 1) {
    await writeFile(
      path.join(notesDir, `note-${index}.md`),
      `---\ntitle: Note ${index}\ntype: Note\n---\n\n# Note ${index}\n\n${body}\n`,
      'utf-8',
    )
  }
}

async function measureDocumentContextMs(documentRootPath, expectedNoteCount) {
  const startedAt = perf.performance.now()
  const ctx = await documentContext(documentRootPath)
  assert.equal(ctx.documentCount, expectedNoteCount)
  return perf.performance.now() - startedAt
}

async function* asyncIterator(entries) {
  yield* entries
}

it('does not index symbolic links to documents outside the selected folder', async context => {
  const fs = await import('node:fs/promises')
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'ink-search-boundary-'))
  context.after(() => fs.rm(directory, { recursive: true, force: true }))
    const root = path.join(directory, 'selected')
    await fs.mkdir(root)
    const outside = path.join(directory, 'private.md')
    await fs.writeFile(outside, '# Private outside content')
    await fs.symlink(outside, path.join(root, 'linked.md'))
    assert.deepEqual(await searchDocuments(root, 'Private'), [])
})
