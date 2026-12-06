/** A successful process exit cannot turn a partial scan into valid evidence. */
export function hasIncompleteTrivyScan(log) {
  return /\b(?:FATAL|ERROR)\b|failed to|partial analysis|skipp(?:ed|ing).{0,35}(?:target|file|vulnerability|scan)/iu.test(log)
}
