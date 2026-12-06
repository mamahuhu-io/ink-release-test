import test from 'node:test'
import assert from 'node:assert/strict'
import * as fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import * as childProcess from 'node:child_process'
import process from 'node:process'
import * as url from 'node:url'
import * as locking from './document-location-lock.js'

async function fixture(context) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ink-location-lock-'))
  context.after(() => fs.rm(root, { recursive: true, force: true }))
  return { root, configPath: path.join(root, 'document-locations.json') }
}

test('a failed operation releases its lock without replacing data', async context => {
  const { configPath } = await fixture(context)
  await fs.writeFile(configPath, 'original')
  await assert.rejects(locking.withDocumentLocationLock(configPath, () => {
    throw new Error('operation failed')
  }), /operation failed/)
  assert.equal(await locking.withDocumentLocationLock(configPath, () => fs.readFile(configPath, 'utf8')), 'original')
})

test('an unrecognized occupied lock is never stolen or reported as a successful write', async context => {
  const { configPath } = await fixture(context)
  await fs.mkdir(`${configPath}.lock`)
  await fs.writeFile(path.join(`${configPath}.lock`, 'unknown-owner'), '')
  let called = false
  await assert.rejects(locking.withDocumentLocationLock(configPath, () => { called = true }), /DOCUMENT_LOCATIONS_BUSY/)
  assert.equal(called, false)
  assert.equal((await fs.stat(`${configPath}.lock`)).isDirectory(), true)
})

test('a lock left by a terminated writer is recoverable without changing registry data', async context => {
  const { configPath } = await fixture(context)
  await fs.writeFile(configPath, 'original')
  const source = [
    'import * as locking from ', JSON.stringify(new url.URL('./document-location-lock.js', import.meta.url).href),
    "; await locking.withDocumentLocationLock(process.argv[1], async () => { console.log('locked'); await new Promise(resolve => process.stdin.once('data', resolve)); });",
  ].join('')
  const child = childProcess.spawn(process.execPath, ['--input-type=module', '-e', source, configPath], { stdio: 'pipe' })
  context.after(() => { if (child.exitCode === null) child.kill() })
  await new Promise((resolve, reject) => {
    child.once('error', reject)
    child.stdout.once('data', resolve)
  })
  const exited = new Promise(resolve => child.once('exit', resolve))
  child.kill('SIGKILL')
  await exited
  assert.equal(await locking.withDocumentLocationLock(configPath, () => fs.readFile(configPath, 'utf8')), 'original')
})

function attachInProcess(folder, configPath) {
  const source = `import { registerFolder } from ${JSON.stringify(new url.URL('./folder-registration.js', import.meta.url).href)}; await registerFolder({ path: process.argv[1] }, { configPath: process.argv[2] });`
  return new Promise((resolve, reject) => {
    const child = childProcess.spawn(process.execPath, ['--input-type=module', '-e', source, folder, configPath], { stdio: 'pipe' })
    let errors = ''
    child.stderr.on('data', chunk => { errors += chunk.toString() })
    child.on('error', reject)
    child.on('close', code => code === 0 ? resolve() : reject(new Error(errors)))
  })
}

test('independent MCP processes retain every concurrently attached folder', async context => {
  const { root, configPath } = await fixture(context)
  const folders = ['one', 'two', 'three', 'four'].map(name => path.join(root, name))
  await Promise.all(folders.map(folder => fs.mkdir(folder)))
  await Promise.all(folders.map(folder => attachInProcess(folder, configPath)))
  const stored = JSON.parse(await fs.readFile(configPath, 'utf8'))
  const canonical = await Promise.all(folders.map(folder => fs.realpath(folder)))
  assert.deepEqual(stored.recent_folders.map(folder => folder.path).sort(), canonical.sort())
  assert.equal(stored.selected_root, null)
})
