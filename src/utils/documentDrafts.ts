import { canWriteDocumentPath } from './documentPathScope'

export interface DocumentDraft { path: string; content: string; updatedAt: number }
const PREFIX = 'markdown-editor:draft:'
const key = (path: string) => `${PREFIX}${encodeURIComponent(path)}`

export function saveDocumentDraft(path: string, content: string): void {
  localStorage.setItem(key(path), JSON.stringify({ path, content, updatedAt: Date.now() }))
}

function validatedDraft(path: unknown, content: unknown, updatedAt: unknown): DocumentDraft | null {
  if (typeof path !== 'string' || typeof content !== 'string' || typeof updatedAt !== 'number') return null
  return { path, content, updatedAt }
}

function readDraft(storageKey: string): DocumentDraft | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (!value || typeof value !== 'object') return null
    const path: unknown = Reflect.get(value, 'path')
    const content: unknown = Reflect.get(value, 'content')
    const updatedAt: unknown = Reflect.get(value, 'updatedAt')
    return validatedDraft(path, content, updatedAt)
  } catch { return null }
}

export function listDocumentDrafts(roots: readonly string[], files: readonly string[] = []): DocumentDraft[] {
  const drafts: DocumentDraft[] = []
  for (let index = 0; index < localStorage.length; index += 1) {
    const storageKey = localStorage.key(index)
    if (!storageKey?.startsWith(PREFIX)) continue
    const draft = readDraft(storageKey)
    if (draft && canWriteDocumentPath(draft.path, { directories: roots, files })) drafts.push(draft)
  }
  return drafts
}

export function acknowledgeDocumentDraft(path: string, content: string): void {
  if (readDraft(key(path))?.content === content) localStorage.removeItem(key(path))
}

function recoveryPath(path: string): string {
  const separator = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  const dot = path.lastIndexOf('.')
  const extension = dot > separator && dot < path.length - 1 ? dot : path.length
  return `${path.slice(0, extension)}-recovered-${crypto.randomUUID()}${path.slice(extension)}`
}

/** create must use exclusive creation; recovery never overwrites the original. */
export async function recoverDocumentDraft(draft: DocumentDraft, create: (path: string, content: string) => Promise<void>): Promise<string> {
  const path = recoveryPath(draft.path)
  await create(path, draft.content)
  acknowledgeDocumentDraft(draft.path, draft.content)
  return path
}
