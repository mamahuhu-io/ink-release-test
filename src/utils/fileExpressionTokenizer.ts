import type { SourceCharacter } from './fileExpressionTypes'
import type { ExpressionSource } from './fileExpressionTypes'
import type { SourceOffset } from './fileExpressionTypes'
import type { Token } from './fileExpressionTypes'

const IDENTIFIER_START_PATTERN = /[A-Za-z_]/

const IDENTIFIER_PART_PATTERN = /[A-Za-z0-9_-]/

function isWhitespace(character: SourceCharacter): boolean {
  return /\s/.test(character)
}

function stringToken(source: ExpressionSource, start: SourceOffset): { next: SourceOffset; token: Token } | null {
  const quote = source.charAt(start)
  if (quote !== '"' && quote !== "'") return null

  let value = ''
  for (let index = start + 1; index < source.length; index += 1) {
    const character = source.charAt(index)
    if (character === '\\') {
      const escaped = source.charAt(index + 1)
      if (!escaped) return null
      value += escaped
      index += 1
    } else if (character === quote) {
      return { next: index + 1, token: { type: 'string', value } }
    } else {
      value += character
    }
  }
  return null
}

function numberToken(source: ExpressionSource, start: SourceOffset): { next: SourceOffset; token: Token } | null {
  let end = source.charAt(start) === '-' ? start + 1 : start
  const integerStart = end
  while (/\d/u.test(source.charAt(end))) end += 1
  const hasInteger = end > integerStart
  if (source.charAt(end) === '.') {
    end += 1
    const fractionStart = end
    while (/\d/u.test(source.charAt(end))) end += 1
    if (!hasInteger && end === fractionStart) return null
  } else if (!hasInteger) {
    return null
  }
  const value = source.slice(start, end)
  return { next: end, token: { type: 'number', value } }
}

function identifierToken(source: ExpressionSource, start: SourceOffset): { next: SourceOffset; token: Token } | null {
  const first = source.charAt(start)
  if (!IDENTIFIER_START_PATTERN.test(first)) return null

  let end = start + 1
  while (end < source.length && IDENTIFIER_PART_PATTERN.test(source.charAt(end))) end += 1
  return { next: end, token: { type: 'identifier', value: source.slice(start, end) } }
}

function wikilinkToken(source: ExpressionSource, start: SourceOffset): { next: SourceOffset; token: Token } | null {
  if (!source.startsWith('[[', start)) return null

  const end = source.indexOf(']]', start + 2)
  if (end === -1) return null
  return { next: end + 2, token: { type: 'wikilink', value: source.slice(start, end + 2) } }
}

function simpleToken(character: SourceCharacter): Token['type'] | null {
  if (character === '.') return 'dot'
  if (character === ',') return 'comma'
  if (character === '(') return 'lparen'
  if (character === ')') return 'rparen'
  if (character === '+') return 'plus'
  return null
}

function readToken(source: ExpressionSource, start: SourceOffset): { next: SourceOffset; token: Token } | null {
  const character = source.charAt(start)
  const simple = simpleToken(character)
  if (simple) return { next: start + 1, token: { type: simple, value: character } }

  return stringToken(source, start)
    ?? wikilinkToken(source, start)
    ?? numberToken(source, start)
    ?? identifierToken(source, start)
}

export function tokenizeExpression(source: ExpressionSource): Token[] | null {
  const tokens: Token[] = []
  let index = 0
  while (index < source.length) {
    if (isWhitespace(source.charAt(index))) {
      index += 1
      continue
    }

    const read = readToken(source, index)
    if (!read) return null
    tokens.push(read.token)
    index = read.next
  }
  return tokens
}
