import { ESLint } from 'eslint'
import { join } from 'node:path'

export async function eslintBaseline(before, files, root) {
  const engine = new ESLint({ cwd: root, overrideConfigFile: 'eslint.codacy.config.js' })
  const reports = []
  for (const path of before.targets(files)) {
    reports.push(...await engine.lintText(before.source(path), { filePath: join(root, path) }))
  }
  return reports
}

function reportProblems(reports) {
  if (!Array.isArray(reports)) return [{ message: 'ESLint report is missing', tool: 'ESLint' }]
  return reports.flatMap(file => !file.filePath || !Array.isArray(file.messages) || file.fatalErrorCount > 0
    ? [{ message: 'ESLint analysis incomplete', tool: 'ESLint' }] : [])
}

function findingKey(file, message) {
  const statement = file.source?.split('\n').at(message.line - 1)?.trim()
  return JSON.stringify([file.filePath, message.ruleId, message.severity, message.message, statement])
}

export function eslintFileRegressions(after, before) {
  const problems = [...reportProblems(after), ...reportProblems(before)]
  if (problems.length) return problems
  const counts = new Map()
  for (const file of before) {
    for (const message of file.messages) {
      const key = findingKey(file, message)
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
  }
  return after.flatMap(file => file.messages.flatMap(message => {
    const key = findingKey(file, message)
    const available = counts.get(key) ?? 0
    if (available > 0) {
      counts.set(key, available - 1)
      return []
    }
    return [{ path: file.filePath, line: message.line, rule: message.ruleId,
      message: message.message, tool: 'Codacy ESLint security rules' }]
  }))
}
