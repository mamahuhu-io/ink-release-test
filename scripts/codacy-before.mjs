import { execFileSync } from 'node:child_process'
import { cpSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'

/** A disposable local checkout; no remote fetch or user working-tree mutation. */
export function prepareCodacyBaseline(root, base, directory) {
  if (base === 'EMPTY') return { root: undefined, targets: () => [], close() {} }
  const environment = { ...process.env }
  delete environment.GIT_DIR
  delete environment.GIT_WORK_TREE
  delete environment.GIT_INDEX_FILE
  const options = { cwd: root, encoding: 'utf8', env: environment }
  const checkout = join(directory, 'before')
  execFileSync('git', ['-c', 'core.hooksPath=/dev/null', 'worktree', 'add', '--quiet', '--detach', checkout, base], options)
  const canonicalRoot = execFileSync('git', ['-C', checkout, 'rev-parse', '--show-toplevel'], options).trim()
  return {
    root: canonicalRoot,
    targets(paths) {
      if (!paths.length) return []
      return execFileSync('git', ['ls-tree', '-r', '--name-only', base, '--', ...paths], options)
        .trim().split('\n').filter(Boolean)
    },
    source(path) {
      return execFileSync('git', ['show', `${base}:${path}`], options)
    },
    close() {
      execFileSync('git', ['worktree', 'remove', '--force', canonicalRoot], options)
    },
  }
}

/** Both source revisions must be analyzed with the current local rule configuration. */
export function copyBaselineAnalysisConfig(root, beforeRoot) {
  if (!beforeRoot) return
  cpSync(join(root, '.codacy'), join(beforeRoot, '.codacy'), { recursive: true })
  cpSync(join(root, '.codacy.yaml'), join(beforeRoot, '.codacy.yaml'))
}
