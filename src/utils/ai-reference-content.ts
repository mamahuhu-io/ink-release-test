import { isTauri, mockInvoke } from '../mock-tauri/index'
import type { DocumentReference } from './ai-context'

function readDocumentContent(path: string): Promise<string | null> {
  const request = isTauri()
    ? import('@tauri-apps/api/core').then(({ invoke }) => invoke<string>('read_document_source', { path }))
    : mockInvoke<string>('read_document_source', { path })
  return request.catch(() => null)
}

export async function hydrateDocumentReferences(references?: DocumentReference[]): Promise<DocumentReference[] | undefined> {
  if (!references?.length) return references

  return Promise.all(references.map(async (reference) => {
    if (reference.content !== undefined) return reference

    const content = await readDocumentContent(reference.path)
    return content === null ? reference : { ...reference, content }
  }))
}
