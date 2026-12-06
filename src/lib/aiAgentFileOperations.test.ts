import { describe, expect, it, vi } from 'vitest'
import {
  detectFileOperation,
  parseBashFileCreation,
  type AgentFileCallbacks,
} from './aiAgentFileOperations'

const DOCUMENT_ROOT = '/Users/example/Ink'

function makeCallbacks() {
  return {
    onFileCreated: vi.fn(),
    onFileModified: vi.fn(),
    onDocumentFilesChanged: vi.fn(),
  } satisfies AgentFileCallbacks
}

describe('detectFileOperation', () => {
  it('calls onFileCreated for Write tool with .md in document root', () => {
    const cb = makeCallbacks()
    detectFileOperation({ toolName: 'Write', input: JSON.stringify({ file_path: `${DOCUMENT_ROOT}/note/test.md` }), documentRootPath: DOCUMENT_ROOT, callbacks: cb })
    expect(cb.onFileCreated).toHaveBeenCalledWith('note/test.md')
    expect(cb.onFileModified).not.toHaveBeenCalled()
  })

  it('calls onFileCreated for create_document tool with relative markdown path', () => {
    const cb = makeCallbacks()
    detectFileOperation({ toolName: 'create_document', input: JSON.stringify({ path: 'note/generated.md' }), documentRootPath: DOCUMENT_ROOT, callbacks: cb })
    expect(cb.onFileCreated).toHaveBeenCalledWith('note/generated.md')
    expect(cb.onDocumentFilesChanged).not.toHaveBeenCalled()
  })

  it('calls onFileCreated for create_document tool with Windows absolute path', () => {
    const cb = makeCallbacks()
    detectFileOperation({
      toolName: 'create_document',
      input: JSON.stringify({ path: String.raw`D:\Notes\Notas\nota-longa-teste-gerada-2.md` }),
      documentRootPath: String.raw`D:\Notes\Notas`,
      callbacks: cb,
    })
    expect(cb.onFileCreated).toHaveBeenCalledWith('nota-longa-teste-gerada-2.md')
    expect(cb.onDocumentFilesChanged).not.toHaveBeenCalled()
  })

  it('calls onFileModified for Edit tool with .md in document root', () => {
    const cb = makeCallbacks()
    detectFileOperation({ toolName: 'Edit', input: JSON.stringify({ file_path: `${DOCUMENT_ROOT}/note/test.md` }), documentRootPath: DOCUMENT_ROOT, callbacks: cb })
    expect(cb.onFileModified).toHaveBeenCalledWith('note/test.md')
    expect(cb.onFileCreated).not.toHaveBeenCalled()
  })

  it('refreshes the document root when a writable tool target cannot be resolved', () => {
    const cb = makeCallbacks()
    detectFileOperation({ toolName: 'Write', input: 'not-json', documentRootPath: DOCUMENT_ROOT, callbacks: cb })
    detectFileOperation({ toolName: 'Edit', documentRootPath: DOCUMENT_ROOT, callbacks: cb })
    expect(cb.onDocumentFilesChanged).toHaveBeenCalledTimes(2)
  })

  it('does not treat path prefixes as files inside the document root', () => {
    const cb = makeCallbacks()
    detectFileOperation({ toolName: 'Write', input: JSON.stringify({ file_path: `${DOCUMENT_ROOT}-old/note.md` }), documentRootPath: DOCUMENT_ROOT, callbacks: cb })
    expect(cb.onFileCreated).not.toHaveBeenCalled()
    expect(cb.onDocumentFilesChanged).toHaveBeenCalledOnce()
  })

  it('detects Bash redirects and tee writes for markdown files in the document root', () => {
    expect(parseBashFileCreation({ input: JSON.stringify({ command: `echo "# Title" > ${DOCUMENT_ROOT}/note.md` }), documentRootPath: DOCUMENT_ROOT })).toBe('note.md')
    expect(parseBashFileCreation({ input: JSON.stringify({ command: `echo "line" >> ${DOCUMENT_ROOT}/sub/note.md` }), documentRootPath: DOCUMENT_ROOT })).toBe('sub/note.md')
    expect(parseBashFileCreation({ input: JSON.stringify({ command: `echo "data" | tee -a ${DOCUMENT_ROOT}/new.md` }), documentRootPath: DOCUMENT_ROOT })).toBe('new.md')
  })

  it('refreshes the document root for Bash when no specific markdown target is found', () => {
    const cb = makeCallbacks()
    detectFileOperation({ toolName: 'Bash', input: JSON.stringify({ command: 'ls -la' }), documentRootPath: DOCUMENT_ROOT, callbacks: cb })
    expect(cb.onFileCreated).not.toHaveBeenCalled()
    expect(cb.onDocumentFilesChanged).toHaveBeenCalledOnce()
  })

  it('ignores read-only tools and missing callbacks', () => {
    const cb = makeCallbacks()
    expect(() => detectFileOperation({ toolName: 'Write', input: JSON.stringify({ file_path: `${DOCUMENT_ROOT}/note/test.md` }), documentRootPath: DOCUMENT_ROOT })).not.toThrow()
    detectFileOperation({ toolName: 'Read', input: JSON.stringify({ file_path: `${DOCUMENT_ROOT}/note/test.md` }), documentRootPath: DOCUMENT_ROOT, callbacks: cb })
    expect(cb.onFileCreated).not.toHaveBeenCalled()
    expect(cb.onDocumentFilesChanged).not.toHaveBeenCalled()
  })
})
