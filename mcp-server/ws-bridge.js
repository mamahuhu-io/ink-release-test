#!/usr/bin/env node
/**
 * WebSocket bridge for Ink MCP tools.
 *
 * Exposes document operations over WebSocket so the Ink app frontend
 * can invoke MCP tools in real-time without going through stdio.
 *
 * Port 9710: Tool bridge — Claude/AI clients call document tools here.
 * Port 9711: UI bridge — Frontend listens for UI action broadcasts.
 *
 * Usage:
 *   INK_ALLOWED_ROOTS='["/documents"]' INK_WRITABLE_ROOTS='["/documents"]' WS_PORT=9710 WS_UI_PORT=9711 node ws-bridge.js
 *
 * Protocol (tool bridge):
 *   Client sends:  { "id": "req-1", "tool": "search_documents", "args": { "query": "test" } }
 *   Server sends:  { "id": "req-1", "result": { ... } }
 *   On error:      { "id": "req-1", "error": "message" }
 *
 * Protocol (UI bridge):
 *   Server broadcasts: { "type": "ui_action", "action": "open_document", "path": "..." }
 */
import process from 'node:process'
import console from 'node:console'
import { createServer } from 'node:http'
import { WebSocketServer } from 'ws'
import { createMcpToolService } from './tool-service.js'
import { registerFolder, cloneRepository } from './folder-registration.js'

const WS_PORT = parseInt(process.env.WS_PORT || '9710', 10)
const WS_UI_PORT = parseInt(process.env.WS_UI_PORT || '9711', 10)
const LOOPBACK_HOST = 'localhost'
const TRUSTED_UI_ORIGINS = new Set([
  'tauri://localhost',
  'http://tauri.localhost',
  'https://tauri.localhost',
])

/** @type {WebSocketServer | null} */
let uiBridge = null
const UNKNOWN_TOOL = Symbol('unknown tool')

function broadcastUiAction(action, payload) {
  if (!uiBridge) return
  const msg = JSON.stringify({ type: 'ui_action', action, ...payload })
  for (const client of uiBridge.clients) {
    if (client.readyState === 1) client.send(msg)
  }
}

const toolService = createMcpToolService({ emitUiAction: broadcastUiAction, registerFolder, cloneRepository })

async function readDocumentTool(args) {
  return toolService.readDocument(args)
}

async function uiOpenNoteTool(args) {
  await toolService.openDocumentInEditor(args)
  return { ok: true }
}

async function uiOpenTabTool(args) {
  await toolService.openDocumentAsTab(args)
  return { ok: true }
}

async function createDocumentTool(args = {}) {
  return { ok: true, ...(await toolService.createDocument(args)) }
}

async function updateDocumentTool(args = {}) {
  return { ok: true, ...(await toolService.updateDocument(args)) }
}

async function appendToDocumentTool(args = {}) {
  return { ok: true, ...(await toolService.appendToDocument(args)) }
}

async function highlightTool(args) {
  await toolService.highlightEditor(args)
  return { ok: true }
}

async function refreshDocumentsTool(args) {
  await toolService.refreshDocuments(args)
  return { ok: true }
}

function searchDocumentsTool(args) {
  return toolService.searchDocuments(args)
}

function documentContextTool(args) {
  return toolService.documentContext(args)
}

function listDocumentRootsTool() {
  return toolService.listDocumentRoots()
}

function registerFolderTool(args) {
  return toolService.registerFolder(args)
}

function cloneRepositoryTool(args) {
  return toolService.cloneRepository(args)
}

const TOOL_EXECUTORS = [
  ['get_document', readDocumentTool],
  ['create_document', createDocumentTool],
  ['update_document', updateDocumentTool],
  ['append_to_document', appendToDocumentTool],
  ['search_documents', searchDocumentsTool],
  ['get_document_context', documentContextTool],
  ['list_document_roots', listDocumentRootsTool],
  ['register_folder', registerFolderTool],
  ['clone_repository', cloneRepositoryTool],
  ['ui_open_document', uiOpenNoteTool],
  ['ui_open_document_tab', uiOpenTabTool],
  ['ui_highlight', highlightTool],
  ['highlight_editor', highlightTool],
  ['refresh_documents', refreshDocumentsTool],
]

function callToolHandler(tool, args) {
  const match = TOOL_EXECUTORS.find(([name]) => name === tool)
  if (!match) return UNKNOWN_TOOL
  return match[1](args)
}

