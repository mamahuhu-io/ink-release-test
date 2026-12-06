import { spawn } from 'node:child_process'
import { clearTimeout, setTimeout } from 'node:timers'
import process from "node:process";
import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as clientApi from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

const MCP_SERVER_DIR = path.dirname(fileURLToPath(import.meta.url))
let activeDocumentRoot
let attachedFolder
let configDir

before(async () => {
  activeDocumentRoot = await mkdtemp(path.join(os.tmpdir(), 'ink-mcp-active-'))
  attachedFolder = await mkdtemp(path.join(activeDocumentRoot, 'attached-'))
  configDir = await mkdtemp(path.join(os.tmpdir(), 'ink-mcp-config-'))
})

after(async () => {
  await Promise.all([activeDocumentRoot, attachedFolder, configDir].map(target => (
    rm(target, { recursive: true, force: true })
  )))
})

describe('stdio folder registration', () => {
  it('registers a folder without widening the same connection scope', async () => {
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: ['index.js'],
      cwd: MCP_SERVER_DIR,
      env: {
        ...process.env,
        INK_DOCUMENT_ROOT_PATH: activeDocumentRoot, INK_ALLOWED_ROOTS: JSON.stringify([activeDocumentRoot]), INK_WRITABLE_ROOTS: JSON.stringify([activeDocumentRoot]),
        WS_UI_PORT: '65534',
        XDG_CONFIG_HOME: configDir,
      },
      stderr: 'pipe',
    })
    const client = new clientApi.Client(
      { name: 'ink-folder-registration-test', version: '0.0.0' },
      { capabilities: {} },
    )

    try {
      await client.connect(transport)
      const attached = await client.callTool({
        name: 'register_folder',
        arguments: { path: attachedFolder, label: 'Attached Through MCP' },
      })
      const listed = await client.callTool({ name: 'list_document_roots', arguments: {} })
      const canonicalAttachedPath = await realpath(attachedFolder)

      assert.equal(JSON.parse(attached.content[0].text).path, canonicalAttachedPath)
      assert.deepEqual(
        JSON.parse(listed.content[0].text).documentRoots.map(root => root.path),
        [await realpath(activeDocumentRoot)],
      )
    } finally {
      await client.close()
    }
  })
})

describe('stdio process lifecycle', () => {
  it('advertises local document tool annotations for MCP clients', async () => {
    const { client, stderr } = await connectMcpClient()

    try {
      const toolsByName = await listMcpTools(client)
      assertToolsUseReadOnlyAnnotations(toolsByName, [
        'search_documents',
        'get_document_context',
        'list_document_roots',
        'get_document',
        'open_document',
        'highlight_editor',
        'refresh_documents',
      ])
      assertToolsUseWritableAnnotations(toolsByName, ['create_document', 'update_document', 'append_to_document'])
      const highlightTool = toolsByName.get('highlight_editor')
      assert.ok(highlightTool)
      assert.deepEqual(highlightTool.inputSchema.properties.element.enum, ['editor', 'tab', 'properties', 'documentlist'])
    } finally {
      await closeMcpClient(client, stderr)
    }
  })

  it('creates a note through the MCP create_document tool', async () => {
    const { client, stderr } = await connectMcpClient()
    const relativePath = 'note/mcp-tool-created.md'
    const absolutePath = path.join(activeDocumentRoot, relativePath)
    const content = `---
type: Note
---

# MCP Tool Created
`

    try {
      await rm(absolutePath, { force: true })
      const result = await client.callTool({
        name: 'create_document',
        arguments: { path: relativePath, content },
      })

      assert.equal(await readFile(absolutePath, 'utf-8'), content)
      assert.match(JSON.stringify(result.content), /mcp-tool-created\.md/)
    } finally {
      await rm(absolutePath, { force: true })
      await closeMcpClient(client, stderr)
    }
  })

  it('exposes update_document and append_to_document as writable, non-destructive tools', async () => {
    const { client, stderr } = await connectMcpClient()

    try {
      const toolsByName = await listMcpTools(client)
      assertWritableContentToolSchema(toolsByName, 'update_document')
      assertWritableContentToolSchema(toolsByName, 'append_to_document')
    } finally {
      await closeMcpClient(client, stderr)
    }
  })

  it('replaces a note through the MCP update_document tool', async () => {
    const { client, stderr } = await connectMcpClient()
    const relativePath = 'note/mcp-updated.md'
    const absolutePath = path.join(activeDocumentRoot, relativePath)
    const original = '# Original\n'
    const updated = '---\ntype: Note\n---\n\n# MCP Updated\n'

    try {
      await mkdir(path.dirname(absolutePath), { recursive: true })
      await writeFile(absolutePath, original, 'utf-8')

      const result = await client.callTool({
        name: 'update_document',
        arguments: {
          path: relativePath,
          content: updated,
          expectedMtime: toolTextJson(await client.callTool({
            name: 'get_document',
            arguments: { path: relativePath },
          })).mtimeMs,
        },
      })
      const payload = toolTextJson(result)

      assert.equal(await readFile(absolutePath, 'utf-8'), updated)
      assert.equal(payload.path, relativePath)
      assert.ok(payload.mtimeMs > 0)
    } finally {
      await rm(absolutePath, { force: true })
      await closeMcpClient(client, stderr)
    }
  })

  it('appends content through the MCP append_to_document tool', async () => {
    const { client, stderr } = await connectMcpClient()
    const relativePath = 'note/mcp-appended.md'
    const absolutePath = path.join(activeDocumentRoot, relativePath)
    const original = '# Original\n'

    try {
      await mkdir(path.dirname(absolutePath), { recursive: true })
      await writeFile(absolutePath, original, 'utf-8')

      await client.callTool({
        name: 'append_to_document',
        arguments: { path: relativePath, content: 'Appended line.\n' },
      })

      assert.equal(await readFile(absolutePath, 'utf-8'), `${original}Appended line.\n`)
    } finally {
      await rm(absolutePath, { force: true })
      await closeMcpClient(client, stderr)
    }
  })

  it('exits when the MCP client closes stdin', async () => {
    const child = spawn(process.execPath, ['index.js'], {
      cwd: MCP_SERVER_DIR,
      env: { ...process.env, INK_DOCUMENT_ROOT_PATH: activeDocumentRoot, INK_ALLOWED_ROOTS: JSON.stringify([activeDocumentRoot]), INK_WRITABLE_ROOTS: JSON.stringify([activeDocumentRoot]), WS_UI_PORT: '65534' },
      stdio: ['pipe', 'ignore', 'pipe'],
    })
    let stderr = ''
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', chunk => {
      stderr += chunk
    })

    await sleep(200)
    child.stdin.end()

    const exit = await waitForExit(child, 1_500)
    if (!exit) {
      child.kill()
      await waitForExit(child, 1_000)
      assert.fail(`MCP server stayed alive after stdin closed.\n${stderr}`)
    }

    assert.equal(exit.signal, null)
    assert.equal(exit.code, 0, stderr)
  })
})

