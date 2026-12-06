import { Buffer } from 'node:buffer'
import console from 'node:console'
import { existsSync, readFileSync, opendirSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const ALL_ACTIVE_FILES = [
  'SECURITY.md', '.editor-performance-thresholds.json', 'demo-documents/.fixture-manifest.json',
  'package.json', 'src-tauri/Cargo.toml', 'src-tauri/tauri.conf.json',
  'src-tauri/tauri.dev.conf.json', 'src-tauri/tauri.ios.conf.json',
  'src-tauri/src/desktop_runtime.rs',
  'src/hooks/useUpdater.ts', 'src/utils/releaseDownloadPage.ts',
  'src/utils/documentListHelpers.ts',
  'scripts/tauri-cli.mjs', 'scripts/build-release-download-page.ts',
  'site/reference/contribute.md', 'site/start/example-documents.md',
  '.github/workflows/release.yml', '.github/workflows/release-stable.yml',
  '.chunk/config.json', '.codacy/codacy.config.json', '.husky/pre-push',
  '.chunk/run-playwright-shards.sh', '.chunk/run-playwright-smoke.sh',
  '.chunk/run-sidecar-gates.sh', '.chunk/run-sidecar-gates-local.sh', '.chunk/run-sidecar-lane.sh',
]

const ACTIVE_FILES = activeBrandFiles(existsSync(path.join(import.meta.dirname, '..', '.chunk')))

const SOURCE_DIRECTORIES = ['src', 'src-tauri/src', 'mcp-server', 'site', 'public', '.circleci']
const GENERATED_DIRECTORIES = new Set(['node_modules', '.git', 'dist', 'cache', 'build', 'target'])
const TEXT_FILE = /\.(?:[cm]?js|tsx?|rs|vue|json|md|css|html|ya?ml|xml|toml|svg)$/
// Exact source-attribution / independent-identity statements; not blanket file exclusions.
const RETAINED_LINES = new Map([
  ['site/.vitepress/config.ts', new Set(['"Ink derives from Tolaria. Source code: AGPL-3.0-or-later.",'])],
  ['site/download/index.md', new Set(['Ink release downloads are not published yet. For local development, follow the repository\'s Getting Started guide. Tolaria installers are not Ink installers.'])],
  ['site/start/install.md', new Set(['Open a document or folder from the welcome screen. Ink does not import Tolaria/Laputa settings, credentials or session state. Your existing Markdown files can be opened directly.'])],
  ['public/ai-agent-icons/SOURCES.md', new Set([
    '- GitHub Copilot: Tolaria-created monogram using the GitHub Copilot brand name from https://docs.github.com/en/copilot',
    '- Hermes Agent: Tolaria-created monogram using the Hermes Agent brand name from https://hermes-agent.nousresearch.com/docs/getting-started/quickstart',
  ])],
])

export function brandViolations(file, content) {
  const production = file.endsWith('.rs') ? content.split('#[cfg(test)]')[0] : content
  return production.split('\n').flatMap((line, index) => (
    /tolaria|laputa|refactoringhq/i.test(line) && !RETAINED_LINES.get(file)?.has(line.trim())
      ? [`${file}:${index + 1}`] : []
  ))
}

function readDirectoryEntries(directory) {
  const handle = opendirSync(directory)
  try {
    const entries = []
    for (let entry = handle.readSync(); entry; entry = handle.readSync()) entries.push(entry)
    return entries.sort((left, right) => Buffer.compare(Buffer.from(left.name), Buffer.from(right.name)))
  } finally {
    handle.closeSync()
  }
}

function directoryEntries(directory, recursive = false) {
  const entries = []
  const pending = [directory]
  for (const current of pending) {
    const children = readDirectoryEntries(current)
    entries.push(...children)
    if (recursive) {
      for (const child of children) {
        if (child.isDirectory()) pending.push(path.join(current, child.name))
      }
    }
  }
  return entries
}

function sourceFiles(root, directory) {
  if (!existsSync(path.join(root, directory))) return []
  return directoryEntries(path.join(root, directory)).flatMap(entry => {
    const relative = path.posix.join(directory, entry.name)
    if (entry.isDirectory()) return GENERATED_DIRECTORIES.has(entry.name) ? [] : sourceFiles(root, relative)
    return entry.isFile() ? [relative] : []
  })
}

function sourceViolations(root, file) {
  const findings = /tolaria|laputa/i.test(file) ? [file] : []
  // Test fixtures intentionally exercise rejection of upstream links and settings.
  const testFixture = /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(file)
    || file.startsWith('src-tauri/src/file_index/document_files/mod_tests/')
    || file === 'src/test/legacyAppStorage.ts' || file === 'mcp-server/test.js'
  if (!TEXT_FILE.test(file) || testFixture) return findings
  return findings.concat(brandViolations(file, readFileSync(path.join(root, file), 'utf8')))
}

export function auditBrandFiles(root, directories = SOURCE_DIRECTORIES) {
  return directories.flatMap(directory => sourceFiles(root, directory))
    .flatMap(file => sourceViolations(root, file))
}

function appleViolations(root) {
  const directory = path.join(root, 'src-tauri/gen/apple')
  return directoryEntries(directory, true).flatMap(entry => {
    const file = path.join(entry.parentPath, entry.name)
    const relative = path.relative(root, file)
    if (/tolaria|laputa/i.test(entry.name)) return [relative]
    if (!entry.isFile() || !/\.(yml|plist|entitlements|pbxproj|xcscheme)$/.test(file)) return []
    return brandViolations(relative, readFileSync(file, 'utf8'))
  })
}

export function activeBrandFiles(privateInfrastructurePresent) {
  return privateInfrastructurePresent
    ? ALL_ACTIVE_FILES
    : ALL_ACTIVE_FILES.filter(file => !file.startsWith('.chunk/'))
}

export function auditBrand(root) {
  const findings = ACTIVE_FILES.flatMap(file => brandViolations(file, readFileSync(path.join(root, file), 'utf8')))
  return [...new Set(findings.concat(auditBrandFiles(root), appleViolations(root)))]
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const findings = auditBrand(path.resolve(import.meta.dirname, '..'))
  if (findings.length) {
    console.error(findings.join('\n'))
    process.exitCode = 1
  } else {
    console.log('Ink active configuration and Apple identity audit passed')
  }
}
