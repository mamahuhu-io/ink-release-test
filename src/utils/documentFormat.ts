import { parseFrontmatter } from './frontmatter'
import { canonicalFrontmatterKey } from './systemMetadata'

export const DOCUMENT_DISPLAY_FRONTMATTER_KEY = '_display'
export const LEGACY_DOCUMENT_FORMAT_FRONTMATTER_KEY = '_format'
export const DOCUMENT_DISPLAY_TEXT = 'text'
export const DOCUMENT_DISPLAY_SHEET = 'sheet'

export const DOCUMENT_FORMAT_FRONTMATTER_KEY = DOCUMENT_DISPLAY_FRONTMATTER_KEY
export const DOCUMENT_FORMAT_TEXT = DOCUMENT_DISPLAY_TEXT
export const DOCUMENT_FORMAT_SHEET = DOCUMENT_DISPLAY_SHEET

export type DocumentFormat = typeof DOCUMENT_DISPLAY_TEXT | typeof DOCUMENT_DISPLAY_SHEET

export function normalizeDocumentFormat(value: unknown): DocumentFormat {
  return typeof value === 'string' && value.trim().toLowerCase() === DOCUMENT_DISPLAY_SHEET
    ? DOCUMENT_DISPLAY_SHEET
    : DOCUMENT_DISPLAY_TEXT
}

export function documentFormatFromFrontmatter(frontmatter: Record<string, unknown>): DocumentFormat {
  let legacyValue: unknown
  for (const [key, value] of Object.entries(frontmatter)) {
    const canonicalKey = canonicalFrontmatterKey(key)
    if (canonicalKey === DOCUMENT_DISPLAY_FRONTMATTER_KEY) {
      return normalizeDocumentFormat(value)
    }
    if (canonicalKey === LEGACY_DOCUMENT_FORMAT_FRONTMATTER_KEY) legacyValue = value
  }
  return legacyValue === undefined ? DOCUMENT_DISPLAY_TEXT : normalizeDocumentFormat(legacyValue)
}

export function documentFormatFromContent(content: string | null | undefined): DocumentFormat {
  return documentFormatFromFrontmatter(parseFrontmatter(content ?? null))
}

export function contentHasDisplayMetadata(content: string | null | undefined): boolean {
  const frontmatter = parseFrontmatter(content ?? null)
  return Object.keys(frontmatter).some((key) => {
    const canonicalKey = canonicalFrontmatterKey(key)
    return canonicalKey === DOCUMENT_DISPLAY_FRONTMATTER_KEY || canonicalKey === LEGACY_DOCUMENT_FORMAT_FRONTMATTER_KEY
  })
}

export function contentHasSheetFormat(content: string | null | undefined): boolean {
  return documentFormatFromContent(content) === DOCUMENT_FORMAT_SHEET
}

export function documentDisplaysAsSheet(input: {
  content?: string | null
  display?: unknown
  fileKind?: string | null
}): boolean {
  if (input.fileKind === 'binary') return false
  if (contentHasDisplayMetadata(input.content)) {
    return contentHasSheetFormat(input.content)
  }
  return normalizeDocumentFormat(input.display) === DOCUMENT_DISPLAY_SHEET
}
