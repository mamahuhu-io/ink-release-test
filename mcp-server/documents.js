/** Document I/O within an explicitly selected filesystem boundary. */
import { mkdir, open, opendir, realpath, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import nodeBuffer from 'node:buffer'
import matter from 'gray-matter'

const DOCUMENT_ROOT_ERROR = 'Document path must stay inside the authorized folder'
const DOCUMENT_CONTEXT_PREFIX_BYTES = 64 * 1024
const EXPECTED_CHILD_SCAN_ERRORS = new Set(['EACCES', 'EPERM'])
const SYSTEM_SCAN_DIRECTORIES = new Set([
  '#recycle',
  '$recycle.bin',
  'system volume information',
])

/**
 * Recursively find all .md files under a directory.
 * @param {string} dir
 * @param {{ openDirectory?: typeof opendir }} [options]
 * @returns {Promise<string[]>}
 */
export async function findMarkdownFiles(dir, options = {}) {
  const results = []
  const items = await (options.openDirectory ?? opendir)(dir)
  for await (const item of items) {
    await collectMarkdownFile(results, dir, item, options)
  }
  return results
}

async function resolveDocumentPath(documentRootPath, documentPath) {
  const documentRoot = await realpath(documentRootPath)
  const requestedPath = resolveRequestedDocumentPath(documentRoot, documentPath)
  const documentRealPath = await realpath(requestedPath)
  const relativePath = path.relative(documentRoot, documentRealPath)

  if (!isRootRelativePath(relativePath)) {
    throw new Error(DOCUMENT_ROOT_ERROR)
  }

  return {
    documentRoot,
    documentRealPath,
    relativePath,
  }
}

/**
 * Read a document with parsed frontmatter and content.
 * @param {string} documentRootPath
 * @param {string} documentPath
 * @returns {Promise<{path: string, frontmatter: Record<string, unknown>, content: string, mtimeMs: number}>}
 */
export async function getDocument(documentRootPath, documentPath) {
  const resolvedDocument = await resolveDocumentPath(documentRootPath, documentPath)
  const raw = await readUtf8File(resolvedDocument.documentRealPath)
  const parsed = parseMarkdownDocument(raw)
  const stats = await statFile(resolvedDocument.documentRealPath)
  return {
    path: resolvedDocument.relativePath,
    frontmatter: parsed.data,
    content: raw,
    mtimeMs: stats.mtimeMs,
  }
}

/**
 * Create a new markdown document inside the selected folder without overwriting an existing file.
 * @param {string} documentRootPath
 * @param {string} documentPath
 * @param {string} content
 * @returns {Promise<{path: string, absolutePath: string}>}
 */
export async function createDocument(documentRootPath, documentPath, content) {
  const location = await resolveNewDocumentPath(documentRootPath, documentPath)
  await writeNewUtf8File(location.requestedPath, content)
  return {
    path: location.relativePath,
    absolutePath: location.requestedPath,
  }
}

/**
 * Replace the full content of an existing document.
 *
 * Writes are atomic (temp file + rename) so a crashed write never leaves a
 * truncated document on disk. Pass {@link options.expectedMtime} (document mtimeMs
 * from get_document) to fail-fast when the document changed between read and write.
 *
 * @param {string} documentRootPath
 * @param {string} documentPath
 * @param {string} content
 * @param {{ expectedMtime?: number }} [options]
 * @returns {Promise<{path: string, absolutePath: string, mtimeMs: number}>}
 */
export async function updateDocument(documentRootPath, documentPath, content, options = {}) {
  const location = await resolveDocumentPath(documentRootPath, documentPath)
  await assertDocumentMatchesExpectedMtime(location.documentRealPath, options.expectedMtime)
  const mtimeMs = await writeExistingUtf8File(location.documentRealPath, content)
  return {
    path: location.relativePath,
    absolutePath: location.documentRealPath,
    mtimeMs,
  }
}

/**
 * Append markdown to an existing document body. Safer than {@link updateDocument}
 * for agents that only want to log/extend content without replacing the file.
 *
 * @param {string} documentRootPath
 * @param {string} documentPath
 * @param {string} content
 * @returns {Promise<{path: string, absolutePath: string, mtimeMs: number}>}
 */
export async function appendToDocument(documentRootPath, documentPath, content) {
  const location = await resolveDocumentPath(documentRootPath, documentPath)
  const mtimeMs = await appendUtf8File(location.documentRealPath, content)
  return {
    path: location.relativePath,
    absolutePath: location.documentRealPath,
    mtimeMs,
  }
}

/**
 * Search documents by title or content substring.
 * @param {string} documentRootPath
 * @param {string} query
 * @param {number} [limit=10]
 * @returns {Promise<Array<{path: string, title: string, snippet: string}>>}
 */
export async function searchDocuments(documentRootPath, query, limit = 10) {
  const files = await findMarkdownFiles(documentRootPath)
  const q = query.toLowerCase()
  const results = []

  for (const filePath of files) {
    if (results.length >= limit) break
    const content = await readUtf8File(filePath)
    const filename = path.basename(filePath, '.md')
    const titleMatch = extractTitle(content, filename)
    if (!matchesSearchQuery(titleMatch, content, q)) continue

    const snippet = extractSnippet(content, q)
    results.push({
      path: path.relative(documentRootPath, filePath),
      title: titleMatch,
      snippet,
    })
  }

  return results
}

/**
 * Get document count, top-level folders, and the 20 most recent documents.
 * @param {string} documentRootPath
 * @returns {Promise<{documentCount: number, folders: string[], recentDocuments: Array<{path: string, title: string}>, documentRootPath: string}>}
 */
export async function documentContext(documentRootPath) {
  const files = await findMarkdownFiles(documentRootPath)
  const foldersSet = new Set()
  const documentsWithMtime = []

  for (const filePath of files) {
    const contextDocument = await readContextDocument(documentRootPath, filePath)
    if (contextDocument.topFolder) foldersSet.add(contextDocument.topFolder)
    documentsWithMtime.push(contextDocument.document)
  }

  documentsWithMtime.sort((a, b) => b.mtime - a.mtime)
  const recentDocuments = await Promise.all(
    documentsWithMtime.slice(0, 20).map(hydrateContextDocumentTitle),
  )

  return {
    documentCount: files.length,
    folders: [...foldersSet].sort(),
    recentDocuments: recentDocuments.map(contextDocumentWithoutMtime),
    documentRootPath,
  }
}

// --- Helpers ---

async function collectMarkdownFile(results, dir, item, options) {
  if (shouldSkipScanEntry(item.name)) return

  const full = resolveInside(dir, item.name)
  if (!full) return
  if (item.isDirectory()) return collectMarkdownDirectory(results, full, options)
  if (!item.isFile() || !item.name.endsWith('.md')) return

  results.push(full)
}

async function collectMarkdownDirectory(results, directory, options) {
  const files = await findMarkdownFiles(directory, options).catch(tolerateChildScanError)
  results.push(...files)
}

function shouldSkipScanEntry(name) {
  return name.startsWith('.') || SYSTEM_SCAN_DIRECTORIES.has(name.toLowerCase())
}

function tolerateChildScanError(error) {
  if (!EXPECTED_CHILD_SCAN_ERRORS.has(error?.code)) throw error
  return []
}

function resolveRequestedDocumentPath(documentRoot, documentPath) {
  if (path.isAbsolute(documentPath)) return documentPath
  const resolved = resolveInside(documentRoot, documentPath)
  if (!resolved) throw new Error(DOCUMENT_ROOT_ERROR)
  return resolved
}

async function resolveNewDocumentPath(documentRootPath, documentPath) {
  const requestedDocumentPath = validateNewDocumentPath(documentPath)
  const documentRoot = await realpath(documentRootPath)
  const requestedPath = resolveRequestedDocumentPath(documentRoot, requestedDocumentPath)
  const relativePath = relativeDocumentPathInsideRoot(documentRoot, requestedPath)
  await ensureWritableParentInsideRoot(documentRoot, requestedPath)
  return { requestedPath, relativePath }
}

function validateNewDocumentPath(documentPath) {
  const trimmedPath = typeof documentPath === 'string' ? documentPath.trim() : ''
  if (!trimmedPath) {
    throw new Error('Document path is required')
  }
  if (!trimmedPath.endsWith('.md')) {
    throw new Error('New documents must be markdown files ending in .md')
  }
  return trimmedPath
}

async function ensureWritableParentInsideRoot(documentRoot, requestedPath) {
  const parentPath = path.dirname(requestedPath)
  const existingAncestor = await nearestExistingAncestor(parentPath)
  assertInsideRoot(documentRoot, existingAncestor)
  await mkdir(parentPath, { recursive: true })
  assertInsideRoot(documentRoot, await realpath(parentPath))
}

async function nearestExistingAncestor(targetPath) {
  let currentPath = targetPath
  while (currentPath && currentPath !== path.dirname(currentPath)) {
    try {
      return await realpath(currentPath)
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error
      currentPath = path.dirname(currentPath)
    }
  }
  return realpath(currentPath)
}

function assertInsideRoot(documentRoot, targetPath) {
  if (!isRootRelativePath(path.relative(documentRoot, targetPath))) {
    throw new Error(DOCUMENT_ROOT_ERROR)
  }
}

function relativeDocumentPathInsideRoot(documentRoot, requestedPath) {
  const relativePath = path.relative(documentRoot, requestedPath)
  if (!isRootRelativePath(relativePath) || !relativePath) {
    throw new Error(DOCUMENT_ROOT_ERROR)
  }
  return relativePath
}

function resolveInside(root, target) {
  const resolved = path.resolve(root, target)
  const relative = path.relative(root, resolved)
  if (isRootRelativePath(relative)) return resolved
  return null
}

function isRootRelativePath(relativePath) {
  return !relativePath.startsWith('..') && !path.isAbsolute(relativePath)
}

function matchesSearchQuery(title, content, query) {
  return title.toLowerCase().includes(query) || content.toLowerCase().includes(query)
}

function contextDocumentWithoutMtime(document) {
  return {
    path: document.path,
    title: document.title,
  }
}

async function readContextDocument(documentRootPath, filePath) {
  const filePrefix = await readUtf8FilePrefix(filePath, DOCUMENT_CONTEXT_PREFIX_BYTES)
  const parsed = parseMarkdownDocument(filePrefix.text)
  const rel = path.relative(documentRootPath, filePath)
  const topFolder = extractTopFolder(rel)
  const stat = await statFile(filePath)
  const fallbackTitle = path.basename(filePath, '.md')
  const title = parsed.data.title || extractTitle(filePrefix.text, fallbackTitle)

  return {
    topFolder,
    document: {
      absolutePath: filePath,
      path: rel,
      title,
      mtime: stat.mtimeMs,
      shouldHydrateTitle: filePrefix.truncated && title === fallbackTitle,
    },
  }
}

async function hydrateContextDocumentTitle(document) {
  if (!document.shouldHydrateTitle) return document

  return {
    ...document,
    title: extractTitle(await readUtf8File(document.absolutePath), document.title),
    shouldHydrateTitle: false,
  }
}

function parseMarkdownDocument(raw) {
  try {
    const parsed = matter(raw)
    const fallback = parseFrontmatterFallback(raw)
    return shouldUseFallbackFrontmatter(parsed, fallback) ? fallback : parsed
  } catch {
    return parseFrontmatterFallback(raw)
  }
}

function shouldUseFallbackFrontmatter(parsed, fallback) {
  return Object.keys(parsed.data).length === 0 && Object.keys(fallback.data).length > 0
}

function parseFrontmatterFallback(raw) {
  const split = splitFrontmatter(raw)
  if (!split) return { data: {}, content: raw }

  return {
    data: parseFrontmatterBlock(split.frontmatter),
    content: split.content,
  }
}

function splitFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)([\s\S]*)$/)
  if (!match) return null
  return { frontmatter: match[1], content: match[2] }
}

