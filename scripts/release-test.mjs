import { cpSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const TEST_REPOSITORY = 'mamahuhu-io/ink-release-test'

function testVersion(tag) {
  if (!/^ink-test-v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/u.test(tag)) {
    throw new Error('Expected ink-test-vMAJOR.MINOR.PATCH without leading zeros')
  }
  return tag.slice('ink-test-v'.length)
}

export function prepareTestBuild({ repository, tag, publicKey }, configuration, namespacePolicy) {
  if (repository !== TEST_REPOSITORY) throw new Error('This build profile is restricted to the release test repository')
  const version = testVersion(tag)
  if (!publicKey || !Buffer.from(publicKey, 'base64').toString().startsWith('untrusted comment:')) {
    throw new Error('Set the test repository INK_UPDATER_PUBLIC_KEY variable to a Tauri public key')
  }
  const config = structuredClone(configuration)
  config.productName = 'Ink Test'
  config.identifier = 'io.mamahuhu.ink.test'
  config.version = version
  config.bundle = { ...config.bundle, createUpdaterArtifacts: true }
  config.plugins = { ...config.plugins, updater: { ...config.plugins?.updater, pubkey: publicKey } }
  const policy = { ...namespacePolicy, current_namespace: 'io.mamahuhu.ink.test', development_namespace: 'io.mamahuhu.ink.test.dev' }
  return { config, policy, version }
}

export function releaseAssetName(path) {
  return path.replaceAll('/', '--').replaceAll(' ', '.')
}

export function createUpdateManifest(tag, assets, publishedAt = new Date().toISOString()) {
  const version = testVersion(tag)
  const targets = [
    ['darwin-aarch64', 'macos-arm64/', '.app.tar.gz'],
    ['darwin-x86_64', 'macos-x64/', '.app.tar.gz'],
    ['windows-x86_64', 'windows-x64/', '.exe'],
    ['linux-x86_64', 'linux-x64/', '.AppImage'],
  ]
  const entries = targets.map(([platform, prefix, suffix]) => {
    const candidates = assets.filter(asset => asset.path.startsWith(prefix) && asset.path.endsWith(suffix))
    if (candidates.length !== 1 || !candidates[0].contents.length) throw new Error(`Expected one nonempty payload for ${platform}`)
    const payload = candidates[0]
    const signatures = assets.filter(asset => asset.path === `${payload.path}.sig`)
    if (signatures.length !== 1 || !String(signatures[0].contents).trim()) throw new Error(`Missing signature for ${platform}`)
    return [platform, {
      signature: String(signatures[0].contents).trim(),
      url: `https://github.com/${TEST_REPOSITORY}/releases/download/${tag}/${encodeURIComponent(releaseAssetName(payload.path))}`,
    }]
  })
  return { version, notes: `Ink Test ${version}: isolated online upgrade acceptance build.`, pub_date: publishedAt, platforms: Object.fromEntries(entries) }
}

function prepare() {
  const input = { repository: process.env.GITHUB_REPOSITORY, tag: process.env.RELEASE_TAG, publicKey: process.env.INK_UPDATER_PUBLIC_KEY }
  const { config, policy, version } = prepareTestBuild(input,
    JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8')),
    JSON.parse(readFileSync('mcp-server/app-config-policy.json', 'utf8')))
  writeFileSync('src-tauri/tauri.conf.json', `${JSON.stringify(config, null, 2)}\n`)
  writeFileSync('mcp-server/app-config-policy.json', `${JSON.stringify(policy, null, 2)}\n`)
  writeFileSync('src/shared/documentEdition.json', '{"updatesEnabled":true}\n')
  const cargo = readFileSync('src-tauri/Cargo.toml', 'utf8')
  writeFileSync('src-tauri/Cargo.toml', cargo.replace(/^version = "[^"]+"/mu, `version = "${version}"`))
}

function metadata() {
  const assets = [
    { path: 'macos-arm64/Ink.Test.app.tar.gz', contents: readFileSync('artifacts/macos-arm64--Ink.Test.app.tar.gz') },
    { path: 'macos-arm64/Ink.Test.app.tar.gz.sig', contents: readFileSync('artifacts/macos-arm64--Ink.Test.app.tar.gz.sig') },
    { path: 'macos-x64/Ink.Test.app.tar.gz', contents: readFileSync('artifacts/macos-x64--Ink.Test.app.tar.gz') },
    { path: 'macos-x64/Ink.Test.app.tar.gz.sig', contents: readFileSync('artifacts/macos-x64--Ink.Test.app.tar.gz.sig') },
    { path: 'windows-x64/Ink.Test.exe', contents: readFileSync('artifacts/windows-x64--Ink.Test.exe') },
    { path: 'windows-x64/Ink.Test.exe.sig', contents: readFileSync('artifacts/windows-x64--Ink.Test.exe.sig') },
    { path: 'linux-x64/Ink.Test.AppImage', contents: readFileSync('artifacts/linux-x64--Ink.Test.AppImage') },
    { path: 'linux-x64/Ink.Test.AppImage.sig', contents: readFileSync('artifacts/linux-x64--Ink.Test.AppImage.sig') },
  ]
  if (!statSync('artifacts/macos-arm64--Ink.Test.dmg').size || !statSync('artifacts/macos-x64--Ink.Test.dmg').size) {
    throw new Error('Both macOS installation images are required')
  }
  const manifest = createUpdateManifest(process.env.RELEASE_TAG, assets)
  mkdirSync('release-output', { recursive: true })
  cpSync('artifacts', 'release-output', { recursive: true })
  writeFileSync('release-output/stable-latest.json', `${JSON.stringify(manifest, null, 2)}\n`)
  writeFileSync('release-output/source.json', `${JSON.stringify({ repository: TEST_REPOSITORY, tag: process.env.RELEASE_TAG, commit: process.env.GITHUB_SHA }, null, 2)}\n`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === 'prepare') prepare()
  else if (process.argv[2] === 'metadata') metadata()
  else throw new Error(`Unknown release test command: ${basename(process.argv[1])}`)
}