async function handleMessage(data) {
  const msg = JSON.parse(data)
  const { id, tool, args } = msg

  try {
    const result = await callToolHandler(tool, args || {})
    if (result === UNKNOWN_TOOL) {
      return { id, error: `Unknown tool: ${tool}` }
    }
    return { id, result }
  } catch (err) {
    return { id, error: err.message }
  }
}

export function isLoopbackAddress(remoteAddress) {
  return remoteAddress === '127.0.0.1'
    || remoteAddress === '::1'
    || remoteAddress === '::ffff:127.0.0.1'
}

export function isTrustedUiOrigin(origin) {
  if (!origin) return true
  if (TRUSTED_UI_ORIGINS.has(origin)) return true
  return /^http:\/\/(?:localhost|127\.0\.0\.1):\d+$/u.test(origin)
}

export function evaluateBridgeRequest({ bridgeType, origin, remoteAddress }) {
  if (!isLoopbackAddress(remoteAddress)) {
    return { ok: false, reason: 'non-local client' }
  }

  if (bridgeType === 'tool' && origin) {
    return { ok: false, reason: 'browser origins are not allowed on the tool bridge' }
  }

  if (bridgeType === 'ui' && !isTrustedUiOrigin(origin)) {
    return { ok: false, reason: 'untrusted UI origin' }
  }

  return { ok: true, reason: null }
}

function verifyBridgeRequest(bridgeType) {
  return (info, done) => {
    const verdict = evaluateBridgeRequest({
      bridgeType,
      origin: info.origin,
      remoteAddress: info.req.socket.remoteAddress,
    })

    if (!verdict.ok) {
      console.error(`[ws-bridge] Rejected ${bridgeType} bridge client: ${verdict.reason}`)
      done(false, 403, 'Forbidden')
      return
    }

    done(true)
  }
}

/**
 * Attempt to start the UI bridge WebSocket server.
 * Returns a Promise that resolves to the WebSocketServer or null if the port
 * is unavailable (e.g. another Ink instance owns it).
 */
export function startUiBridge(port = WS_UI_PORT) {
  return new Promise((resolve) => {
    const httpServer = createServer()

    httpServer.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.error(`[ws-bridge] UI bridge port ${port} already in use, disabling bridge`)
      } else {
        console.error(`[ws-bridge] UI bridge error: ${err.message}`)
      }
      resolve(null)
    })

    httpServer.listen(port, LOOPBACK_HOST, () => {
      const wss = new WebSocketServer({
        server: httpServer,
        verifyClient: verifyBridgeRequest('ui'),
      })
      wss.on('connection', (ws) => {
        console.error(`[ws-bridge] UI client connected on port ${port}`)
        // Relay: when a client sends a message, broadcast to all OTHER clients.
        // This allows the MCP stdio server (connected as a client) to reach the frontend.
        ws.on('message', (raw) => {
          for (const client of wss.clients) {
            if (client !== ws && client.readyState === 1) client.send(raw.toString())
          }
        })
      })
      uiBridge = wss
      console.error(`[ws-bridge] UI bridge listening on ws://localhost:${port}`)
      resolve(wss)
    })
  })
}

export function startBridge(port = WS_PORT) {
  const currentDocumentRoots = toolService.activeDocumentRoots()
  const wss = new WebSocketServer({
    port,
    host: LOOPBACK_HOST,
    verifyClient: verifyBridgeRequest('tool'),
  })

  wss.on('connection', (ws) => {
    console.error(`[ws-bridge] Client connected (document roots: ${currentDocumentRoots.join(', ')})`)

    ws.on('message', async (raw) => {
      try {
        const response = await handleMessage(raw.toString())
        ws.send(JSON.stringify(response))
      } catch (err) {
        ws.send(JSON.stringify({ error: `Parse error: ${err.message}` }))
      }
    })

    ws.on('close', () => console.error('[ws-bridge] Client disconnected'))
  })

  console.error(`[ws-bridge] Listening on ws://${LOOPBACK_HOST}:${port}`)
  return wss
}

// Run directly if invoked as main module
const isMain = process.argv[1]?.endsWith('ws-bridge.js')
if (isMain) {
  try {
    toolService.activeDocumentRoots()
    startUiBridge().then(() => startBridge())
  } catch (err) {
    console.error(`[ws-bridge] ${err.message}`)
    process.exit(1)
  }
}
