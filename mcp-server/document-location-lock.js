import * as fs from 'node:fs/promises'
import path from 'node:path'
import * as timers from 'node:timers/promises'
import * as crypto from 'node:crypto'
import process from 'node:process'

function tryAcquire(stagedPath, lockPath) {
  return fs.rename(stagedPath, lockPath).then(() => true, error => {
    if (['EEXIST', 'ENOTEMPTY', 'EPERM'].includes(error.code)) return false
    throw error
  })
}

function ownerExited(name) {
  const match = /^owner-([1-9][0-9]*)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u.exec(name)
  if (!match) return false
  return Promise.resolve().then(() => process.kill(Number(match[1]), 0))
    .then(() => false, error => error.code === 'ESRCH')
}

async function recoverExitedOwner(lockPath) {
  const entries = await fs.readdir(lockPath).catch(() => [])
  if (entries.length > 1) return
  if (entries.length === 1) {
    if (!await ownerExited(entries[0])) return
    await fs.unlink(path.join(lockPath, entries[0])).catch(() => {})
  }
  // rmdir can remove only an empty directory, never a newly published owner.
  await fs.rmdir(lockPath).catch(() => {})
}

async function acquire(stagedPath, lockPath) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (await tryAcquire(stagedPath, lockPath)) return
    await recoverExitedOwner(lockPath)
    await timers.setTimeout(25)
  }
  throw new Error('DOCUMENT_LOCATIONS_BUSY')
}

export async function withDocumentLocationLock(configPath, operation) {
  await fs.mkdir(path.dirname(configPath), { recursive: true })
  const lockPath = `${configPath}.lock`
  const stagedPath = await fs.mkdtemp(`${configPath}.lock-`)
  const owner = `owner-${process.pid}-${crypto.randomUUID()}`
  return fs.writeFile(path.join(stagedPath, owner), '')
    .then(() => acquire(stagedPath, lockPath))
    .then(() => Promise.resolve().then(operation).finally(async () => {
      await fs.unlink(path.join(lockPath, owner))
      await fs.rmdir(lockPath).catch(() => {})
    }))
    .finally(() => fs.rm(stagedPath, { recursive: true, force: true }))
}
