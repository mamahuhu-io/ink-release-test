export interface StandaloneMarkdownLink {
  label: string
  destination: string
  title: string | undefined
}

interface DelimitedText {
  end: number
  value: string
}

function canBeEscaped(character: string): boolean {
  return character !== '' && !/[\n\r\u2028\u2029]/u.test(character)
}

function readDelimitedText(text: string, start: number, delimiter: string): DelimitedText | null {
  let cursor = start + 1
  while (cursor < text.length) {
    const character = text.charAt(cursor)
    if (character === delimiter) return { end: cursor + 1, value: text.slice(start + 1, cursor) }
    if (character === '\n') return null
    if (character === '\\') {
      if (!canBeEscaped(text.charAt(cursor + 1))) return null
      cursor += 2
    } else {
      cursor += 1
    }
  }
  return null
}

function readTrailingTitle(text: string): { title: string | undefined } | null {
  if (text === '') return { title: undefined }
  const spacing = /^[ \t]+/u.exec(text)
  if (!spacing) return null
  const start = spacing[0].length
  if (text.charAt(start) !== '"') return null
  const title = readDelimitedText(text, start, '"')
  return title?.end === text.length ? { title: title.value } : null
}

function readAngleDestination(body: string): Omit<StandaloneMarkdownLink, 'label'> | null {
  if (!body.startsWith('<')) return null
  const end = body.indexOf('>')
  if (end < 2 || body.slice(1, end).includes('\n')) return null
  const caption = readTrailingTitle(body.slice(end + 1))
  return caption ? { destination: body.slice(0, end + 1), ...caption } : null
}

function destinationPrefixes(body: string): Set<number> {
  const prefixes = new Set([0])
  for (let cursor = 0; cursor < body.length; cursor += 1) {
    const character = body.charAt(cursor)
    const ordinary = prefixes.has(cursor) && !/[)\s]/u.test(character)
    const escaped = prefixes.has(cursor - 1)
      && body.charAt(cursor - 1) === '\\' && canBeEscaped(character)
    if (ordinary || escaped) prefixes.add(cursor + 1)
  }
  return prefixes
}

function isEscapedQuote(body: string, cursor: number): boolean {
  let backslashes = 0
  for (let index = cursor - 1; body.charAt(index) === '\\'; index -= 1) backslashes += 1
  return backslashes % 2 === 1
}

function openingTitleQuote(body: string): number | null {
  const last = body.length - 1
  if (body.charAt(last) !== '"' || isEscapedQuote(body, last)) return null
  for (let cursor = last - 1; cursor >= 0; cursor -= 1) {
    if (body.charAt(cursor) === '"' && !isEscapedQuote(body, cursor)) return cursor
  }
  return null
}

function readUnquotedDestination(body: string): Omit<StandaloneMarkdownLink, 'label'> | null {
  const prefixes = destinationPrefixes(body)
  if (body.length > 0 && prefixes.has(body.length)) return { destination: body, title: undefined }
  const quote = openingTitleQuote(body)
  if (quote === null) return null
  for (let end = quote - 1; end > 0 && /[ \t]/u.test(body.charAt(end)); end -= 1) {
    if (!prefixes.has(end)) continue
    const caption = readTrailingTitle(body.slice(end))
    if (caption) return { destination: body.slice(0, end), ...caption }
  }
  return null
}

export function parseStandaloneMarkdownLink(text: string): StandaloneMarkdownLink | null {
  const opening = /^ {0,3}\[/u.exec(text)
  if (!opening) return null
  const label = readDelimitedText(text, opening[0].length - 1, ']')
  if (!label || text.charAt(label.end) !== '(') return null
  const trimmed = text.replace(/[ \t]+$/u, '')
  if (!trimmed.endsWith(')')) return null
  const body = trimmed.slice(label.end + 1, -1)
  const destination = readAngleDestination(body) ?? readUnquotedDestination(body)
  return destination ? { label: label.value, ...destination } : null
}
