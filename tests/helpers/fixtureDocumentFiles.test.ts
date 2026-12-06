import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { Buffer } from 'node:buffer'
import { join } from 'node:path'
import { FixtureDocumentFiles } from './fixtureDocumentFiles'

let sandbox: string
let root: string
let document: string
let files: FixtureDocumentFiles

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), 'ink-checked-fixture-'))
  root = join(sandbox, 'root')
  mkdirSync(join(root, 'nested'), { recursive: true })
  document = join(root, 'nested', 'source.md')
  writeFileSync(document, 'Original source\n', 'utf8')
  files = new FixtureDocumentFiles(root)
})

afterEach(() => rmSync(sandbox, { recursive: true, force: true }))

describe('owned fixture document access', () => {
  it('lists the owned root and nested directory without changing their source', () => {
    expect(files.listDirectory(root)).toEqual(['nested'])
    expect(files.listDirectory(join(root, 'nested'))).toEqual(['source.md'])
    expect(readFileSync(document, 'utf8')).toBe('Original source\n')
  })

  it('resolves owned paths and creates a checked directory before writing', () => {
    const directory = files.resolvePath('created')
    expect(directory).toBe(join(root, 'created'))
    files.createDirectory(directory)
    const created = files.resolvePath('created/new.md')
    expect(files.exists(created)).toBe(false)
    files.write(created, 'Created source\n')
    expect(files.exists(created)).toBe(true)
    expect(files.size(created)).toBe(Buffer.byteLength('Created source\n'))
    expect(files.read(created)).toBe('Created source\n')
  })

  it('reads, writes and appends real source within the owned root', () => {
    expect(files.read(document)).toBe('Original source\n')
    files.write(document, 'Updated source\n')
    files.append(document, 'Appended source\n')
    expect(readFileSync(document, 'utf8')).toBe('Updated source\nAppended source\n')
  })

  it('creates a file only beneath an existing owned parent', () => {
    const created = join(root, 'nested', 'new.md')
    files.write(created, 'New source\n')
    expect(readFileSync(created, 'utf8')).toBe('New source\n')
  })

  it('updates markdown timestamps throughout the fixture and preserves other files', () => {
    const other = join(root, 'nested', 'image.txt')
    writeFileSync(other, 'Keep bytes', 'utf8')
    const before = files.modifiedTime(other)
    const timestamp = new Date('2026-01-01T10:00:00Z')
    files.setMarkdownModifiedTimes(timestamp)
    expect(files.modifiedTime(document)).toBe(timestamp.getTime())
    expect(files.modifiedTime(other)).toBe(before)
    expect(files.read(other)).toBe('Keep bytes')
    files.setModifiedTime(document, new Date('2026-01-01T12:00:00Z'))
    expect(files.modifiedTime(document)).toBe(new Date('2026-01-01T12:00:00Z').getTime())
  })
})

describe('fixture path boundaries', () => {
  it.each(['..', '../outside', '../root-sibling'])('rejects listing escaping directory %s', candidate => {
    expect(() => files.listDirectory(join(root, candidate))).toThrow('outside fixture root')
  })

  it('rejects listing a directory symlink outside the fixture root', () => {
    const outside = join(sandbox, 'outside')
    mkdirSync(outside)
    const link = join(root, 'linked')
    symlinkSync(outside, link)
    expect(() => files.listDirectory(link)).toThrow('outside fixture root')
  })

  it('rejects listing after the owned root resolves to another directory', () => {
    const outside = join(sandbox, 'outside')
    mkdirSync(outside)
    rmSync(root, { recursive: true, force: true })
    symlinkSync(outside, root)
    expect(() => files.listDirectory(root)).toThrow('Fixture root identity changed')
  })

  it.each(['..', '../outside.md', '../root-sibling/source.md'])('rejects resolving escaping relative path %s', candidate => {
    expect(() => files.resolvePath(candidate)).toThrow('outside fixture root')
  })

  it('rejects root and outside targets for every new filesystem method', () => {
    for (const target of [root, join(sandbox, 'outside')]) {
      expect(() => files.createDirectory(target)).toThrow('outside fixture root')
      expect(() => files.exists(target)).toThrow('outside fixture root')
      expect(() => files.size(target)).toThrow('outside fixture root')
      expect(() => files.resolvePath(target)).toThrow('outside fixture root')
    }
  })

  it('rejects directory symlinks before resolving, creating or inspecting a target', () => {
    const outside = join(sandbox, 'outside')
    mkdirSync(outside)
    const link = join(root, 'linked')
    symlinkSync(outside, link)
    const target = join(link, 'new.md')
    expect(() => files.resolvePath('linked/new.md')).toThrow('outside fixture root')
    expect(() => files.createDirectory(target)).toThrow('outside fixture root')
    expect(() => files.exists(target)).toThrow('outside fixture root')
    expect(() => files.size(target)).toThrow('outside fixture root')
  })

  it.each(['..', '../outside.md', '../root-sibling/source.md'])('rejects escaping relative path %s before access', (candidate) => {
    expect(() => files.read(join(root, candidate))).toThrow('outside fixture root')
    expect(() => files.write(join(root, candidate), 'Unauthorized')).toThrow('outside fixture root')
  })

  it('rejects the root itself as a document', () => {
    expect(() => files.write(root, 'Unauthorized')).toThrow('outside fixture root')
  })

  it('rejects an absolute file from another directory without changing it', () => {
    const outside = join(sandbox, 'outside.md')
    writeFileSync(outside, 'Outside original', 'utf8')
    expect(() => files.append(outside, 'Unauthorized')).toThrow('outside fixture root')
    expect(readFileSync(outside, 'utf8')).toBe('Outside original')
  })

  it('rejects a file symlink escaping the root before reading or writing', () => {
    const outside = join(sandbox, 'outside.md')
    writeFileSync(outside, 'Outside original', 'utf8')
    const link = join(root, 'link.md')
    symlinkSync(outside, link)
    expect(() => files.read(link)).toThrow('outside fixture root')
    expect(() => files.write(link, 'Unauthorized')).toThrow('outside fixture root')
    expect(readFileSync(outside, 'utf8')).toBe('Outside original')
  })

  it('rejects a dangling file symlink before creating its outside target', () => {
    const outside = join(sandbox, 'missing.md')
    const link = join(root, 'dangling.md')
    symlinkSync(outside, link)
    expect(() => files.write(link, 'Unauthorized')).toThrow()
  })

  it('rejects creation through a directory symlink escaping the root', () => {
    const outside = join(sandbox, 'outside')
    mkdirSync(outside)
    const link = join(root, 'linked')
    symlinkSync(outside, link)
    expect(() => files.write(join(link, 'new.md'), 'Unauthorized')).toThrow('outside fixture root')
  })
})
