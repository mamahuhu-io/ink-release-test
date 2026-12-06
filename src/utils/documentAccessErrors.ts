import { localizedStreamErrorKey } from '../lib/localizedStreamError'

const unavailableDocumentRootKeys = new Set([
  'native.error.noDocumentFolder',
  'native.error.documentFolderUnavailable',
])

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  return String(error)
}

export function isDocumentRootUnavailableError(error: unknown): boolean {
  return unavailableDocumentRootKeys.has(localizedStreamErrorKey(errorMessage(error)) ?? '')
}
