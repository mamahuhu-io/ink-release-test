/**
 * Document API detection and proxy for browser dev mode.
 * When a local document API server is running, routes read and write commands
 * through it instead of returning hardcoded mock data.
 */

let documentApiAvailable: boolean | null = null

async function detectDocumentApiAvailability(): Promise<boolean> {
  try {
    const res = await fetch('/api/documents/ping', { signal: AbortSignal.timeout(500) })
    return res.ok
  } catch (error) {
    void error
    return false
  }
}

async function checkDocumentApi(): Promise<boolean> {
  if (documentApiAvailable === true) return true

  const available = await detectDocumentApiAvailability()
  documentApiAvailable = available
  console.info(`[mock-tauri] Document API available: ${documentApiAvailable}`)
  return available
}

interface DocumentApiGetRequest {
  body: Record<string, unknown>
  kind: 'all-content' | 'content' | 'entry' | 'list' | 'search'
}

interface DocumentApiPostRequest {
  body: Record<string, unknown>
  kind: 'delete' | 'rename' | 'rename-filename' | 'save'
}

type DocumentApiRequest = DocumentApiGetRequest | DocumentApiPostRequest

/** Tracks last document root path for commands that don't receive it as an argument. */
let lastDocumentRootPath: string | null = null

type PathQueryCommand =
  | 'read_file_entry'
  | 'read_document_source'
  | 'validate_document_source'
  | 'get_all_content'

function argText(args: Record<string, unknown>, key: string): string | null {
  const value = Reflect.get(args, key)
  return value ? String(value) : null
}

function commandArgs(args: Record<string, unknown>): Record<string, unknown> {
  const nestedArgs = Reflect.get(args, 'args')
  if (!nestedArgs || typeof nestedArgs !== 'object') return args
  return nestedArgs as Record<string, unknown>
}

function buildListRequest(args: Record<string, unknown>, reload: boolean): DocumentApiRequest | null {
  const payload = commandArgs(args)
  const path = argText(payload, 'path')
  if (!path) return null

  lastDocumentRootPath = path
  return { kind: 'list', body: { path, reload } }
}

function buildPathQueryRequest(cmd: PathQueryCommand, args: Record<string, unknown>): DocumentApiRequest | null {
  const payload = commandArgs(args)
  const path = argText(payload, 'path')
  if (!path) return null
  return { kind: pathQueryKind(cmd), body: { path } }
}

function buildRequiredPostRequest(
  kind: DocumentApiPostRequest['kind'],
  required: unknown,
  body: Record<string, unknown>,
): DocumentApiRequest | null {
  return required ? { kind, body } : null
}

function buildRequiredPathPostRequest(
  kind: DocumentApiPostRequest['kind'],
  args: Record<string, unknown>,
  body: Record<string, unknown>,
): DocumentApiRequest | null {
  return buildRequiredPostRequest(kind, args.path, body)
}

function buildSearchRequest(args: Record<string, unknown>): DocumentApiRequest | null {
  const payload = commandArgs(args)
  const query = argText(payload, 'query')
  const documentRootPath = argText(payload, 'documentRootPath') ?? lastDocumentRootPath
  if (!query || !documentRootPath) return null

  const mode = argText(payload, 'mode') ?? 'all'
  const body: Record<string, unknown> = { mode, query, document_root_path: documentRootPath }
  if (Reflect.get(payload, 'excludeFrontmatter') === true) body.exclude_frontmatter = true
  return { kind: 'search', body }
}

function isPathQueryCommand(cmd: string): cmd is PathQueryCommand {
  return cmd === 'read_file_entry'
    || cmd === 'read_document_source'
    || cmd === 'validate_document_source'
    || cmd === 'get_all_content'
}

function pathQueryKind(command: PathQueryCommand): DocumentApiGetRequest['kind'] {
  if (command === 'read_file_entry') return 'entry'
  if (command === 'get_all_content') return 'all-content'
  return 'content'
}

