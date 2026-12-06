import assert from 'node:assert/strict'
import { test } from 'node:test'
import { prepareTestBuild, createUpdateManifest } from './release-test.mjs'

const repository = 'mamahuhu-io/ink-release-test'
const publicKey = Buffer.from(`untrusted comment: minisign public key\nRW${'A'.repeat(54)}`).toString('base64')

test('test builds isolate identity and enable signed upgrades without changing the inputs', () => {
  const config = { identifier: 'io.mamahuhu.ink', bundle: {}, plugins: { updater: {} } }
  const policy = { current_namespace: 'io.mamahuhu.ink', development_namespace: 'io.mamahuhu.ink.dev' }
  const result = prepareTestBuild({ repository, tag: 'ink-test-v0.1.1', publicKey }, config, policy)
  assert.equal(result.config.identifier, 'io.mamahuhu.ink.test')
  assert.equal(result.policy.current_namespace, 'io.mamahuhu.ink.test')
  assert.equal(result.config.productName, 'Ink Test')
  assert.equal(result.config.version, '0.1.1')
  assert.equal(result.config.bundle.createUpdaterArtifacts, true)
  assert.equal(result.config.plugins.updater.pubkey, publicKey)
  assert.equal(config.identifier, 'io.mamahuhu.ink')
  assert.equal(policy.current_namespace, 'io.mamahuhu.ink')
})

test('test profile rejects another repository, malformed versions and missing keys', () => {
  const valid = { repository, tag: 'ink-test-v0.1.0', publicKey }
  for (const invalid of [{ repository: 'mamahuhu-io/ink' }, { tag: 'main' }, { tag: 'ink-test-v01.1.0' }, { publicKey: '' }]) {
    assert.throws(() => prepareTestBuild({ ...valid, ...invalid }, {}, {}))
  }
})

test('update metadata requires all four signed native payloads and uses immutable release URLs', () => {
  const assets = [
    'macos-arm64/Ink.Test.app.tar.gz', 'macos-arm64/Ink.Test.app.tar.gz.sig',
    'macos-x64/Ink.Test.app.tar.gz', 'macos-x64/Ink.Test.app.tar.gz.sig',
    'windows-x64/Ink.Test.exe', 'windows-x64/Ink.Test.exe.sig',
    'linux-x64/Ink.Test.AppImage', 'linux-x64/Ink.Test.AppImage.sig',
  ].map(path => ({ path, contents: path.endsWith('.sig') ? 'signed-payload' : 'binary' }))
  const manifest = createUpdateManifest('ink-test-v0.1.1', assets, '2026-12-06T00:00:00Z')
  assert.deepEqual(Object.keys(manifest.platforms).sort(), ['darwin-aarch64', 'darwin-x86_64', 'linux-x86_64', 'windows-x86_64'])
  assert.equal(manifest.version, '0.1.1')
  assert.match(manifest.platforms['windows-x86_64'].url, /releases\/download\/ink-test-v0.1.1\/windows-x64--Ink.Test.exe$/u)
  assert.throws(() => createUpdateManifest('ink-test-v0.1.1', assets.slice(2)))
  assert.throws(() => createUpdateManifest('ink-test-v0.1.1', assets.map(asset => asset.path.endsWith('.sig') ? { ...asset, contents: '' } : asset)))
  assert.throws(() => createUpdateManifest('ink-test-v0.1.1', [...assets, assets[0]]))
})
