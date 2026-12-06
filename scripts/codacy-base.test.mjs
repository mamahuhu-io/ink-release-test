import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import process from 'node:process'
import { codacyBase, codacyDiff } from './codacy-base.mjs'

test('a remote base includes every commit in a task batch', () => {
  const root = mkdtempSync(join(tmpdir(), 'ink-quality-base-'))
  const environment = { ...process.env }
  delete environment.GIT_DIR
  delete environment.GIT_WORK_TREE
  delete environment.GIT_INDEX_FILE
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', env: environment }).trim()
  const commitFile = (name, contents) => {
    const blob = execFileSync('git', ['hash-object', '-w', '--stdin'], {
      cwd: root, env: environment, encoding: 'utf8', input: contents,
    }).trim()
    git('update-index', '--add', '--cacheinfo', `100644,${blob},${name}`)
    git('commit', '--quiet', '-m', name)
  }
  try {
    git('init', '--quiet', '--initial-branch=main')
    git('config', 'core.hooksPath', join(root, 'fixture-hooks'))
    git('config', 'commit.gpgSign', 'false')
    git('remote', 'add', 'origin', 'https://example.invalid/fixture.git')
    git('config', 'user.email', 'fixture@example.invalid')
    git('config', 'user.name', 'Fixture')
    commitFile('base.txt', 'base\n')
    git('update-ref', 'refs/remotes/origin/main', git('rev-parse', 'HEAD'))
    git('branch', '--set-upstream-to=origin/main', 'main')
    for (const name of ['first', 'second']) {
      commitFile(`${name}.txt`, `${name}\n`)
    }
    assert.equal(codacyBase(root), git('rev-parse', 'origin/main'))
    assert.equal(codacyBase(root, 'EMPTY'), 'EMPTY')
    const diff = codacyDiff(root)
    assert.match(diff, /first\.txt/)
    assert.match(diff, /second\.txt/)
    assert.throws(() => codacyDiff(root, 'origin/missing'), /base.*unavailable/i)
    assert.match(codacyDiff(root, 'EMPTY'), /base\.txt/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
