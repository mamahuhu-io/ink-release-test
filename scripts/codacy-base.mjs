import { execFileSync, spawnSync } from 'node:child_process'
import process from 'node:process'

function gitOptions(root) {
  const environment = { ...process.env }
  delete environment.GIT_DIR
  delete environment.GIT_WORK_TREE
  delete environment.GIT_INDEX_FILE
  return { cwd: root, encoding: 'utf8', env: environment }
}

export function codacyBase(root, requestedBase) {
  const options = gitOptions(root)
  if (!requestedBase) {
    const upstream = spawnSync('git', ['rev-parse', '--symbolic-full-name', '@{upstream}'], options)
    if (upstream.status !== 0) throw new Error('Codacy base is unavailable; configure an upstream or provide CODACY_BASE_REF')
    requestedBase = upstream.stdout.trim()
  }
  if (requestedBase === 'EMPTY') return 'EMPTY'
  const verified = spawnSync('git', ['rev-parse', '--verify', '--end-of-options', `${requestedBase}^{commit}`], options)
  if (verified.status !== 0) throw new Error('Codacy base is unavailable; fetch the actual upstream or provide a verified CODACY_BASE_REF')
  return verified.stdout.trim()
}

/** Compare the complete task; EMPTY is reserved for explicit first-build scans. */
export function codacyDiff(root, requestedBase) {
  const options = gitOptions(root)
  const base = codacyBase(root, requestedBase)
  const range = base === 'EMPTY'
    ? [execFileSync('git', ['hash-object', '-t', 'tree', '--stdin'], { ...options, input: '' }).trim(), 'HEAD']
    : [`${base}...HEAD`]
  return execFileSync('git', ['diff', '--unified=0', ...range], { ...options, maxBuffer: 20 * 1024 * 1024 })
}
