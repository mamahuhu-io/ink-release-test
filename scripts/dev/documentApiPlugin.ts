import type { IncomingMessage, ServerResponse } from 'node:http'
import path from 'node:path'
import { mkdirSync, unlinkSync } from 'node:fs'
import type { Plugin } from 'vite'
import matter from 'gray-matter'
import { type DocumentFileEntry, readUtf8File, writeUtf8File, writeRenamedDocument, pathExists, parseMarkdownFile, findMarkdownFiles, renameFileAndRewriteLinks, updateTitleWikilinks, validateMarkdownFilenameStem, markdownSiblingPath, renameTitleStem } from "./documentFileProvider"

type DocumentSearchResult = { title: string; path: string; snippet: string; score: number; metadata_type: string | null }

interface SearchEntryInput {
  excludeFrontmatter: boolean
  entry: DocumentFileEntry
  query: string
  rawContent: string
}

interface SearchRequestInput {
  excludeFrontmatter: boolean
  query: string
  documentRootPath: string
}

interface DocumentCommandPayload {
  args?: Record<string, unknown>
  cmd?: string
}

interface DocumentCommandContext {
  args: Record<string, unknown>
  cmd: string
}

interface DocumentCommandResponse {
  payload: unknown
  statusCode?: number
}

type DocumentCommandHandler = (context: DocumentCommandContext) => DocumentCommandResponse

interface CommandStringInput {
  args: Record<string, unknown>
  key: string
}

interface CommandResponseInput {
  payload: unknown
  statusCode?: number
}

interface DocumentReadCommandInput {
  cmd: string
  pathname: string
  req: IncomingMessage
  res: ServerResponse
  url: URL
}

function sendJson(res: ServerResponse, payload: unknown, statusCode = 200): void {
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(payload))
}

function commandString({ args, key }: CommandStringInput): string | null {
  const value = Reflect.get(args, key)
  return typeof value === 'string' && value.length > 0 ? value : null
}

function commandBool({ args, key }: CommandStringInput): boolean {
  const value = Reflect.get(args, key)
  return value === true || value === '1' || value === 'true'
}

function commandResponse({ payload, statusCode = 200 }: CommandResponseInput): DocumentCommandResponse {
  return { payload, statusCode }
}

function invalidPathResponse(): DocumentCommandResponse {
  return commandResponse({ payload: { error: 'Invalid or missing path' }, statusCode: 400 })
}

function existingCommandPath(input: CommandStringInput): string | null {
  const filePath = commandString(input)
  return filePath && pathExists(filePath) ? filePath : null
}

function commandDocumentList({ args }: DocumentCommandContext): DocumentCommandResponse {
  const dirPath = existingCommandPath({ args, key: 'path' })
  if (!dirPath) return invalidPathResponse()

  const entries = findMarkdownFiles(dirPath).map(parseMarkdownFile).filter(Boolean)
  return commandResponse({ payload: entries })
}

function commandDocumentContent({ args }: DocumentCommandContext): DocumentCommandResponse {
  const filePath = existingCommandPath({ args, key: 'path' })
  if (!filePath) return invalidPathResponse()
  return commandResponse({ payload: { content: readUtf8File(filePath) } })
}

function commandDocumentAllContent({ args }: DocumentCommandContext): DocumentCommandResponse {
  const dirPath = existingCommandPath({ args, key: 'path' })
  if (!dirPath) return invalidPathResponse()

  const contentMap: Record<string, string> = {}
  for (const filePath of findMarkdownFiles(dirPath)) {
    try {
      Reflect.set(contentMap, filePath, readUtf8File(filePath))
    } catch {
      // Skip unreadable files.
    }
  }
  return commandResponse({ payload: contentMap })
}

function commandDocumentEntry({ args }: DocumentCommandContext): DocumentCommandResponse {
  const filePath = existingCommandPath({ args, key: 'path' })
  if (!filePath) return invalidPathResponse()
  return commandResponse({ payload: parseMarkdownFile(filePath) })
}

function commandDocumentSearch({ args }: DocumentCommandContext): DocumentCommandResponse {
  const documentRootPath = commandString({ args, key: 'document_root_path' })
  const query = (commandString({ args, key: 'query' }) ?? '').toLowerCase()
  const mode = commandString({ args, key: 'mode' }) ?? 'all'
  const excludeFrontmatter = commandBool({ args, key: 'exclude_frontmatter' })
  const results = documentRootPath && query
    ? collectDocumentSearchResults({ documentRootPath, query, excludeFrontmatter })
    : []
  return commandResponse({ payload: { results, elapsed_ms: results.length > 0 ? 1 : 0, query, mode } })
}

