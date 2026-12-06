import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

function rootList(value, name) {
  if (value === undefined || value === '') return []
  const roots = JSON.parse(value)
  if (!Array.isArray(roots) || roots.some(root => typeof root !== 'string')) {
    throw new Error(`${name} must be a JSON array of absolute paths`)
  }
  return roots
}

export function toolScopeFromEnvironment(env = process.env) {
  return {
    documentRootPath: env.INK_DOCUMENT_ROOT_PATH || '',
    allowedRoots: rootList(env.INK_ALLOWED_ROOTS, 'INK_ALLOWED_ROOTS'),
    writableRoots: rootList(env.INK_WRITABLE_ROOTS, 'INK_WRITABLE_ROOTS'),
  }
}

function canonicalRoot(value) {
  if (typeof value !== 'string' || !path.isAbsolute(value)) {
    throw new Error('Tool grants must be absolute paths')
  }
  const canonicalPath = fs.realpathSync(value)
  const kind = fs.statSync(canonicalPath).isDirectory() ? 'directory' : 'file'
  return Object.freeze({ path: canonicalPath, kind })
}

function inside(root, target) {
  if (root.path === target) return true
  if (root.kind !== 'directory') return false
  const relative = path.relative(root.path, target)
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)
}

function canonicalRoots(values = []) {
  const roots = new Map(values.map(value => {
    const root = canonicalRoot(value)
    return [root.path, root]
  }))
  return Object.freeze([...roots.values()])
}

function assertCovered(roots, target) {
  if (!roots.some(root => inside(root, target))) {
    throw new Error(`Path is outside the authorized tool scope: ${target}`)
  }
}

async function canonicalTarget(target, allowMissing) {
  try {
    return await fs.promises.realpath(target)
  } catch (error) {
    if (!allowMissing || error.code !== 'ENOENT') throw error
    const parent = path.dirname(target)
    if (parent === target) throw error
    return path.join(await canonicalTarget(parent, true), path.basename(target))
  }
}

function requestedRoots(roots, requested) {
  if (!requested) return roots
  const canonical = canonicalRoot(requested)
  const selected = roots.filter(root => root.path === canonical.path)
  if (selected.length === 0) throw new Error('Requested document root is not authorized')
  return selected
}

function candidatePath(root, requestedPath) {
  if (root.kind === 'directory') return path.resolve(root.path, requestedPath)
  return requestedPath === path.basename(root.path) ? root.path : null
}

async function canonicalCandidate(root, requestedPath, allowMissing) {
  const candidate = candidatePath(root, requestedPath)
  if (!candidate) return null
  const canonical = await canonicalTarget(candidate, allowMissing).catch(error => {
    if (error.code !== 'ENOENT') throw error
    return null
  })
  return canonical && inside(root, canonical) ? canonical : null
}

async function resolveRelativePath(roots, requestedPath, allowMissing) {
  const candidates = new Set()
  for (const root of roots) {
    const candidate = await canonicalCandidate(root, requestedPath, allowMissing)
    if (candidate) candidates.add(candidate)
  }
  if (candidates.size !== 1) throw new Error('Document path is missing or ambiguous; specify documentRootPath')
  return [...candidates][0]
}

function documentLocation(roots, absolutePath) {
  const root = roots.find(value => inside(value, absolutePath))
  return {
    absolutePath,
    documentRootPath: root.path,
    directoryPath: root.kind === 'directory' ? root.path : path.dirname(root.path),
    exactFile: root.kind === 'file',
  }
}

async function resolveOperation(scope, args, writable, allowMissing) {
  const requestedPath = typeof args.path === 'string' ? args.path : ''
  if (!requestedPath) throw new Error('Document path is required')
  const roots = requestedRoots(scope.allowedRoots, args.documentRootPath)
  const absolutePath = path.isAbsolute(requestedPath)
    ? await canonicalTarget(requestedPath, allowMissing)
    : await resolveRelativePath(roots, requestedPath, allowMissing)
  assertCovered(roots, absolutePath)
  if (writable) assertCovered(scope.writableRoots, absolutePath)
  return documentLocation(roots, absolutePath)
}

export function createDocumentToolScope(input = {}) {
  const allowedRoots = canonicalRoots(input.allowedRoots)
  const writableRoots = canonicalRoots(input.writableRoots)
  for (const root of writableRoots) assertCovered(allowedRoots, root.path)
  const scope = Object.freeze({ allowedRoots, writableRoots })
  return Object.freeze({
    roots: allowedRoots,
    writableRoots,
    read: (args = {}) => resolveOperation(scope, args, false, false),
    write: (args = {}) => resolveOperation(scope, args, true, true),
  })
}
