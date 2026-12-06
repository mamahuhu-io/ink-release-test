#!/usr/bin/env node

import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { fileURLToPath, URL } from 'node:url'

const port = process.argv[2] ?? process.env.PORT ?? '41741'
const viteCacheDir = process.env.INK_VITE_CACHE_DIR ?? join(tmpdir(), `ink-vite-smoke-${port}`)
const viteCli = fileURLToPath(new URL('./bin/vite.js', import.meta.resolve('vite/package.json')))

const child = spawn(
  process.execPath,
  [viteCli, '--host', '127.0.0.1', '--port', port, '--strictPort'],
  {
    cwd: process.cwd(),
    env: {
      ...process.env,
      INK_VITE_CACHE_DIR: viteCacheDir,
    },
    stdio: ['pipe', 'inherit', 'inherit'],
  },
)

function forwardSignal(signal) {
  if (child.killed) return
  child.kill(signal)
}

process.on('SIGINT', () => forwardSignal('SIGINT'))
process.on('SIGTERM', () => forwardSignal('SIGTERM'))

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal)
    return
  }

  process.exit(code ?? 1)
})
