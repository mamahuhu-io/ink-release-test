import {
  appendFileSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync,
  statSync, utimesSync, writeFileSync,
} from 'node:fs'
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'

function requireContainedPath(root: string, target: string, allowRoot: boolean): void {
  const child = relative(root, target)
  if ((!allowRoot && child === '') || child === '..' || child.startsWith(`..${sep}`) || isAbsolute(child)) {
    throw new Error('Path is outside fixture root')
  }
}

/** Real filesystem access restricted to one disposable, test-owned fixture root. */
export class FixtureDocumentFiles {
  private readonly root: string
  private readonly canonicalRoot: string

  constructor(root: string) {
    this.root = resolve(root)
    this.canonicalRoot = realpathSync(this.root)
  }

  private checkedPath(filePath: string, allowRoot = false): string {
    const target = resolve(filePath)
    requireContainedPath(this.root, target, allowRoot)
    if (realpathSync(this.root) !== this.canonicalRoot) throw new Error('Fixture root identity changed')
    if (target !== this.root) requireContainedPath(this.canonicalRoot, realpathSync(dirname(target)), true)
    if (lstatSync(target, { throwIfNoEntry: false })) requireContainedPath(this.canonicalRoot, realpathSync(target), allowRoot)
    return target
  }

  listDirectory(directory: string): string[] {
    return readdirSync(this.checkedPath(directory, true))
  }

  resolvePath(relativePath: string): string {
    return this.checkedPath(resolve(this.root, relativePath))
  }

  createDirectory(directory: string): void {
    mkdirSync(this.checkedPath(directory), { recursive: true })
  }

  exists(filePath: string): boolean {
    return lstatSync(this.checkedPath(filePath), { throwIfNoEntry: false }) !== undefined
  }

  size(filePath: string): number {
    return statSync(this.checkedPath(filePath)).size
  }

  read(filePath: string): string {
    return readFileSync(this.checkedPath(filePath), 'utf8')
  }

  write(filePath: string, content: string): void {
    writeFileSync(this.checkedPath(filePath), content, 'utf8')
  }

  append(filePath: string, content: string): void {
    appendFileSync(this.checkedPath(filePath), content, 'utf8')
  }

  modifiedTime(filePath: string): number {
    return statSync(this.checkedPath(filePath)).mtimeMs
  }

  setModifiedTime(filePath: string, timestamp: Date): void {
    utimesSync(this.checkedPath(filePath), timestamp, timestamp)
  }

  setMarkdownModifiedTimes(timestamp: Date): void {
    const pending = [this.root]
    while (pending.length > 0) {
      const current = pending.pop()
      if (current) this.visitDirectory(current, timestamp, pending)
    }
  }

  private visitDirectory(directory: string, timestamp: Date, pending: string[]): void {
    for (const entry of readdirSync(this.checkedPath(directory, true), { withFileTypes: true })) {
      const target = resolve(directory, entry.name)
      if (entry.isDirectory()) pending.push(this.checkedPath(target, true))
      else if (entry.isFile() && entry.name.endsWith('.md')) this.setModifiedTime(target, timestamp)
    }
  }
}
