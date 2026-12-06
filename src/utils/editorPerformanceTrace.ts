import {
  canMeasurePerformance,
  formatDuration,
  logPerf,
} from './performanceLogging'

export function logRichEditorSerializationTrace(options: {
  blockCount: number
  cacheHits?: number
  cacheMisses?: number
  durationMs: number
  fallbackReason?: string | null
  filePath?: string
}): void {
  if (!canMeasurePerformance()) return
  const { blockCount, cacheHits, cacheMisses, durationMs, fallbackReason, filePath } = options
  if (blockCount < 200 && durationMs < 4) return

  logPerf(
    `richEditorSerialize path=${filePath ?? 'unknown'} blocks=${blockCount} `
    + `duration=${formatDuration(durationMs)} `
    + `cacheHits=${cacheHits ?? 0} cacheMisses=${cacheMisses ?? 0} `
    + `fallback=${fallbackReason ?? 'none'}`,
  )
}

export function logRichEditorDispatchTrace(options: {
  docChanged: boolean
  docSize: number
  durationMs: number
  filePath?: string | null
  stepCount: number
}): void {
  if (!canMeasurePerformance()) return
  const { docChanged, docSize, durationMs, filePath, stepCount } = options
  if (!docChanged && durationMs < 8) return
  if (docSize < 32 * 1024 && durationMs < 4) return

  logPerf(
    `richEditorDispatch path=${filePath ?? 'unknown'} docChanged=${String(docChanged)} `
    + `steps=${stepCount} docSize=${docSize} duration=${formatDuration(durationMs)}`,
  )
}

export function logEditorStabilityCheckTrace(options: {
  durationMs: number
  matched: boolean
  filePath: string
  sourceBytes: number
}): void {
  if (!canMeasurePerformance()) return
  const { durationMs, matched, filePath, sourceBytes } = options
  if (sourceBytes < 32 * 1024 && durationMs < 4) return

  logPerf(
    `editorStabilityCheck path=${filePath} bytes=${sourceBytes} `
    + `duration=${formatDuration(durationMs)} matched=${String(matched)}`,
  )
}

export function logEditorBlockResolutionTrace(options: {
  blockCount: number
  durationMs: number
  fallbackReason?: string | null
  filePath: string
  sourceBytes: number
  strategy: 'blank' | 'blocknote-parser' | 'direct-markdown' | 'fast-h1' | 'parsed-cache' | 'tab-cache'
}): void {
  if (!canMeasurePerformance()) return
  const { blockCount, durationMs, fallbackReason, filePath, sourceBytes, strategy } = options
  if (sourceBytes < 32 * 1024 && durationMs < 4) return

  logPerf(
    `editorBlockResolve path=${filePath} strategy=${strategy} `
    + `bytes=${sourceBytes} blocks=${blockCount} duration=${formatDuration(durationMs)} `
    + `fallback=${fallbackReason ?? 'none'}`,
  )
}

export function logEditorBlockApplyTrace(options: {
  blockCount: number
  chunks?: number
  durationMs: number
  mode?: 'progressive' | 'sync'
  filePath: string
}): void {
  if (!canMeasurePerformance()) return
  const { blockCount, chunks, durationMs, mode, filePath } = options
  if (blockCount < 200 && durationMs < 4) return

  logPerf(
    `editorBlockApply path=${filePath} blocks=${blockCount} `
    + `duration=${formatDuration(durationMs)} mode=${mode ?? 'sync'} chunks=${chunks ?? 1}`,
  )
}

export function logParsedBlockPreloadTrace(options: {
  durationMs?: number
  filePath: string
  reason?: string
  sourceBytes?: number
  state: 'deferred' | 'prepared' | 'queued' | 'skipped'
}): void {
  if (!canMeasurePerformance()) return
  const { durationMs, filePath, reason, sourceBytes, state } = options
  if (state === 'skipped' && !reason) return

  logPerf(
    `parsedBlockPreload path=${filePath} state=${state} `
    + `bytes=${sourceBytes ?? 0} duration=${formatDuration(durationMs ?? null)} `
    + `reason=${reason ?? 'none'}`,
  )
}
