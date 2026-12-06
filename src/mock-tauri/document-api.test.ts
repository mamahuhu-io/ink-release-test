import { afterEach, describe, expect, it, vi } from 'vitest'

const originalFetch = globalThis.fetch

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function requestUrl(input: RequestInfo | URL) {
  return input instanceof Request ? input.url : String(input)
}

function requestBody(init?: RequestInit) {
  return JSON.parse(String(init?.body)) as Record<string, unknown>
}

function mockDocumentContentFetch(content: string) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = requestUrl(input)
    if (url === '/api/documents/ping') {
      return jsonResponse({ ok: true })
    }
    if (url === '/api/documents/content') {
      expect(requestBody(init)).toEqual({ path: '/fixture/alpha.md' })
      return jsonResponse({ content })
    }
    throw new Error(`Unexpected fetch: ${url}`)
  })
  globalThis.fetch = fetchMock as typeof fetch
  return fetchMock
}

describe('tryDocumentApi', () => {
  afterEach(() => {
    vi.resetModules()
    vi.restoreAllMocks()
    globalThis.fetch = originalFetch
  })

  it.each(['rename_note', 'rename_note_filename'])('rejects legacy native command without network access: %s', async (command) => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ok: true }))
    globalThis.fetch = fetchMock as typeof fetch
    const { tryDocumentApi } = await import('./document-api')
    await expect(tryDocumentApi(command, {
      args: { document_root_path: '/fixture', old_path: '/fixture/old.md', new_title: 'Fresh', new_filename_stem: 'fresh' },
    })).resolves.toBeUndefined()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    { listedRoot: '/fixture/root-a', explicitRoot: '/fixture/root-b', expectedRoot: '/fixture/root-b' },
    { listedRoot: '/fixture/root-a', explicitRoot: undefined, expectedRoot: '/fixture/root-a' },
    { listedRoot: undefined, explicitRoot: '/fixture/root-b', expectedRoot: '/fixture/root-b' },
  ])('searches $expectedRoot when listed=$listedRoot and explicit=$explicitRoot', async ({ listedRoot, explicitRoot, expectedRoot }) => {
    const results = [{ path: `${expectedRoot}/match.md`, title: 'Match' }]
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      switch (requestUrl(input)) {
        case '/api/documents/ping': return jsonResponse({ ok: true })
        case '/api/documents/list': return jsonResponse([])
        case '/api/documents/search': return jsonResponse(results)
        default: throw new Error(`Unexpected fetch: ${requestUrl(input)}`)
      }
    })
    globalThis.fetch = fetchMock as typeof fetch
    const { tryDocumentApi } = await import('./document-api')
    if (listedRoot) await tryDocumentApi('list_document_files', { path: listedRoot })

    await expect(tryDocumentApi('search_document_files', {
      args: { documentRootPath: explicitRoot, query: 'needle', mode: 'keyword', excludeFrontmatter: true },
    })).resolves.toEqual(results)
    expect(fetchMock).toHaveBeenLastCalledWith('/api/documents/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'keyword', query: 'needle', document_root_path: expectedRoot, exclude_frontmatter: true }),
    })
  })

  it.each([
    { query: 'needle' },
    { query: '', documentRootPath: '/fixture/root-b' },
  ])('does not send an incomplete search request: $query / $documentRootPath', async (args) => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock as typeof fetch
    const { tryDocumentApi } = await import('./document-api')

    await expect(tryDocumentApi('search_document_files', args)).resolves.toBeUndefined()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('retries document API discovery after an unavailable response', async () => {
    let documentApiOnline = false
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = requestUrl(input)
      if (url === '/api/documents/ping') {
        return jsonResponse({ ok: documentApiOnline }, documentApiOnline ? 200 : 503)
      }
      if (url === '/api/documents/list') {
        expect(requestBody(init)).toEqual({ path: '/fixture', reload: false })
        return jsonResponse([{ title: 'Alpha Project' }])
      }
      throw new Error(`Unexpected fetch: ${url}`)
    })
    globalThis.fetch = fetchMock as typeof fetch

    const { tryDocumentApi } = await import('./document-api')

    await expect(tryDocumentApi('list_document_files', { path: '/fixture' })).resolves.toBeUndefined()

    documentApiOnline = true

    await expect(tryDocumentApi('list_document_files', { path: '/fixture' })).resolves.toEqual([{ title: 'Alpha Project' }])
    expect(fetchMock.mock.calls.filter(([url]) => String(url) === '/api/documents/ping')).toHaveLength(2)
  })

  it('unwraps note content responses from the document API', async () => {
    const fetchMock = mockDocumentContentFetch('# Alpha Project')
    const { tryDocumentApi } = await import('./document-api')

    await expect(tryDocumentApi('read_document_source', { path: '/fixture/alpha.md' })).resolves.toBe('# Alpha Project')
    expect(fetchMock.mock.calls.filter(([url]) => String(url) === '/api/documents/ping')).toHaveLength(1)
  })

  it('validates cached note content through the document API', async () => {
    mockDocumentContentFetch('# Alpha Project')
    const { tryDocumentApi } = await import('./document-api')

    await expect(tryDocumentApi('validate_document_source', {
      path: '/fixture/alpha.md',
      content: '# Alpha Project',
    })).resolves.toBe(true)
    await expect(tryDocumentApi('validate_document_source', {
      path: '/fixture/alpha.md',
      content: '# Stale',
    })).resolves.toBe(false)
  })

  it.each([
    { command: "rename_document", endpoint: 'rename', input: { new_title: 'Fresh Title' } },
    { command: "rename_document_filename", endpoint: 'rename-filename', input: { new_filename_stem: 'fresh-title' } },
  ])('routes $command with only the document root field', async ({ command, endpoint, input: renameInput }) => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = requestUrl(input)
      if (url === '/api/documents/ping') {
        return jsonResponse({ ok: true })
      }
      if (url === `/api/documents/${endpoint}`) {
        expect(requestBody(init)).toEqual({
          old_path: '/fixture/untitled-note-123.md',
          ...renameInput,
          document_root_path: '/fixture',
        })
        return jsonResponse({ new_path: '/fixture/fresh-title.md', updated_files: 0 })
      }
      throw new Error(`Unexpected fetch: ${url}`)
    })
    globalThis.fetch = fetchMock as typeof fetch

    const { tryDocumentApi } = await import('./document-api')

    await expect(tryDocumentApi(command, {
      args: {
        old_path: '/fixture/untitled-note-123.md',
        ...renameInput,
        document_root_path: '/fixture',
      },
    })).resolves.toEqual({ new_path: '/fixture/fresh-title.md', updated_files: 0 })
  })
})
