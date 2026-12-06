import console from 'node:console'
import process from 'node:process'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { prepareCodacyBaseline, copyBaselineAnalysisConfig } from './codacy-before.mjs'
import { codacyBase, codacyDiff } from './codacy-base.mjs'
import { eslintBaseline, eslintFileRegressions } from './codacy-eslint-before.mjs'
import { addedLinesFromDiff, biomeGateFailures } from './codacy-gate-lib.mjs'
import { sarifReportProblems, sarifGateFailures as differentialSarifGateFailures } from './codacy-sarif.mjs'
import { hasIncompleteOpengrepTargets, hasOpengrepTargets } from './codacy-targets.mjs'
import { hasIncompleteTrivyScan } from './codacy-trivy.mjs'
import { applyApprovedFindings, applyApprovedSarifFailures } from './codacy-approved-findings.mjs'
const approvedFindings = createRequire(import.meta.url)('./codacy-approved-findings.json')

const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim()
const comparisonBase = codacyBase(root, process.env.CODACY_BASE_REF)
const diff = codacyDiff(root, comparisonBase)
const additions = addedLinesFromDiff(diff, root)

if (additions.size === 0) {
  console.log('Codacy gate: no added lines to analyze.')
  process.exit(0)
}

const cli = resolve(root, '.codacy/cli.sh')

const scannerEnvironment = {
  ...process.env,
  CODACY_CLI_V2_VERSION: '1.0.0-main.376.sha.799aab5',
  LANG: 'en_US.UTF-8',
  LC_ALL: 'en_US.UTF-8',
}
delete scannerEnvironment.GIT_DIR
delete scannerEnvironment.GIT_WORK_TREE
delete scannerEnvironment.GIT_INDEX_FILE
const install = spawnSync(cli, ['install'], { cwd: root, encoding: 'utf8', env: scannerEnvironment })
if (install.status !== 0) {
  console.error('Codacy gate: scanner installation failed.', install.error?.code ?? install.status)
  process.exit(1)
}

const temporaryDirectory = mkdtempSync(join(tmpdir(), 'ink-codacy-'))
const failures = []

function approvedSource(path) {
  const options = { cwd: root, encoding: 'utf8' }
  const committed = execFileSync('git', ['rev-parse', `HEAD:${path}`], options).trim()
  const current = execFileSync('git', ['hash-object', '--no-filters', '--', path], options).trim()
  if (current !== committed) return undefined
  return execFileSync('git', ['cat-file', 'blob', committed], options)
}

