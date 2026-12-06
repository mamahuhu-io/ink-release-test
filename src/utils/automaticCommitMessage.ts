import type { ModifiedFile } from '../types'

function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural
}

export function generateAutomaticCommitMessage(files: ModifiedFile[]): string {
  if (files.length === 0) return ''
  const noun = pluralize(files.length, 'file', 'files')
  return `Updated ${files.length} ${noun}`
}
