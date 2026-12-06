import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const STORAGE_KEY = 'ink:ai-workspace-sessions:v1'

function createStorageMock() {
  const store = new Map<string, string>()
  let writesFail = false

  return {
    storage: {
      get length() {
        return store.size
      },
      clear: vi.fn(() => store.clear()),
      getItem: vi.fn((key: string) => store.get(key) ?? null),
      key: vi.fn((index: number) => Array.from(store.keys())[index] ?? null),
      removeItem: vi.fn((key: string) => {
        store.delete(key)
      }),
      setItem: vi.fn((key: string, value: string) => {
        if (writesFail) throw new Error('Quota exceeded')
        store.set(key, value)
      }),
    } as Storage,
    failWrites() {
      writesFail = true
    },
  }
}

describe('aiWorkspaceSessionStore', () => {
  let storageMock: ReturnType<typeof createStorageMock>

  beforeEach(() => {
    storageMock = createStorageMock()
    vi.stubGlobal('localStorage', storageMock.storage)
    vi.resetModules()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('hydrates workspace session messages after module reload', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      'chat-1': {
        messages: [
          {
            userMessage: 'Remember this',
            actions: [],
            response: 'Still here',
            id: 'message-1',
          },
        ],
        status: 'done',
      },
    }))

    const store = await import('./aiWorkspaceSessionStore')

    expect(store.aiWorkspaceSessionSnapshot('chat-1')).toEqual({
      messages: [
        expect.objectContaining({
          userMessage: 'Remember this',
          response: 'Still here',
        }),
      ],
      status: 'done',
    })
  })

  it('restores the persisted document scope instead of deriving it from navigation', async () => {
    const documentScope = { documentRootPath: '/first', allowedRoots: ['/first'], writableRoots: [] }
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      'scoped-chat': { messages: [], status: 'idle', documentScope },
    }))
    const store = await import('./aiWorkspaceSessionStore')
    expect(store.aiWorkspaceSessionSnapshot('scoped-chat')).toEqual({
      messages: [], status: 'idle', documentScope,
    })
  })

  it('copies and persists a scope once, and keeps it when forking a conversation', async () => {
    const store = await import('./aiWorkspaceSessionStore')
    const candidate = { documentRootPath: '/first', allowedRoots: ['/first'], writableRoots: [] }
    store.captureAiWorkspaceSessionDocumentScope('source', candidate)
    candidate.allowedRoots.push('/later')
    const other = { documentRootPath: '/other', allowedRoots: ['/other'], writableRoots: [] }
    expect(store.captureAiWorkspaceSessionDocumentScope('source', other)).toEqual({
      documentRootPath: '/first', allowedRoots: ['/first'], writableRoots: [],
    })
    store.cloneAiWorkspaceSessionUntilMessage('source', 'fork', 'missing')
    expect(store.captureAiWorkspaceSessionDocumentScope('fork', other)).toEqual({
      documentRootPath: '/first', allowedRoots: ['/first'], writableRoots: [],
    })
    vi.resetModules()
    const restored = await import('./aiWorkspaceSessionStore')
    expect(restored.captureAiWorkspaceSessionDocumentScope('fork', other)).toEqual({
      documentRootPath: '/first', allowedRoots: ['/first'], writableRoots: [],
    })
  })

  it.each([null, { allowedRoots: ['/other'], writableRoots: [] }, { documentRootPath: '/other', allowedRoots: [42], writableRoots: [] }, { documentRootPath: '/other', allowedRoots: [], writableRoots: [42] }, { documentRootPath: '/other', directoryRoots: ['/other'] }])(
    'rejects malformed stored scope without granting current navigation (%j)', async documentScope => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        chat: { messages: [], status: 'idle', documentScope },
      }))
      const store = await import('./aiWorkspaceSessionStore')
      expect(store.captureAiWorkspaceSessionDocumentScope('chat', {
        documentRootPath: '/current', allowedRoots: ['/current'], writableRoots: [],
      })).toEqual({ documentRootPath: '', allowedRoots: [], writableRoots: [] })
    },
  )

  it('starts a fresh scope after explicitly clearing the conversation', async () => {
    const store = await import('./aiWorkspaceSessionStore')
    store.captureAiWorkspaceSessionDocumentScope('chat', {
      documentRootPath: '/first', allowedRoots: ['/first'], writableRoots: [],
    })
    store.resetAiWorkspaceSession('chat')
    expect(store.captureAiWorkspaceSessionDocumentScope('chat', {
      documentRootPath: '/current', allowedRoots: ['/current'], writableRoots: [],
    })).toEqual({ documentRootPath: '/current', allowedRoots: ['/current'], writableRoots: [] })
  })

  it('restores interrupted stored sessions as idle completed history', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      'chat-1': {
        messages: [
          {
            userMessage: 'Halfway',
            actions: [],
            response: 'Partial',
            isStreaming: true,
            id: 'message-1',
          },
        ],
        status: 'thinking',
      },
    }))

    const store = await import('./aiWorkspaceSessionStore')

    expect(store.aiWorkspaceSessionSnapshot('chat-1')).toEqual({
      messages: [
        expect.objectContaining({
          userMessage: 'Halfway',
          response: 'Partial',
          isStreaming: false,
        }),
      ],
      status: 'idle',
    })
  })

  it('keeps in-memory session history when localStorage persistence fails', async () => {
    const store = await import('./aiWorkspaceSessionStore')
    storageMock.failWrites()

    store.setAiWorkspaceSessionMessages('chat-1', [
      {
        userMessage: 'Still available',
        actions: [],
        response: 'In memory',
        id: 'message-1',
      },
    ])

    expect(store.aiWorkspaceSessionSnapshot('chat-1').messages).toEqual([
      expect.objectContaining({
        userMessage: 'Still available',
        response: 'In memory',
      }),
    ])
  })
})
