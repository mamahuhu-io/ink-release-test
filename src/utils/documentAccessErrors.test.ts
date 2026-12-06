import { describe, expect, it } from 'vitest'
import { errorMessage, isDocumentRootUnavailableError } from './documentAccessErrors'

const terminalKeys = ['native.error.noDocumentFolder', 'native.error.documentFolderUnavailable']

describe('current native document-root errors', () => {
  for (const key of terminalKeys) {
    const packet = `ink:i18n-error:${JSON.stringify({ key })}`
    it.each([packet, new Error(packet), new Error(`Could not read document: ${packet}`)])(
      `recognizes ${key} without translating the diagnostic: %s`, error => {
        expect(isDocumentRootUnavailableError(error)).toBe(true)
      },
    )
  }

  it.each([
    'No active vault selected',
    'Active vault is not available',
    'The active document folder is unavailable.',
    'File does not exist: /documents/example.md',
    'File is not valid UTF-8 text: /documents/example.md',
    'Read temporarily unavailable',
    'native.error.documentFolderUnavailable',
    'ink:i18n-error:{"key":"native.error.pathOutsideDocumentFolder"}',
    'ink:i18n-error:{"key":"native.error.documentFolderMismatch"}',
    'ink:i18n-error:{"key":"unknown.root.error"}',
    'ink:i18n-error:{"key":"native.error.noDocumentFolder"',
    'ink:i18n-error:["native.error.noDocumentFolder"]',
    'ink:i18n-error:null',
    null, undefined, 42,
  ])('does not treat an ordinary, obsolete or malformed diagnostic as a missing root: %s', error => {
    expect(isDocumentRootUnavailableError(error)).toBe(false)
  })

  it('keeps the existing error text conversion for other consumers', () => {
    expect(errorMessage(new Error('Read failed'))).toBe('Read failed')
    expect(errorMessage('Literal detail')).toBe('Literal detail')
    expect(errorMessage(42)).toBe('42')
  })
})