function buildPostRequest(cmd: string, args: Record<string, unknown>): DocumentApiRequest | null {
  const payload = commandArgs(args)
  if (cmd === 'save_document_source') {
    return buildRequiredPathPostRequest('save', payload, {
      content: payload.content,
      path: payload.path,
    })
  }
  if (cmd === "rename_document") {
    return buildRequiredPostRequest('rename', payload.old_path, {
      new_title: payload.new_title,
      old_path: payload.old_path,
      document_root_path: payload.document_root_path,
    })
  }
  if (cmd === "rename_document_filename") {
    return buildRequiredPostRequest('rename-filename', payload.old_path, {
      new_filename_stem: payload.new_filename_stem,
      old_path: payload.old_path,
      document_root_path: payload.document_root_path,
    })
  }
  if (cmd === "delete_document") return buildRequiredPathPostRequest('delete', payload, { path: payload.path })
  return null
}

function buildDocumentApiRequest(cmd: string, args?: Record<string, unknown>): DocumentApiRequest | null {
  if (!args) return null
  if (cmd === 'list_document_files') return buildListRequest(args, false)
  if (cmd === 'refresh_document_index') return buildListRequest(args, true)
  if (cmd === 'search_document_files') return buildSearchRequest(args)
  if (isPathQueryCommand(cmd)) return buildPathQueryRequest(cmd, args)
  return buildPostRequest(cmd, args)
}

function buildFetchOptions(request: { body: Record<string, unknown> }): RequestInit {
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request.body),
  }
}

async function fetchDocumentApiResponse(request: DocumentApiRequest) {
  const res = await fetchDocumentApiRequest(request)
  if (!res.ok) return undefined
  return res.json()
}

function isGetRequest(request: DocumentApiRequest): request is DocumentApiGetRequest {
  return request.kind === 'all-content'
    || request.kind === 'content'
    || request.kind === 'entry'
    || request.kind === 'list'
    || request.kind === 'search'
}

function fetchDocumentApiGetRequest(request: DocumentApiGetRequest): Promise<Response> {
  if (request.kind === 'all-content') {
    return fetch('/api/documents/all-content', buildFetchOptions(request))
  }
  if (request.kind === 'content') {
    return fetch('/api/documents/content', buildFetchOptions(request))
  }
  if (request.kind === 'entry') {
    return fetch('/api/documents/entry', buildFetchOptions(request))
  }
  if (request.kind === 'list') {
    return fetch('/api/documents/list', buildFetchOptions(request))
  }
  return fetch('/api/documents/search', buildFetchOptions(request))
}

function fetchDocumentApiPostRequest(request: DocumentApiPostRequest): Promise<Response> {
  if (request.kind === 'delete') return fetch('/api/documents/delete', buildFetchOptions(request))
  if (request.kind === 'rename') return fetch('/api/documents/rename', buildFetchOptions(request))
  if (request.kind === 'rename-filename') return fetch('/api/documents/rename-filename', buildFetchOptions(request))
  return fetch('/api/documents/save', buildFetchOptions(request))
}

function fetchDocumentApiRequest(request: DocumentApiRequest): Promise<Response> {
  return isGetRequest(request)
    ? fetchDocumentApiGetRequest(request)
    : fetchDocumentApiPostRequest(request)
}

export async function tryDocumentApi<T>(cmd: string, args?: Record<string, unknown>): Promise<T | undefined> {
  const request = buildDocumentApiRequest(cmd, args)
  if (!request) return undefined
  if (!await checkDocumentApi()) return undefined

  try {
    const data = await fetchDocumentApiResponse(request)
    if (data === undefined) return undefined
    if (cmd === 'read_document_source') return data.content as T
    if (cmd === 'validate_document_source') return (data.content === args?.content) as T
    return data as T
  } catch (err) {
    console.warn(`[mock-tauri] Document API call failed for ${cmd}, falling back to mock:`, err)
    return undefined
  }
}