function parseFrontmatterBlock(frontmatter) {
  const data = {}
  let listKey = null

  for (const line of frontmatter.split(/\r?\n/)) {
    const item = parseYamlListItem(line)
    if (listKey && item !== null) {
      data[listKey].push(parseYamlScalar(item))
      continue
    }

    listKey = null
    const field = parseTopLevelYamlField(line)
    if (!field) continue

    data[field.key] = field.value ? parseYamlValue(field.value) : []
    listKey = field.value ? null : field.key
  }

  return data
}

function parseTopLevelYamlField(line) {
  if (!line || line.trimStart() !== line || line.trimStart().startsWith('#')) return null

  const separatorIndex = line.indexOf(':')
  if (separatorIndex <= 0) return null

  return {
    key: stripMatchingQuotes(line.slice(0, separatorIndex).trim()),
    value: line.slice(separatorIndex + 1).trim(),
  }
}

function parseYamlValue(value) {
  if (value.startsWith('[') && value.endsWith(']')) {
    return splitInlineYamlArray(value).map(parseYamlScalar)
  }
  return parseYamlScalar(value)
}

function splitInlineYamlArray(value) {
  const inner = value.slice(1, -1)
  const items = []
  let current = ''
  let quote = null

  for (const char of inner) {
    if (quote) {
      current += char
      if (char === quote) quote = null
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      current += char
      continue
    }
    if (char === ',') {
      items.push(current.trim())
      current = ''
      continue
    }
    current += char
  }

  if (current.trim()) items.push(current.trim())
  return items
}

