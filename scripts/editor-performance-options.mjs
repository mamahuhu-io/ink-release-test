import console from 'node:console'
import process from 'node:process'
import { resolve } from 'node:path'
import { scenarios } from './editor-performance-fixtures.mjs'

function defaultOptions(env, rootDir) {
  return {
    baseUrl: env.BASE_URL ?? '',
    headful: false,
    iterations: defaultIterations(env),
    port: env.EDITOR_PERF_PORT ?? '41742',
    scenarioNames: Object.keys(scenarios),
    thresholdsPath: resolve(rootDir, '.editor-performance-thresholds.json'),
    update: false,
    warmups: defaultWarmups(env),
  }
}

export function parseArgs(args, env = process.env, rootDir = process.cwd()) {
  const parsed = defaultOptions(env, rootDir)
  for (let index = 0; index < args.length; index += 1) {
    index = parseArg(parsed, args, index)
  }

  validateScenarioNames(parsed.scenarioNames)
  return parsed
}

function parseArg(parsed, args, index) {
  const arg = args.at(index)
  if (arg === '--') return index
  if (arg === '--help' || arg === '-h') exitWithHelp(0)
  if (applyFlagOption(parsed, arg)) return index
  if (applyValueOption(parsed, args, index, arg)) return index + 1
  console.error(`Unknown argument: ${arg}`)
  exitWithHelp(2)
  return index
}

function applyFlagOption(parsed, arg) {
  if (arg === '--headful') parsed.headful = true
  else if (arg === '--update') parsed.update = true
  else return false
  return true
}

function applyValueOption(parsed, args, index, arg) {
  const valueOptionNames = [
    '--base-url',
    '--iterations',
    '--port',
    '--scenario',
    '--thresholds',
    '--warmups',
  ]
  if (!valueOptionNames.includes(arg)) return false
  const value = requiredValue(args, index, arg)
  if (arg === '--base-url') parsed.baseUrl = value
  else if (arg === '--iterations') parsed.iterations = positiveInteger(value, arg)
  else if (arg === '--port') parsed.port = value
  else if (arg === '--scenario') parsed.scenarioNames = value.split(',').filter(Boolean)
  else if (arg === '--thresholds') parsed.thresholdsPath = value
  else parsed.warmups = nonNegativeInteger(value, arg)
  return true
}

function validateScenarioNames(scenarioNames) {
  for (const scenarioName of scenarioNames) {
    if (!(scenarioName in scenarios)) {
      console.error(`Unknown scenario: ${scenarioName}`)
      process.exit(2)
    }
  }
}

function exitWithHelp(code) {
  printHelp()
  process.exit(code)
}

function requiredValue(args, index, name) {
  const value = args.at(index + 1)
  if (!value || value.startsWith('--')) {
    console.error(`${name} requires a value`)
    process.exit(2)
  }
  return value
}

function positiveInteger(value, name) {
  if (/^[1-9][0-9]*$/.test(String(value))) return Number(value)
  console.error(`${name} must be a positive integer`)
  process.exit(2)
}

function nonNegativeInteger(value, name) {
  if (/^(0|[1-9][0-9]*)$/.test(String(value))) return Number(value)
  console.error(`${name} must be a non-negative integer`)
  process.exit(2)
}

function printHelp() {
  process.stdout.write(`Usage: pnpm perf:editor [options]

Options:
  --base-url <url>       Reuse an existing dev server instead of starting Vite.
  --iterations <count>   Runs per scenario. Default: 5.
  --warmups <count>      Discarded warmup runs per scenario. Default: 1.
  --scenario <names>     Comma-separated scenarios: startup,list,small,large.
  --thresholds <path>    Threshold JSON path. Default: .editor-performance-thresholds.json.
  --update               Ratchet stored baselines and thresholds from the current run.
  --headful              Run Chromium headed for debugging.
`)
}

function defaultIterations(env) {
  return positiveInteger(env.EDITOR_PERF_ITERATIONS ?? '5', 'EDITOR_PERF_ITERATIONS')
}

function defaultWarmups(env) {
  return nonNegativeInteger(env.EDITOR_PERF_WARMUPS ?? '1', 'EDITOR_PERF_WARMUPS')
}