function commandDocumentSave({ args }: DocumentCommandContext): DocumentCommandResponse {
  const filePath = commandString({ args, key: 'path' })
  const content = Reflect.get(args, 'content')
  if (!filePath || typeof content !== 'string') return commandResponse({ payload: { error: 'Missing path or content' }, statusCode: 400 })

  mkdirSync(path.dirname(filePath), { recursive: true })
  writeUtf8File(filePath, content)
  return commandResponse({ payload: null })
}

function commandDocumentRename({ args }: DocumentCommandContext): DocumentCommandResponse {
  const oldPath = commandString({ args, key: 'old_path' })
  const newTitle = commandString({ args, key: 'new_title' })
  if (!oldPath || !newTitle) return commandResponse({ payload: { error: 'Missing rename input' }, statusCode: 400 })

  const documentRootPath = commandString({ args, key: 'document_root_path' })
  const oldContent = readUtf8File(oldPath)
  const oldTitle = oldContent.match(/^# (.+)$/m)?.[1]?.trim() ?? ''
  const slug = renameTitleStem(newTitle)
  const newPath = markdownSiblingPath(oldPath, slug)
  if (!newPath) return commandResponse({ payload: { error: 'Invalid title' }, statusCode: 400 })

  writeUtf8File(newPath, oldContent.replace(/^# .+$/m, `# ${newTitle}`))
  if (newPath !== oldPath) unlinkSync(oldPath)

  const updatedFiles = documentRootPath ? updateTitleWikilinks({ excludePath: newPath, oldTitle, documentRootPath }) : 0
  return commandResponse({ payload: { new_path: newPath, updated_files: updatedFiles } })
}

function commandDocumentRenameFilename({ args }: DocumentCommandContext): DocumentCommandResponse {
  const oldPath = commandString({ args, key: 'old_path' })
  if (!oldPath) return commandResponse({ payload: { error: 'Missing old path' }, statusCode: 400 })

  const filename = validateMarkdownFilenameStem(commandString({ args, key: 'new_filename_stem' }))
  if (!filename.ok) return commandResponse({ payload: { error: filename.error }, statusCode: 400 })

  const newPath = markdownSiblingPath(oldPath, filename.stem)
  if (!newPath) return commandResponse({ payload: { error: 'Invalid filename' }, statusCode: 400 })
  if (newPath !== oldPath && pathExists(newPath)) {
    return commandResponse({ payload: { error: 'A file with that name already exists' }, statusCode: 409 })
  }

  const documentRootPath = commandString({ args, key: 'document_root_path' })
  const updatedFiles = renameFileAndRewriteLinks({ oldPath, newPath, documentRootPath })
  return commandResponse({ payload: { new_path: newPath, updated_files: updatedFiles } })
}

function commandDocumentDelete({ args }: DocumentCommandContext): DocumentCommandResponse {
  const filePath = commandString({ args, key: 'path' })
  if (!filePath) return commandResponse({ payload: { error: 'Missing path' }, statusCode: 400 })
  unlinkSync(filePath)
  return commandResponse({ payload: filePath })
}

const DOCUMENT_COMMAND_HANDLERS = new Map<string, DocumentCommandHandler>([
  ['delete_document', commandDocumentDelete],
  ['get_all_content', commandDocumentAllContent],
  ['read_document_source', commandDocumentContent],
  ['list_document_files', commandDocumentList],
  ['refresh_document_index', commandDocumentList],
  ['read_file_entry', commandDocumentEntry],
  ['rename_document', commandDocumentRename],
  ['rename_document_filename', commandDocumentRenameFilename],
  ['save_document_source', commandDocumentSave],
  ['search_document_files', commandDocumentSearch],
  ['validate_document_source', commandDocumentContent],
])

function runDocumentCommand(context: DocumentCommandContext): DocumentCommandResponse {
  const handler = DOCUMENT_COMMAND_HANDLERS.get(context.cmd)
  if (handler) return handler(context)
  return commandResponse({ payload: { error: 'Unsupported document command' }, statusCode: 404 })
}

function documentCommandContext(payload: DocumentCommandPayload): DocumentCommandContext | null {
  if (!payload.cmd || !payload.args) return null
  return { cmd: payload.cmd, args: payload.args }
}

const DOCUMENT_ENDPOINT_ARG_KEYS = ['path', 'document_root_path', 'query', 'mode', 'reload', 'exclude_frontmatter'] as const

function readDocumentQueryArgs(url: URL): Record<string, unknown> {
  const args: Record<string, unknown> = {}
  for (const key of DOCUMENT_ENDPOINT_ARG_KEYS) {
    const value = url.searchParams.get(key)
    if (value !== null) Reflect.set(args, key, value)
  }
  return args
}

async function readDocumentEndpointArgs(url: URL, req: IncomingMessage): Promise<Record<string, unknown>> {
  if (req.method === 'POST') return readJsonBody<Record<string, unknown>>(req)
  return readDocumentQueryArgs(url)
}

async function handleDocumentReadCommand(
  { cmd, pathname, req, res, url }: DocumentReadCommandInput,
): Promise<boolean> {
  if (url.pathname !== pathname) return false
  if (req.method !== 'GET' && req.method !== 'POST') {
    sendJson(res, { error: 'Unsupported method' }, 405)
    return true
  }

  try {
    const response = runDocumentCommand({ args: await readDocumentEndpointArgs(url, req), cmd })
    sendJson(res, response.payload, response.statusCode)
  } catch (err: unknown) {
    sendCaughtError(res, err, 'Document read failed')
  }
  return true
}

function handleDocumentPing(url: URL, res: ServerResponse): boolean {
  if (url.pathname !== '/api/documents/ping') return false
  sendJson(res, { ok: true })
  return true
}

async function handleDocumentList(url: URL, req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  return handleDocumentReadCommand({ cmd: 'list_document_files', pathname: '/api/documents/list', req, res, url })
}

async function handleDocumentContent(url: URL, req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  return handleDocumentReadCommand({ cmd: 'read_document_source', pathname: '/api/documents/content', req, res, url })
}

async function handleDocumentAllContent(url: URL, req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  return handleDocumentReadCommand({ cmd: 'get_all_content', pathname: '/api/documents/all-content', req, res, url })
}

async function handleDocumentEntry(url: URL, req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  return handleDocumentReadCommand({ cmd: 'read_file_entry', pathname: '/api/documents/entry', req, res, url })
}

async function handleDocumentSearch(url: URL, req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  return handleDocumentReadCommand({ cmd: 'search_document_files', pathname: '/api/documents/search', req, res, url })
}

function collectDocumentSearchResults({ excludeFrontmatter, documentRootPath, query }: SearchRequestInput): DocumentSearchResult[] {
  const results: DocumentSearchResult[] = []
  for (const filePath of findMarkdownFiles(documentRootPath)) {
    const entry = parseMarkdownFile(filePath)
    if (!entry || entry.trashed) continue
    const rawContent = readUtf8File(filePath)
    if (entryMatchesSearch({ entry, rawContent, query, excludeFrontmatter })) {
      results.push(searchResultFromEntry(entry))
    }
  }
  return results.slice(0, 20)
}

function searchableSearchContent(rawContent: string, excludeFrontmatter: boolean): string {
  return excludeFrontmatter ? matter(rawContent).content : rawContent
}

function entryMatchesSearch({ entry, excludeFrontmatter, rawContent, query }: SearchEntryInput): boolean {
  const content = searchableSearchContent(rawContent, excludeFrontmatter)
  return entry.title.toLowerCase().includes(query) || content.toLowerCase().includes(query)
}

function searchResultFromEntry(entry: DocumentFileEntry): DocumentSearchResult {
  return { title: entry.title, path: entry.path, snippet: entry.snippet, score: 1.0, metadata_type: entry.isA }
}

async function handleDocumentSave(url: URL, req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  if (!isPostRoute(url, req, '/api/documents/save')) return false
  try {
    await saveDocumentContent(req, res)
  } catch (err: unknown) {
    sendCaughtError(res, err, 'Save failed')
  }
  return true
}

async function saveDocumentContent(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const { path: filePath, content } = await readJsonBody<{ path?: string; content?: string }>(req)
  if (!filePath || content === undefined) {
    sendJson(res, { error: 'Missing path or content' }, 400)
    return
  }

  mkdirSync(path.dirname(filePath), { recursive: true })
  writeUtf8File(filePath, content)
  sendJson(res, null)
}

async function handleDocumentRename(url: URL, req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  if (!isPostRoute(url, req, '/api/documents/rename')) return false
  try {
    await renameDocumentTitle(req, res)
  } catch (err: unknown) {
    sendCaughtError(res, err, 'Rename failed')
  }
  return true
}

async function renameDocumentTitle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const {
    document_root_path: documentRootPath,
    old_path: oldPath,
    new_title: newTitle,
  } = await readJsonBody<{ document_root_path?: string; old_path: string; new_title: string }>(req)
  const oldContent = readUtf8File(oldPath)
  const oldTitle = oldContent.match(/^# (.+)$/m)?.[1]?.trim() ?? ''
  const slug = renameTitleStem(newTitle)
  const newPath = markdownSiblingPath(oldPath, slug)
  if (!newPath) {
    sendJson(res, { error: 'Invalid title' }, 400)
    return
  }

  writeRenamedDocument(oldPath, newPath, oldContent.replace(/^# .+$/m, `# ${newTitle}`))

  const updatedFiles = updateTitleWikilinks({ excludePath: newPath, oldTitle, documentRootPath })
  sendJson(res, { new_path: newPath, updated_files: updatedFiles })
}

async function handleDocumentRenameFilename(url: URL, req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  if (!isPostRoute(url, req, '/api/documents/rename-filename')) return false
  try {
    await renameDocumentFilename(req, res)
  } catch (err: unknown) {
    sendCaughtError(res, err, 'Rename failed')
  }
  return true
}

async function renameDocumentFilename(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const {
    document_root_path: documentRootPath,
    old_path: oldPath,
    new_filename_stem: newFilenameStem,
  } = await readJsonBody<{ document_root_path?: string; old_path: string; new_filename_stem: string }>(req)
  const filename = validateMarkdownFilenameStem(newFilenameStem)
  if (!filename.ok) {
    sendJson(res, { error: filename.error }, 400)
    return
  }

  const newPath = markdownSiblingPath(oldPath, filename.stem)
  if (!newPath) {
    sendJson(res, { error: 'Invalid filename' }, 400)
    return
  }
  if (newPath !== oldPath && pathExists(newPath)) {
    sendJson(res, { error: 'A file with that name already exists' }, 409)
    return
  }

  const updatedFiles = renameFileAndRewriteLinks({ oldPath, newPath, documentRootPath: documentRootPath ?? null })
  sendJson(res, { new_path: newPath, updated_files: updatedFiles })
}

async function handleDocumentDelete(url: URL, req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  if (url.pathname !== '/api/documents/delete' || req.method !== 'POST') return false
  try {
    const body = await readRequestBody(req)
    const { path: filePath } = JSON.parse(body)
    if (!filePath) {
      sendJson(res, { error: 'Missing path' }, 400)
      return true
    }
    unlinkSync(filePath)
    sendJson(res, filePath)
  } catch (err: unknown) {
    sendJson(res, { error: err instanceof Error ? err.message : 'Delete failed' }, 500)
  }
  return true
}

async function handleDocumentCommand(url: URL, req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  if (!isPostRoute(url, req, '/api/documents/command')) return false
  try {
    const context = documentCommandContext(await readJsonBody<DocumentCommandPayload>(req))
    if (!context) {
      sendJson(res, { error: 'Invalid document command' }, 400)
      return true
    }

    const response = runDocumentCommand(context)
    sendJson(res, response.payload, response.statusCode)
  } catch (err: unknown) {
    sendCaughtError(res, err, 'Document command failed')
  }
  return true
}

async function handleDocumentApiRequest(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  const url = new URL(req.url ?? '/', `http://${req.headers.host}`)
  const handlers = [
    () => Promise.resolve(handleDocumentPing(url, res)),
    () => handleDocumentCommand(url, req, res),
    () => handleDocumentList(url, req, res),
    () => handleDocumentContent(url, req, res),
    () => handleDocumentAllContent(url, req, res),
    () => handleDocumentEntry(url, req, res),
    () => handleDocumentSearch(url, req, res),
    () => handleDocumentSave(url, req, res),
    () => handleDocumentRename(url, req, res),
    () => handleDocumentRenameFilename(url, req, res),
    () => handleDocumentDelete(url, req, res),
  ]

  for (const handler of handlers) {
    if (await handler()) return true
  }

  return false
}

export function documentApiPlugin(): Plugin {
  return {
    name: 'document-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (await handleDocumentApiRequest(req, res)) return
        next()
      })
    },
  }
}

// --- Proxy helpers ---

function readRequestBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    let body = ''
    req.on('data', (chunk: Buffer) => { body += chunk.toString() })
    req.on('end', () => resolve(body))
  })
}

async function readJsonBody<T>(req: IncomingMessage): Promise<T> {
  return JSON.parse(await readRequestBody(req)) as T
}

function isPostRoute(url: URL, req: IncomingMessage, pathname: string): boolean {
  return url.pathname === pathname && req.method === 'POST'
}

function sendCaughtError(res: ServerResponse, err: unknown, fallback: string): void {
  sendJson(res, { error: err instanceof Error ? err.message : fallback }, 500)
}
