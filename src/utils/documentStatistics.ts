import { countWords } from './wikilinks'

export interface DocumentStatistics {
  words: number
  characters: number
  compactCharacters: number
  lines: number
}

export type StatisticsUnit = keyof DocumentStatistics

function sourceStatistics(source: string, words: number): DocumentStatistics {
  const normalized = source.replace(/\r\n?/gu, '\n')
  return {
    words,
    characters: Array.from(normalized.replace(/\n/gu, '')).length,
    compactCharacters: Array.from(normalized.replace(/\s/gu, '')).length,
    lines: normalized ? normalized.split('\n').length : 0,
  }
}

export function documentStatistics(source: string, markdown = true): DocumentStatistics {
  return sourceStatistics(source, markdown ? countWords(source) : plainTextWords(source))
}

function plainTextWords(text: string): number {
  const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu
  const separated = text.replace(cjk, ' ')
  return Array.from(text.matchAll(cjk)).length
    + Array.from(separated.matchAll(/[\p{L}\p{N}]['’\p{L}\p{N}]*/gu)).length
}

export function selectionStatistics(text: string): DocumentStatistics | null {
  return text ? sourceStatistics(text, plainTextWords(text)) : null
}
