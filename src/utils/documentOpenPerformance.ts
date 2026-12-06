import {
  canMeasurePerformance,
  formatDuration,
  logPerf,
} from './performanceLogging'

type DocumentOpenStage =
  | 'beforeNavigateStart'
  | 'beforeNavigateEnd'
  | 'cacheReady'
  | 'freshnessCheckStart'
  | 'freshnessCheckEnd'
  | 'contentLoadStart'
  | 'contentLoadEnd'
  | 'editorSwapped'

interface DocumentOpenTrace {
  startedAt: number
  source: string
  marks: Partial<Record<DocumentOpenStage, number>>
}

const inFlightDocumentOpens = new Map<string, DocumentOpenTrace>()

function measureDuration(
  trace: DocumentOpenTrace,
  start: keyof DocumentOpenTrace['marks'] | 'startedAt',
  end: keyof DocumentOpenTrace['marks'],
): number | null {
  const startTime = start === 'startedAt' ? trace.startedAt : Reflect.get(trace.marks, start) as number | undefined
  const endTime = Reflect.get(trace.marks, end) as number | undefined
  if (startTime === undefined || endTime === undefined) return null
  return endTime - startTime
}

export function beginDocumentOpenTrace(path: string, source: string): void {
  if (!canMeasurePerformance()) return

  const startedAt = performance.now()
  for (const [otherPath, trace] of inFlightDocumentOpens) {
    if (otherPath === path) continue
    logPerf(`noteOpen cancel path=${otherPath} source=${trace.source} total=${formatDuration(startedAt - trace.startedAt)} reason=superseded`)
    inFlightDocumentOpens.delete(otherPath)
  }

  inFlightDocumentOpens.set(path, { startedAt, source, marks: {} })
}

export function markDocumentOpenTrace(path: string, stage: DocumentOpenStage): void {
  if (!canMeasurePerformance()) return
  const trace = inFlightDocumentOpens.get(path)
  if (!trace) return
  Reflect.set(trace.marks, stage, performance.now())
}

function editorSwapDuration(trace: DocumentOpenTrace): number | null {
  const candidateStarts: Array<keyof DocumentOpenTrace['marks'] | 'startedAt'> = [
    'contentLoadEnd',
    'freshnessCheckEnd',
    'beforeNavigateEnd',
    'startedAt',
  ]
  for (const start of candidateStarts) {
    const duration = measureDuration(trace, start, 'editorSwapped')
    if (duration !== null) return duration
  }
  return null
}

function cacheStatus(trace: DocumentOpenTrace): 'hit' | 'miss' {
  return Reflect.get(trace.marks, 'cacheReady') === undefined ? 'miss' : 'hit'
}

export function finishDocumentOpenTrace(path: string): void {
  if (!canMeasurePerformance()) return
  const trace = inFlightDocumentOpens.get(path)
  if (!trace) return

  Reflect.set(trace.marks, 'editorSwapped', performance.now())
  const editorSwappedAt = Reflect.get(trace.marks, 'editorSwapped') as number
  const total = editorSwappedAt - trace.startedAt
  const beforeNavigate = measureDuration(trace, 'beforeNavigateStart', 'beforeNavigateEnd')
  const freshnessCheck = measureDuration(trace, 'freshnessCheckStart', 'freshnessCheckEnd')
  const contentLoad = measureDuration(trace, 'contentLoadStart', 'contentLoadEnd')
  const editorSwap = editorSwapDuration(trace)

  logPerf(
    `noteOpen path=${path} source=${trace.source} total=${formatDuration(total)} `
    + `beforeNavigate=${formatDuration(beforeNavigate)} `
    + `freshnessCheck=${formatDuration(freshnessCheck)} `
    + `contentLoad=${formatDuration(contentLoad)} `
    + `editorSwap=${formatDuration(editorSwap)} `
    + `cache=${cacheStatus(trace)}`,
  )
  inFlightDocumentOpens.delete(path)
}

export function failDocumentOpenTrace(path: string, reason: string): void {
  if (!canMeasurePerformance()) return
  const trace = inFlightDocumentOpens.get(path)
  if (!trace) return

  const total = performance.now() - trace.startedAt
  logPerf(`noteOpen cancel path=${path} source=${trace.source} total=${formatDuration(total)} reason=${reason}`)
  inFlightDocumentOpens.delete(path)
}

export function logKeyboardNavigationTrace(
  direction: 'up' | 'down',
  itemCount: number,
  durationMs: number,
): void {
  if (!canMeasurePerformance()) return
  if (itemCount < 500 && durationMs < 4) return
  logPerf(`noteListKeyboard direction=${direction} items=${itemCount} move=${formatDuration(durationMs)}`)
}
