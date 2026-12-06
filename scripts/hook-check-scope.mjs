import process from 'node:process'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPORT_ROOT = /^internal\/(?:audits|qa)\//u
const STATIC_REVIEW_FILE = /\.(?:md|sarif|log|txt|csv|png|jpe?g|webp)$/u
const REPORT_JSON_NAMES = ['evidence', 'manifest', 'measurements', 'verification', 'report', 'coverage-summary']
const VALIDATION_INPUT = /^(?:\.husky\/|\.chunk\/|\.circleci\/|\.github\/workflows\/|\.codacy\/|scripts\/|(?:eslint|vite|vitest|playwright)\.)/u

function abnormalPath(path) {
  return !path || path.startsWith('/') || path.includes('\\') || hasControlCharacters(path)
    || path.split('/').some(part => part === '.' || part === '..' || part === '')
}

function hasControlCharacters(path) {
  return Array.from(path).some(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)
}

function isReviewArtifact(path) {
  if (!REPORT_ROOT.test(path)) return false
  if (STATIC_REVIEW_FILE.test(path)) return true
  return isJsonReport(path.split('/').at(-1))
}

function isJsonReport(filename) {
  if (!filename.endsWith('.json')) return false
  const stem = filename.slice(0, -5)
  return REPORT_JSON_NAMES.some(name => stem === name || stem.endsWith(`-${name}`))
}

function requiresRustChecks(path) {
  return path.startsWith('src-tauri/') || /^Cargo(?:\.|\/)/u.test(path)
    || VALIDATION_INPUT.test(path) || path.startsWith('internal/') || path.endsWith('.rs')
}

function isProtectedInput(path) {
  return VALIDATION_INPUT.test(path) || /^(?:src|src-tauri|tests|mcp-server)\//u.test(path)
    || /^Cargo(?:\.|\/)/u.test(path)
}

function isDocumentation(path) {
  if (isProtectedInput(path)) return false
  return path.endsWith('.md') || isReviewArtifact(path)
}

export function classifyChanges(paths, missingBase = false) {
  const scope = { app: false, rust: false, site: false }
  if (missingBase) return { app: true, rust: true, site: true }
  if (paths.some(abnormalPath)) return { ...scope, app: true, rust: true }
  for (const path of paths) {
    if (path.startsWith('site/')) {
      scope.site = true
      continue
    }
    if (isDocumentation(path)) continue
    scope.app = true
    scope.rust ||= requiresRustChecks(path)
  }
  return scope
}

export function parseChangedPaths(input) {
  if (!input) return []
  if (!input.endsWith('\0')) throw new Error('Changed paths must be NUL delimited')
  return input.slice(0, -1).split('\0')
}

async function main() {
  const option = process.argv[2]
  if (option !== undefined && option !== '--full') throw new Error('Unsupported check-scope option')
  process.stdin.setEncoding('utf8')
  let input = ''
  for await (const chunk of process.stdin) input += chunk
  const scope = classifyChanges(parseChangedPaths(input), option === '--full')
  process.stdout.write(`${scope.app} ${scope.rust} ${scope.site}\n`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main()
}