function parseYamlListItem(line) {
  const match = line.match(/^\s+-\s*(.*)$/)
  return match ? match[1].trim() : null
}

function parseYamlScalar(value) {
  const unquoted = stripMatchingQuotes(value.trim())
  if (unquoted !== value.trim()) return unquoted

  if (/^(true|yes)$/i.test(unquoted)) return true
  if (/^(false|no)$/i.test(unquoted)) return false
  if (/^(null|~)$/i.test(unquoted)) return null
  if (/^-?\d+(\.\d+)?$/.test(unquoted)) return Number(unquoted)

  return unquoted
}

function stripMatchingQuotes(value) {
  const first = value[0]
  const last = value[value.length - 1]
  return (first === '"' || first === "'") && first === last ? value.slice(1, -1) : value
}

function extractTopFolder(relativePath) {
  const topFolder = relativePath.split(path.sep)[0]
  return topFolder === relativePath ? null : `${topFolder}/`
}

async function readUtf8File(filePath) {
  const handle = await open(filePath, 'r')
  try {
    return await handle.readFile('utf-8')
  } finally {
    await handle.close()
  }
}

async function readUtf8FilePrefix(filePath, byteLimit) {
  const handle = await open(filePath, 'r')
  try {
    const buffer = nodeBuffer.Buffer.allocUnsafe(byteLimit)
    const readResult = await handle.read(buffer, 0, byteLimit, 0)
    const stats = await handle.stat()
    return {
      text: buffer.subarray(0, readResult.bytesRead).toString('utf-8'),
      truncated: stats.size > readResult.bytesRead,
    }
  } finally {
    await handle.close()
  }
}

