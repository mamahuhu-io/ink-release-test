#!/usr/bin/env node
/** Ink document tools. Read and write grants are fixed when this server starts. */
import process from 'node:process'
import console from 'node:console'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js'
import WebSocket from 'ws'
import { setTimeout, clearTimeout, setImmediate } from 'node:timers'
import { createMcpToolService } from './tool-service.js'
import { registerFolder, cloneRepository } from './folder-registration.js'

const WS_UI_PORT = parseInt(process.env.WS_UI_PORT || '9711', 10)
const WS_UI_URL = `ws://localhost:${WS_UI_PORT}`
const LOCAL_READ_ONLY_TOOL_ANNOTATIONS = Object.freeze({
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
})
const LOCAL_CREATE_TOOL_ANNOTATIONS = Object.freeze({
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: false,
})
const LOCAL_UPDATE_TOOL_ANNOTATIONS = LOCAL_CREATE_TOOL_ANNOTATIONS
const LOCAL_OPEN_WORLD_CREATE_TOOL_ANNOTATIONS = Object.freeze({
  ...LOCAL_CREATE_TOOL_ANNOTATIONS,
  openWorldHint: true,
})

// Connect as a WebSocket CLIENT to the UI bridge (run by ws-bridge.js).
// The bridge relays messages to all other clients (the React frontend).
let uiSocket = null
let reconnectTimer = null
let shutdownStarted = false
const RECONNECT_INTERVAL_MS = 3000

function connectUiBridge() {
  if (shutdownStarted) return

  try {
    const ws = new WebSocket(WS_UI_URL)
    uiSocket = ws
    ws.on('open', () => {
      if (shutdownStarted) {
        closeUiSocket()
        return
      }
      console.error(`[mcp] Connected to UI bridge at ${WS_UI_URL}`)
    })
    ws.on('close', () => {
      if (uiSocket === ws) uiSocket = null
      scheduleUiReconnect()
    })
    ws.on('error', () => {
      // Silent — bridge may not be running yet, will retry
    })
  } catch {
    scheduleUiReconnect()
  }
}

function scheduleUiReconnect() {
  if (shutdownStarted) return

  clearUiReconnectTimer()
  reconnectTimer = setTimeout(connectUiBridge, RECONNECT_INTERVAL_MS)
  reconnectTimer.unref?.()
}

function clearUiReconnectTimer() {
  if (!reconnectTimer) return

  clearTimeout(reconnectTimer)
  reconnectTimer = null
}

function closeUiSocket() {
  const socket = uiSocket
  uiSocket = null
  if (!socket) return

  socket.removeAllListeners()
  socket.on('error', () => {})
  if (socket.readyState === WebSocket.CONNECTING) {
    socket.terminate?.()
    return
  }

  try {
    socket.close()
  } catch {
    // Ignore close races during process teardown.
  }
  socket.terminate?.()
}

function broadcastUiAction(action, payload) {
  if (!uiSocket || uiSocket.readyState !== WebSocket.OPEN) return
  uiSocket.send(JSON.stringify({ type: 'ui_action', action, ...payload }))
}

const toolService = createMcpToolService({ emitUiAction: broadcastUiAction, registerFolder, cloneRepository })

