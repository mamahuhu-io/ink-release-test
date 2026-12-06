import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import test from 'node:test'
import { prepareCodacyBaseline } from './codacy-before.mjs'

test('compares with the exact base in an isolated checkout and removes that checkout', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ink-before-test-'))
  const root = join(directory, 'repo')
  const environment = { ...process.env }
  delete environment.GIT_DIR
  delete environment.GIT_WORK_TREE
  delete environment.GIT_INDEX_FILE
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', env: environment }).trim()
  try {
    execFileSync('git', ['init', '--quiet', '--initial-branch=main', root], { env: environment })
    git('config', 'core.hooksPath', join(directory, 'fixture-hooks'))
    git('config', 'commit.gpgSign', 'false')
    git('config', 'user.name', 'Fixture')
    git('config', 'user.email', 'fixture@example.invalid')
    git('commit', '--quiet', '--allow-empty', '-m', 'base')
    const base = git('rev-parse', 'HEAD')
    const before = prepareCodacyBaseline(root, base, directory)
    assert.equal(execFileSync('git', ['-C', before.root, 'rev-parse', 'HEAD'], { encoding: 'utf8', env: environment }).trim(), base)
    assert.deepEqual(before.targets(['scripts/new.mjs']), [])
    before.close()
    assert.equal(git('worktree', 'list', '--porcelain').match(/^worktree /gmu).length, 1)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('an explicit empty base has no prior checkout to analyze', () => {
  const before = prepareCodacyBaseline('/unused', 'EMPTY', '/unused')
  assert.equal(before.root, undefined)
  assert.deepEqual(before.targets(['new.mjs']), [])
  before.close()
})
