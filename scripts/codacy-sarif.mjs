import { fileURLToPath } from 'node:url'
import { basename } from 'node:path'

const DEPENDENCY_FILES = new Set(['pnpm-lock.yaml', 'Cargo.lock', 'package-lock.json', 'yarn.lock', 'go.sum', 'poetry.lock'])

const RUST_UNSAFE_USAGE_RULE = 'codacy.tools-configs.rust.lang.security.unsafe-usage.unsafe-usage'

export function isAuditedRustUnsafe(finding, additions) {
  if (finding.rule !== RUST_UNSAFE_USAGE_RULE || !finding.line) return false
  return additions.get(finding.path)?.auditedRustUnsafeLines?.has(finding.line) ?? false
}

export function sarifGateFailures(sarif, additions, repositoryRoot = '', baseline) {
  const problems = sarifReportProblems(sarif, baseline?.expectedTool)
  if (baseline?.report) problems.push(...sarifReportProblems(baseline.report))
  if (baseline && !baseline.report && !baseline.emptyBefore) {
    problems.push({ message: 'Codacy baseline is missing', tool: 'Codacy' })
  }
  if (problems.length) return problems
  if (baseline?.report && analyzerIds(sarif) !== analyzerIds(baseline.report)) {
    return [{ message: 'Codacy baseline/current analyzer identities differ', tool: 'Codacy' }]
  }
  const counts = baselineCounts(baseline, repositoryRoot)
  return sarif.runs.flatMap(run => [
    ...scannerFailures(run.invocations, run.tool.driver.name),
    ...run.results.flatMap(result => resultFailure(result, additions, run.tool.driver.name, repositoryRoot, counts)),
  ])
}

export function sarifReportProblems(report, expectedTool) {
  if (!report?.runs?.length) return [{ message: 'Codacy report contains no analyzer runs', tool: 'Codacy' }]
  return report.runs.flatMap(run => {
    const tool = run.tool?.driver?.name
    if (expectedTool && tool !== expectedTool) return [{ message: 'Codacy report has an unexpected analyzer', tool: tool ?? 'Codacy' }]
    if (!tool) return [{ message: 'Codacy report contains no analyzer identity', tool: 'Codacy' }]
    const failures = scannerFailures(run.invocations, tool)
    if (failures.length) return failures
    return resultArrayProblems(run, tool)
  })
}

function resultArrayProblems(run, tool) {
  if (!Array.isArray(run.results)) return [{ message: 'Codacy report has no results array', tool }]
  return run.results.some(result => !hasFileLocation(result))
    ? [{ message: 'Codacy finding has no file location', tool }] : []
}

function hasFileLocation(result) {
  const location = result.locations?.at(0)?.physicalLocation
  return Boolean(location?.artifactLocation?.uri)
}

function analyzerIds(report) {
  return JSON.stringify(report.runs.map(run => {
    const driver = run.tool.driver
    return [driver.name, driver.semanticVersion ?? driver.version]
  }).sort())
}

function baselineCounts(baseline, root) {
  if (!baseline) return undefined
  const counts = new Map()
  const priorRoot = baseline.root ?? root
  for (const run of baseline.report?.runs ?? []) addBaselineRun(counts, run, priorRoot, root)
  return counts
}

function addBaselineRun(counts, run, priorRoot, root) {
  for (const result of run.results) {
    const position = resultPosition(result, priorRoot)
    const relative = position.path.slice(priorRoot.length)
    const key = findingKey(result, run.tool.driver.name, `${root}${relative}`)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
}

function findingKey(result, tool, path) {
  return JSON.stringify([tool, path, result.ruleId, result.level, result.message?.text])
}

function scannerFailures(invocations, tool) {
  return (invocations ?? []).flatMap(invocation => [
    ...(invocation.executionSuccessful === false
      ? [{ message: `${tool} did not complete successfully`, tool }] : []),
    ...notificationFailures(invocation, tool),
  ])
}

function notificationFailures(invocation, tool) {
  return [...(invocation.toolExecutionNotifications ?? []), ...(invocation.toolConfigurationNotifications ?? [])]
    .filter(notification => notification.level !== 'note' && notification.level !== 'none')
    .map(notification => ({ message: `${tool}: ${notification.message?.text ?? 'Analysis incomplete'}`, tool }))
}

function resultFailure(result, additions, tool, repositoryRoot, counts) {
  const { line, path } = resultPosition(result, repositoryRoot)
  if (!isReviewedPath(path, additions)) return []
  if (!shouldReport(result, tool, path, counts, isAddedLine(additions, path, line))) return []
  const failure = diagnostic(result, tool, path, line)
  return isAuditedRustUnsafe(failure, additions) ? [] : [failure]
}

function diagnostic(result, tool, path, line) {
  return {
    line,
    message: result.message?.text ?? 'Codacy issue',
    path,
    rule: result.ruleId ?? 'unknown rule',
    tool,
  }
}

function isReviewedPath(path, additions) {
  return additions.has(path) || DEPENDENCY_FILES.has(basename(path))
}

function shouldReport(result, tool, path, counts, added) {
  if (added) return true
  if (!counts) return false
  const key = findingKey(result, tool, path)
  const available = counts.get(key) ?? 0
  if (available === 0) return true
  counts.set(key, available - 1)
  return false
}

function resultPosition(result, repositoryRoot) {
  const physicalLocation = result.locations?.at(0)?.physicalLocation
  return {
    line: physicalLocation?.region?.startLine,
    path: normalizedPath(physicalLocation?.artifactLocation?.uri, repositoryRoot),
  }
}

function normalizedPath(uri, repositoryRoot) {
  if (!uri) return ''
  if (uri.startsWith('file:')) return fileURLToPath(uri)
  return uri.startsWith('/') ? uri : `${repositoryRoot}/${uri}`
}

function isAddedLine(additions, path, line) {
  return Boolean(line && additions.get(path)?.has(line))
}