const TOOLS = [
  {
    name: 'search_documents',
    description: 'Full-text search across authorized documents by title or content. Returns matching paths, titles, and snippets.',
    annotations: LOCAL_READ_ONLY_TOOL_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        query: { type: 'string', description: 'Search query string' },
        limit: { type: 'number', description: 'Maximum number of results (default: 10)' },
      },
      required: ['query'],
    },
  },
  {
    name: 'get_document_context',
    description: 'Get authorized document context: document count, folders, recent documents, and directory AGENTS.md instructions. Exact-file grants do not read neighboring instructions.',
    annotations: LOCAL_READ_ONLY_TOOL_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        documentRootPath: { type: 'string', description: 'Optional authorized document root. Omit to inspect all read grants.' },
      },
    },
  },
  {
    name: 'list_document_roots',
    description: 'List the canonical file and directory read grants fixed for this tool session.',
    annotations: LOCAL_READ_ONLY_TOOL_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {},
    },
  },
  {
    name: 'register_folder',
    description: 'Add an already authorized folder to recent folders. This does not change tool permissions or the selected folder.',
    annotations: LOCAL_CREATE_TOOL_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        path: { type: 'string', description: 'Absolute path to an existing local folder.' },
        label: { type: 'string', description: 'Optional display label. Defaults to the folder name.' },
      },
      required: ['path'],
    },
  },
  {
    name: 'clone_repository',
    description: 'Clone a Git repository into an authorized writable directory and add it to recent folders. Existing destinations are rejected.',
    annotations: LOCAL_OPEN_WORLD_CREATE_TOOL_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        remoteUrl: { type: 'string', description: 'Git remote URL understood by the system Git client.' },
        destinationPath: { type: 'string', description: 'Absolute path for the new clone. It must not already exist.' },
        label: { type: 'string', description: 'Optional display label. Defaults to the destination folder name.' },
      },
      required: ['remoteUrl', 'destinationPath'],
    },
  },
  {
    name: 'get_document',
    description: 'Read a document with parsed YAML frontmatter, markdown content, and mtimeMs for conflict-guarded edits. Returns {path, frontmatter, content, mtimeMs}.',
    annotations: LOCAL_READ_ONLY_TOOL_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        path: { type: 'string', description: 'Relative path to the document (e.g. "project/my-project.md")' },
        documentRootPath: { type: 'string', description: 'Optional authorized document root to disambiguate relative paths.' },
      },
      required: ['path'],
    },
  },
  {
    name: 'create_document',
    description: 'Create a Markdown document within the writable grants without overwriting an existing file. Supplied content is preserved exactly; omitted content creates a heading without metadata.',
    annotations: LOCAL_CREATE_TOOL_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        path: { type: 'string', description: 'Relative path within the selected read grant, or an absolute authorized path. Must end in .md.' },
        content: { type: 'string', description: 'Full markdown document content, including YAML frontmatter when needed.' },
        title: { type: 'string', description: 'Optional title used only when content is omitted.' },
        documentRootPath: { type: 'string', description: 'Optional authorized document root to disambiguate relative paths.' },
      },
      required: ['path'],
    },
  },
  {
    name: 'update_document',
    description: 'Replace the full content (frontmatter + body) of an existing document. The document must already exist — use create_document for new documents. Optionally pass expectedMtime (the document mtimeMs returned by get_document) to fail-fast when the document changed between read and write.',
    annotations: LOCAL_UPDATE_TOOL_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        path: { type: 'string', description: 'Relative path within the selected read grant, or an absolute authorized path.' },
        content: { type: 'string', description: 'Full new markdown document content (frontmatter + body).' },
        expectedMtime: { type: 'number', description: 'Optional on-disk mtimeMs from get_document. When set, the update fails if the document has changed.' },
        documentRootPath: { type: 'string', description: 'Optional authorized document root to disambiguate relative paths.' },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'append_to_document',
    description: 'Append markdown to the end of an existing document body. Lower-risk than update_document for agents that only need to log or extend content. The document must already exist.',
    annotations: LOCAL_UPDATE_TOOL_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        path: { type: 'string', description: 'Relative path within the selected read grant, or an absolute authorized path.' },
        content: { type: 'string', description: 'Markdown to append after the existing body.' },
        documentRootPath: { type: 'string', description: 'Optional authorized document root to disambiguate relative paths.' },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'open_document',
    description: 'Open a document in the Ink UI as a new tab. Use after creating or editing a document so the user can see it.',
    annotations: LOCAL_READ_ONLY_TOOL_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        path: { type: 'string', description: 'Relative path to the document' },
        documentRootPath: { type: 'string', description: 'Optional authorized document root.' },
      },
      required: ['path'],
    },
  },
  {
    name: 'highlight_editor',
    description: 'Request a short visual highlight for an editor UI target. Only targets present in the current layout are visibly highlighted.',
    annotations: LOCAL_READ_ONLY_TOOL_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        element: { type: 'string', enum: ['editor', 'tab', 'properties', 'documentlist'], description: 'Which UI element to highlight' },
        path: { type: 'string', description: 'Optional document path to associate with the highlight' },
      },
      required: ['element'],
    },
  },
  {
    name: 'refresh_documents',
    description: 'Request a refresh of Ink file views after creating or modifying files.',
    annotations: LOCAL_READ_ONLY_TOOL_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        path: { type: 'string', description: 'Optional specific document path that changed' },
        documentRootPath: { type: 'string', description: 'Optional authorized document root.' },
      },
    },
  },
]

async function handleSearchDocuments(args) {
  const results = await toolService.searchDocuments(args)
  const text = results.length === 0
    ? 'No matching documents found.'
    : results.map(r => `**${r.title}** (${r.documentRootLabel} / ${r.path})\n${r.snippet}`).join('\n\n')
  return { content: [{ type: 'text', text }] }
}