async function writeNewUtf8File(filePath, content) {
  const handle = await open(filePath, 'wx')
  try {
    await handle.writeFile(content, 'utf-8')
  } finally {
    await handle.close()
  }
}

async function writeExistingUtf8File(filePath, content) {
  // Atomic swap: write alongside, then rename over the target so a crash
  // mid-write never leaves a truncated document on disk.
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`
  try {
    await writeFile(tempPath, content, { encoding: 'utf-8', flag: 'wx' })
    await rename(tempPath, filePath)
    const stats = await statFile(filePath)
    return stats.mtimeMs
  } catch (error) {
    await rm(tempPath, { force: true })
    throw error
  }
}

async function appendUtf8File(filePath, content) {
  const handle = await open(filePath, 'a')
  try {
    await handle.writeFile(content, 'utf-8')
    const stat = await handle.stat()
    return stat.mtimeMs
  } finally {
    await handle.close()
  }
}

async function assertDocumentMatchesExpectedMtime(documentRealPath, expectedMtime) {
  const stat = await statFile(documentRealPath)
  if (expectedMtime === undefined || expectedMtime === null) return
  if (stat.mtimeMs === expectedMtime) return

  throw new Error(
    `Document was modified since read: expectedMtime ${expectedMtime} but on-disk mtimeMs is ${stat.mtimeMs}. Re-read the document and retry.`,
  )
}

async function statFile(filePath) {
  const handle = await open(filePath, 'r')
  try {
    return await handle.stat()
  } finally {
    await handle.close()
  }
}

/**
 * Extract title from markdown content (first H1 or frontmatter title).
 * @param {string} content
 * @param {string} fallback
 * @returns {string}
 */
function extractTitle(content, fallback) {
  const h1Match = content.match(/^#\s+(.+)$/m)
  if (h1Match) return h1Match[1].trim()

  const titleMatch = content.match(/^title:\s*(.+)$/m)
  if (titleMatch) return titleMatch[1].trim()

  return fallback
}

/**
 * Extract a snippet around the query match.
 * @param {string} content
 * @param {string} query
 * @returns {string}
 */
function extractSnippet(content, query) {
  const body = content.replace(/^---[\s\S]*?---\n?/, '').trim()
  const idx = body.toLowerCase().indexOf(query)
  if (idx === -1) return body.slice(0, 120)
  const start = Math.max(0, idx - 40)
  const end = Math.min(body.length, idx + query.length + 80)
  return (start > 0 ? '...' : '') + body.slice(start, end) + (end < body.length ? '...' : '')
}

export async function searchDocumentFile(filePath, query) {
  const content = await readUtf8File(filePath)
  const title = extractTitle(content, path.basename(filePath, '.md'))
  const q = query.toLowerCase()
  if (!matchesSearchQuery(title, content, q)) return []
  return [{ path: path.basename(filePath), title, snippet: extractSnippet(content, q) }]
}