async function connectMcpClient() {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['index.js'],
    cwd: MCP_SERVER_DIR,
    env: { ...process.env, INK_DOCUMENT_ROOT_PATH: activeDocumentRoot, INK_ALLOWED_ROOTS: JSON.stringify([activeDocumentRoot]), INK_WRITABLE_ROOTS: JSON.stringify([activeDocumentRoot]), WS_UI_PORT: '65534' },
    stderr: 'pipe',
  })
  const stderr = collectTransportStderr(transport)
  const client = new clientApi.Client(
    { name: 'ink-mcp-test-client', version: '0.0.0' },
    { capabilities: {} },
  )

  await client.connect(transport)
  return { client, stderr }
}

function collectTransportStderr(transport) {
  const chunks = []
  transport.stderr?.setEncoding('utf8')
  transport.stderr?.on('data', chunk => {
    chunks.push(chunk)
  })
  return () => chunks.join('')
}

function toolTextJson(result) {
  return JSON.parse(result.content[0].text)
}

async function listMcpTools(client) {
  const toolList = await client.listTools()
  return new Map(toolList.tools.map(tool => [tool.name, tool]))
}

function assertToolsUseReadOnlyAnnotations(toolsByName, names) {
  for (const name of names) {
    assertToolAnnotations(toolsByName, name, true)
  }
}

function assertToolsUseWritableAnnotations(toolsByName, names) {
  for (const name of names) {
    assertToolAnnotations(toolsByName, name, false)
  }
}

function assertToolAnnotations(toolsByName, name, readOnlyHint) {
  const tool = toolsByName.get(name)
  assert.ok(tool, `Missing MCP tool: ${name}`)
  assert.equal(tool.annotations?.readOnlyHint, readOnlyHint)
  assert.equal(tool.annotations?.destructiveHint, false)
  assert.equal(tool.annotations?.openWorldHint, false)
}

function assertWritableContentToolSchema(toolsByName, name) {
  assertToolAnnotations(toolsByName, name, false)
  const { inputSchema } = toolsByName.get(name)
  assert.ok(inputSchema?.properties?.path, `${name} must accept a path`)
  assert.ok(inputSchema?.properties?.content, `${name} must accept content`)
  assert.deepEqual(inputSchema?.required ?? [], ['path', 'content'])
}

async function closeMcpClient(client, stderr) {
  try {
    await client.close()
  } catch (error) {
    assert.fail(`Failed to close MCP test client: ${error.message}\n${stderr()}`)
  }
}


function waitForExit(child, timeoutMs) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      cleanup()
      resolve(null)
    }, timeoutMs)

    child.once('exit', onExit)

    function onExit(code, signal) {
      cleanup()
      resolve({ code, signal })
    }

    function cleanup() {
      clearTimeout(timer)
      child.off('exit', onExit)
    }
  })
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}