let before
try {
  before = prepareCodacyBaseline(root, comparisonBase, temporaryDirectory)
  copyBaselineAnalysisConfig(root, before.root)
  const changedFiles = [...additions.keys()].map((path) => path.slice(root.length + 1)).filter((path) => existsSync(resolve(root, path)))
  if (changedFiles.length > 0) {
    const biome = spawnSync('pnpm', ['exec', 'biome', 'lint', ...changedFiles, '--reporter=json', '--max-diagnostics=none'], {
      cwd: root,
      encoding: 'utf8',
    })
    if (!biome.stdout) failures.push({ message: 'Biome did not produce an analysis report', tool: 'Biome' })
    else failures.push(...biomeGateFailures(JSON.parse(biome.stdout), additions, root))

    const eslintFiles = changedFiles.filter(path => /\.(?:[cm]?js|jsx|ts|tsx)$/u.test(path))
    if (eslintFiles.length > 0) {
      const eslint = spawnSync(process.execPath, [
        'node_modules/eslint/bin/eslint.js',
        '--config',
        'eslint.codacy.config.js',
        '--format',
        'json',
        ...eslintFiles,
      ], { cwd: root, encoding: 'utf8' })
      if (!eslint.stdout || (eslint.status !== 0 && eslint.status !== 1)) {
        failures.push({ message: 'security ESLint scanner did not produce a valid report', tool: 'Codacy ESLint security rules' })
      } else {
        try {
          const reviewed = applyApprovedFindings(JSON.parse(eslint.stdout), root, approvedFindings)
          if (reviewed.approved > 0) console.log('Codacy gate: matching unexpired owner approvals applied; see the exact-finding manifest.')
          failures.push(...eslintFileRegressions(reviewed.report, await eslintBaseline(before, eslintFiles, root)))
        } catch {
          failures.push({ message: 'security ESLint report or baseline was incomplete', tool: 'Codacy ESLint security rules' })
        }
      }
    }

  }
  const approvedSources = new Map(changedFiles
    .filter(path => approvedFindings.some(approval => approval.tool && approval.path === path))
    .map(path => [resolve(root, path), approvedSource(path)]))
  for (const tool of ['opengrep', 'trivy']) {
    if (tool === 'opengrep') console.log('Codacy gate: scanning opengrep with complete baseline/current reports.')
    else console.log('Codacy gate: scanning trivy with complete baseline/current reports.')
    if (tool === 'opengrep' && !hasOpengrepTargets(changedFiles)) {
      console.log('Codacy gate: Opengrep not applicable to these targets.')
      continue
    }
    const priorTargets = before.targets(changedFiles)
    const phases = []
    if (before.root && (tool !== 'opengrep' || hasOpengrepTargets(priorTargets))) {
      phases.push({ name: 'before', root: before.root, targets: priorTargets })
    }
    phases.push({ name: 'after', root, targets: changedFiles })
    const expectedTool = tool === 'trivy' ? 'Trivy' : 'Opengrep OSS'
    let baselineReport
    phases.forEach(phase => {
      const output = join(temporaryDirectory, `${tool}-${phase.name}.sarif`)
      const targets = tool === 'opengrep' ? phase.targets : ['.']
      const result = spawnSync(cli, ['analyze', ...targets, '--tool', tool, '--format', 'sarif', '--output', output], {
        cwd: phase.root,
        encoding: 'utf8',
        env: scannerEnvironment,
    })
    if (result.status !== 0 || !existsSync(output)) {
      failures.push({ message: `${tool} exited unsuccessfully`, tool })
      return
    }
    if (tool === 'opengrep' && hasIncompleteOpengrepTargets(`${result.stdout}\n${result.stderr}`)) {
      failures.push({ message: 'Opengrep skipped or only partially analyzed targets', tool })
    }
    if (tool === 'trivy' && hasIncompleteTrivyScan(`${result.stdout}\n${result.stderr}`)) {
      failures.push({ message: 'Trivy scan was incomplete', tool })
    }
    const sarifGateFailures = phase.name === 'before'
      ? report => { baselineReport = report; return sarifReportProblems(report, expectedTool) }
      : report => differentialSarifGateFailures(report, additions, root, baselineReport
        ? { report: baselineReport, root: before.root, expectedTool } : { emptyBefore: true, expectedTool })
    failures.push(...sarifGateFailures(JSON.parse(readFileSync(output, 'utf8')), additions, root))
    })
  }
  const reviewed = applyApprovedSarifFailures(failures, root, approvedFindings, approvedSources)
  if (reviewed.approved > 0) console.log('Codacy gate: exact unexpired SARIF owner approvals applied; see the exact-finding manifest.')
  failures.splice(0, failures.length, ...reviewed.failures)
} finally {
  before?.close()
  rmSync(temporaryDirectory, { force: true, recursive: true })
}

if (failures.length > 0) {
  console.error(`Codacy gate failed with ${failures.length} new issue(s) or scanner failure(s):`)
  for (const failure of failures) {
    const location = failure.path ? `${failure.path}:${failure.line}` : failure.tool
    console.error(`- ${location} ${failure.rule ?? ''} ${failure.message}`.trim())
  }
  process.exit(1)
}

console.log('Codacy gate passed: no unreviewed new issues.')