async function handleDocumentContext(args = {}) {
  const ctx = await toolService.documentContext(args)
  return { content: [{ type: 'text', text: JSON.stringify(ctx, null, 2) }] }
}

async function handleListDocumentRoots() {
  return { content: [{ type: 'text', text: JSON.stringify(await toolService.listDocumentRoots(), null, 2) }] }
}

async function handleRegisterFolder(args = {}) {
  return { content: [{ type: 'text', text: JSON.stringify(await toolService.registerFolder(args), null, 2) }] }
}

async function handleCloneRepository(args = {}) {
  return { content: [{ type: 'text', text: JSON.stringify(await toolService.cloneRepository(args), null, 2) }] }
}

async function handleGetDocument(args) {
  const document = await toolService.readDocument(args)
  return { content: [{ type: 'text', text: JSON.stringify(document, null, 2) }] }
}

async function handleCreateDocument(args = {}) {
  const document = await toolService.createDocument(args)
  return {
    content: [{
      type: 'text',
      text: JSON.stringify(document, null, 2),
    }],
  }
}

async function handleUpdateDocument(args = {}) {
  const document = await toolService.updateDocument(args)
  return {
    content: [{
      type: 'text',
      text: JSON.stringify(document, null, 2),
    }],
  }
}

async function handleAppendToDocument(args = {}) {
  const document = await toolService.appendToDocument(args)
  return {
    content: [{
      type: 'text',
      text: JSON.stringify(document, null, 2),
    }],
  }
}

async function handleOpenDocument(args) {
  // Refresh documents first so the new/modified document appears in the document list,
  // then signal the UI to open it in a tab.
  const { targetPath } = await toolService.openDocumentAsTab(args)
  return { content: [{ type: 'text', text: `Opening ${targetPath} in Ink` }] }
}

async function handleHighlightEditor(args) {
  await toolService.highlightEditor(args)
  return { content: [{ type: 'text', text: `Highlighting ${args.element}` }] }
}

async function handleRefreshDocuments(args) {
  await toolService.refreshDocuments(args)
  return { content: [{ type: 'text', text: 'Document refresh triggered' }] }
}

const TOOL_HANDLERS = new Map([
  ['search_documents', handleSearchDocuments],
  ['get_document_context', handleDocumentContext],
  ['list_document_roots', handleListDocumentRoots],
  ['register_folder', handleRegisterFolder],
  ['clone_repository', handleCloneRepository],
  ['get_document', handleGetDocument],
  ['create_document', handleCreateDocument],
  ['update_document', handleUpdateDocument],
  ['append_to_document', handleAppendToDocument],
  ['open_document', handleOpenDocument],
  ['highlight_editor', handleHighlightEditor],
  ['refresh_documents', handleRefreshDocuments],
])

function callToolHandler(name, args) {
  const handler = TOOL_HANDLERS.get(name)
  if (!handler) throw new Error(`Unknown tool: ${name}`)
  return handler(args)
}

// --- Server setup ---

const server = new Server(
  { name: 'ink-mcp-server', version: '0.3.0' },
  { capabilities: { tools: {} } },
)

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: TOOLS,
}))

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params
  try {
    return await callToolHandler(name, args)
  } catch (error) {
    return {
      content: [{ type: 'text', text: `Error: ${error.message}` }],
      isError: true,
    }
  }
})

async function shutdown(exitCode = 0) {
  if (shutdownStarted) return

  shutdownStarted = true
  clearUiReconnectTimer()
  closeUiSocket()

  try {
    await server.close()
  } catch (error) {
    console.error(`[mcp] Error while closing server: ${error.message}`)
  }

  process.exitCode = exitCode
  setImmediate(() => process.exit(exitCode))
}

async function main() {
  const transport = new StdioServerTransport()
  server.onclose = () => {
    void shutdown(0)
  }
  process.stdin.once('end', () => {
    void shutdown(0)
  })
  process.stdin.once('close', () => {
    void shutdown(0)
  })
  process.once('SIGINT', () => {
    void shutdown(0)
  })
  process.once('SIGTERM', () => {
    void shutdown(0)
  })

  connectUiBridge()
  await server.connect(transport)
  console.error('Ink MCP server running (document grants fixed for this session)')
}

main().catch((error) => {
  console.error(error)
  void shutdown(1)
})
