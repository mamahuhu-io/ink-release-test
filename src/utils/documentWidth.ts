import type { DocumentWidthMode } from '../types'

export const DEFAULT_DOCUMENT_WIDTH_MODE: DocumentWidthMode = 'normal'

export function normalizeDocumentWidthMode(value: unknown): DocumentWidthMode | null {
  if (typeof value !== 'string') return null

  const normalized = value.trim().toLowerCase()
  return normalized === 'normal' || normalized === 'wide' ? normalized : null
}

export function resolveDocumentWidthMode(documentWidth: unknown, defaultWidth: unknown): DocumentWidthMode {
  return normalizeDocumentWidthMode(documentWidth)
    ?? normalizeDocumentWidthMode(defaultWidth)
    ?? DEFAULT_DOCUMENT_WIDTH_MODE
}

export function toggleDocumentWidthMode(width: unknown): DocumentWidthMode {
  return resolveDocumentWidthMode(width, DEFAULT_DOCUMENT_WIDTH_MODE) === 'wide' ? 'normal' : 'wide'
}
