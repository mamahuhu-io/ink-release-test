import process from "node:process";
import { constants } from 'node:fs'
import * as fs from 'node:fs/promises'
import childProcess from 'node:child_process'
import path from 'node:path'
import * as locationPaths from './config-paths.js'

import * as locationLock from './document-location-lock.js'

export async function registerFolder(args = {}, options = {}) {
  let documentRootPath = requiredAbsolutePath(args.path, 'path')
  await assertDirectory(documentRootPath)
  documentRootPath = await fs.realpath(documentRootPath)
  return updateRegistry(documentRootPath, args.label, registryPaths(options))
}

export async function cloneRepository(args = {}, options = {}) {
  const remoteUrl = requiredString(args.remoteUrl, 'remoteUrl')
  const destinationPath = requiredAbsolutePath(args.destinationPath, 'destinationPath')
  const cloneRepository = options.cloneRepository ?? cloneWithSystemGit
  await assertCloneDestinationAvailable(destinationPath)
  await fs.mkdir(path.dirname(destinationPath), { recursive: true })
  const temporaryPath = await fs.mkdtemp(path.join(
    path.dirname(destinationPath),
    `.${path.basename(destinationPath)}.ink-clone-`,
  ))
  await cloneRepository(remoteUrl, temporaryPath)
    .then(() => fs.rename(temporaryPath, destinationPath))
    .catch(async error => {
      await fs.rm(temporaryPath, { recursive: true, force: true })
      throw error
    })
  return updateRegistry(await fs.realpath(destinationPath), args.label, registryPaths(options))
}

function registryPaths(options) {
  if (options.configPath) return { readPath: options.configPath, writePath: options.configPath }
  return { readPath: locationPaths.documentLocationsPath(), writePath: locationPaths.preferredDocumentLocationsPath() }
}

async function updateRegistry(documentRootPath, requestedLabel, { readPath, writePath }) {
  return locationLock.withDocumentLocationLock(writePath, async () => {
    const source = await fs.access(writePath).then(() => writePath, error => {
      if (error.code === 'ENOENT') return readPath
      throw error
    })
    const registry = await readRegistry(source)
    const existing = registry.recent_folders.find(entry => normalizedPath(entry.path) === normalizedPath(documentRootPath))
    if (existing) return existing

    const entry = {
      label: requiredString(requestedLabel, 'label', path.basename(documentRootPath) || documentRootPath),
      path: documentRootPath,
    }
    await writeRegistry(writePath, { ...registry, recent_folders: [...registry.recent_folders, entry] })
    return entry
  })
}

async function readRegistry(configPath) {
  return fs.readFile(configPath, 'utf-8')
    .then(content => validateDocumentLocations(JSON.parse(content)))
    .catch(error => {
      if (error.code === 'ENOENT') return { recent_folders: [], selected_root: null }
      throw new Error(`Could not read Ink document locations: ${error.message}`)
    })
}

function assertFields(value, allowed) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Invalid document locations object')
  }
  if (Object.keys(value).some(key => !allowed.includes(key))) {
    throw new Error('Unknown document locations field')
  }
}

function optionalString(value) {
  return value == null || typeof value === 'string'
}

function validateRecentFolder(folder) {
  assertFields(folder, ['path', 'label', 'shortLabel', 'color', 'icon'])
  if (typeof folder.path !== 'string' || typeof folder.label !== 'string') {
    throw new Error('Document locations require a string path and label')
  }
  if (![folder.shortLabel, folder.color, folder.icon].every(optionalString)) {
    throw new Error('Invalid document locations presentation metadata')
  }
}

function validateDocumentLocations(value) {
  assertFields(value, ['recent_folders', 'selected_root'])
  if (!Array.isArray(value.recent_folders) || !optionalString(value.selected_root)) {
    throw new Error('Invalid document locations format')
  }
  value.recent_folders.forEach(validateRecentFolder)
  return { recent_folders: value.recent_folders, selected_root: value.selected_root ?? null }
}

async function writeRegistry(configPath, registry) {
  await fs.mkdir(path.dirname(configPath), { recursive: true })
  const temporaryPath = `${configPath}.${process.pid}.tmp`
  await fs.writeFile(temporaryPath, `${JSON.stringify(registry, null, 2)}\n`, { encoding: 'utf-8', mode: 0o600 })
  await fs.rename(temporaryPath, configPath)
}

function normalizedPath(value) {
  return path.resolve(value)
}

async function assertDirectory(documentRootPath) {
  try {
    const info = await fs.stat(documentRootPath)
    if (!info.isDirectory()) throw new Error('not a directory')
    await fs.access(documentRootPath, constants.R_OK)
  } catch (error) {
    throw new Error(`Folder is not an accessible directory: ${error.message}`)
  }
}

async function assertCloneDestinationAvailable(destinationPath) {
  await fs.lstat(destinationPath).then(
    () => { throw new Error(`Clone destination already exists: ${destinationPath}`) },
    error => { if (error.code !== 'ENOENT') throw error },
  )
}

function cloneWithSystemGit(remoteUrl, destinationPath) {
  return new Promise((resolve, reject) => {
    const child = childProcess.spawn('git', ['clone', '--', remoteUrl, destinationPath], {
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', SSH_ASKPASS_REQUIRE: 'never' },
      stdio: ['ignore', 'ignore', 'pipe'],
      windowsHide: true,
    })
    let stderr = ''
    child.stderr.setEncoding('utf-8')
    child.stderr.on('data', chunk => { stderr += chunk })
    child.once('error', error => reject(new Error(`Could not start git clone: ${error.message}`)))
    child.once('close', code => {
      if (code === 0) resolve()
      else reject(new Error(`Git clone failed: ${stderr.trim() || `exit code ${code}`}`))
    })
  })
}

function requiredAbsolutePath(value, name) {
  const candidate = requiredString(value, name)
  if (!path.isAbsolute(candidate)) throw new Error(`${name} must be an absolute path`)
  return path.resolve(candidate)
}

function requiredString(value, name, fallback = '') {
  const candidate = typeof value === 'string' ? value.trim() : ''
  if (candidate) return candidate
  if (fallback) return fallback
  throw new Error(`${name} is required`)
}
