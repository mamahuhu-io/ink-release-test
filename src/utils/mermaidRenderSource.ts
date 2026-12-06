const TIMELINE_HEADER = 'timeline'
const TIMELINE_NON_PERIOD_LINE_PATTERN = /^\s*(?:$|%%|#|title\b|section\b|accTitle\s*:|accDescr\s*:|accDescr\s*\{|\})/iu
const TIMELINE_PERIOD_DELIMITER = ':'
const WHITESPACE_PATTERN = /\s/u
const WORD_CHARACTER_PATTERN = /^[A-Za-z0-9_]$/u

function isTimelineHeader(statement: string): boolean {
  const header = statement.slice(0, TIMELINE_HEADER.length).toLowerCase()
  if (header !== TIMELINE_HEADER) return false

  const nextCharacter = statement.charAt(TIMELINE_HEADER.length)
  return nextCharacter === '' || !WORD_CHARACTER_PATTERN.test(nextCharacter)
}

function timelineHeaderIndex(lines: string[]): number {
  let start = 0
  if (lines[0]?.trim() === '---') {
    const closing = lines.findIndex((line, index) => index > 0 && line.trim() === '---')
    if (closing === -1) return -1
    start = closing + 1
  }
  const index = lines.findIndex((line, index) => (
    index >= start && line.trim().length > 0 && !line.trim().startsWith('%%')
  ))
  return index >= 0 && isTimelineHeader(lines.at(index)?.trim() ?? '') ? index : -1
}

function findTimelinePeriodDelimiter(line: string): number {
  for (let index = 0; index < line.length - 1; index += 1) {
    if (line.charAt(index) !== TIMELINE_PERIOD_DELIMITER) continue
    if (WHITESPACE_PATTERN.test(line.charAt(index + 1))) return index
  }

  return -1
}

function encodeTimelinePeriodLabelColons(line: string): string {
  if (TIMELINE_NON_PERIOD_LINE_PATTERN.test(line)) return line

  const delimiterIndex = findTimelinePeriodDelimiter(line)
  if (delimiterIndex === -1) return line

  const periodLabel = line.slice(0, delimiterIndex)
  if (!periodLabel.includes(TIMELINE_PERIOD_DELIMITER)) return line

  // Pele's timeline grammar uses ":" as the period/event separator. Numeric
  // entities leave a literal "&" in the rendered label, so use a named entity.
  return `${periodLabel.replaceAll(TIMELINE_PERIOD_DELIMITER, '&colon;')}${line.slice(delimiterIndex)}`
}

/** Normalizes Mermaid source for Pele's timeline parser without changing the stored note. */
export function normalizeMermaidSourceForRender(source: string): string {
  const lines = source.split('\n')
  const headerIndex = timelineHeaderIndex(lines)
  if (headerIndex === -1) return source

  return lines.map((line, index) => (index > headerIndex ? encodeTimelinePeriodLabelColons(line) : line)).join('\n')
}
