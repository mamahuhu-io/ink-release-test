import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, rm, stat, writeFile } from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import process from 'node:process'
import { clearTimeout, setTimeout } from 'node:timers'
import test from 'node:test'
import { fileURLToPath, URL } from 'node:url'

const baseUrl = 'http://127.0.0.1:5173'
// Atomic mkdir claims these fixed test-only paths; existing paths are never reused or removed.
const directory = path.resolve(import.meta.dirname, '../.serve-demo-http-test')
const staticDirectory = path.resolve(import.meta.dirname, '../dist/.serve-demo-http-test')
const documentPath = path.join(directory, 'fixture.md')
const markdown = `---
aliases: [Alias]
Is A: Note
Belongs to: '[[Parent]]'
Related to: ['[[Peer]]']
Status: Active
Owner: Person
Cadence: Weekly
Created at: '2026-01-02'
Custom: '[[Custom target]]'
__proto__: '[[Prototype target]]'
constructor: '[[Constructor target]]'
---
# HTTP fixture

Body text.
`

function waitForServer(child) {
  return new Promise((resolve, reject) => {
    let errors = ''
    const timer = setTimeout(() => reject(new Error(`Demo server not ready: ${errors}`)), 10000)
    child.stderr.on('data', chunk => { errors += chunk })
    child.once('error', reject)
    child.once('exit', code => reject(new Error(`Demo server exited (${code}); port 5173 must be free: ${errors}`)))
    child.stdout.once('data', () => { clearTimeout(timer); resolve() })
    child.once('exit', () => clearTimeout(timer))
    child.once('error', () => clearTimeout(timer))
  })
}

async function stopServer(child) {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return
  const exited = once(child, 'exit')
  child.kill('SIGTERM')
  await exited
}

function request(endpoint, requestedPath) {
  const url = new URL(endpoint, baseUrl)
  if (requestedPath) url.searchParams.set('path', requestedPath)
  return new Promise((resolve, reject) => {
    const client = http.get({
      hostname: '127.0.0.1', port: 5173, path: url.pathname + url.search, timeout: 5000,
    }, res => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', chunk => { body += chunk })
      res.once('error', reject)
      res.once('end', () => resolve({
        status: res.statusCode, headers: new Map(Object.entries(res.headers)), json: () => JSON.parse(body),
      }))
    })
    client.once('timeout', () => client.destroy(new Error('Local demo request timed out')))
    client.once('error', reject)
  })
}

test('demo server preserves HTTP data and static behavior', async t => {
  await mkdir(directory)
  t.after(() => rm(directory, { recursive: true, force: true }))
  await mkdir(staticDirectory)
  t.after(() => rm(staticDirectory, { recursive: true, force: true }))
  await writeFile(documentPath, markdown)
  await writeFile(path.join(staticDirectory, 'fixture.json'), '{"fixture":true}')
  const child = spawn(process.execPath, [fileURLToPath(new URL('./serve-demo.mjs', import.meta.url))], {
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  t.after(() => stopServer(child))
  await waitForServer(child)

  await t.test('ping and unknown API paths retain status codes', async () => {
    assert.deepEqual(await (await request('/api/documents/ping')).json(), { ok: true })
    assert.equal((await request('/api/documents/unknown')).status, 404)
  })

  await t.test('list retains document fields, values and JSON order', async () => {
    const response = await request('/api/documents/list', directory)
    assert.equal(response.status, 200)
    const [entry] = await response.json()
    assert.deepEqual(Object.keys(entry), [
      'path', 'filename', 'title', 'isA', 'aliases', 'belongsTo', 'relatedTo',
      'status', 'owner', 'cadence', 'modifiedAt', 'createdAt', 'fileSize', 'snippet', 'relationships',
    ])
    const fileStat = await stat(documentPath)
    assert.deepEqual({ ...entry, relationships: null }, {
      path: documentPath, filename: 'fixture.md', title: 'HTTP fixture', isA: 'Note',
      aliases: ['Alias'], belongsTo: ['[[Parent]]'], relatedTo: ['[[Peer]]'],
      status: 'Active', owner: 'Person', cadence: 'Weekly', modifiedAt: fileStat.mtimeMs,
      createdAt: Date.parse('2026-01-02'), fileSize: fileStat.size, snippet: 'Body text.', relationships: null,
    })
    assert.deepEqual(entry.relationships.Custom, ['[[Custom target]]'])
  })

  await t.test('relationships preserve prototype-sensitive keys as own JSON data', async () => {
    const [entry] = await (await request('/api/documents/list', directory)).json()
    assert.equal(Object.hasOwn(entry.relationships, '__proto__'), true)
    assert.deepEqual(entry.relationships.__proto__, ['[[Prototype target]]'])
    assert.deepEqual(entry.relationships.constructor, ['[[Constructor target]]'])
  })

  await t.test('content and all-content preserve complete Markdown', async () => {
    assert.deepEqual(await (await request('/api/documents/content', documentPath)).json(), { content: markdown })
    assert.deepEqual(await (await request('/api/documents/all-content', directory)).json(), {
      [documentPath]: markdown,
    })
  })

  await t.test('missing paths and lexical paths outside the repository are rejected', async () => {
    for (const endpoint of ['/api/documents/list', '/api/documents/content', '/api/documents/all-content']) {
      assert.equal((await request(endpoint)).status, 400)
      const response = await request(endpoint, fileURLToPath(new URL('../../', import.meta.url)))
      assert.equal(response.status, 400)
      assert.deepEqual(await response.json(), { error: 'bad path' })
    }
  })

  await t.test('static JSON has its existing MIME type and payload', async () => {
    const response = await request(`/${path.basename(staticDirectory)}/fixture.json`)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('content-type'), 'application/json')
    assert.deepEqual(await response.json(), { fixture: true })
  })
})
