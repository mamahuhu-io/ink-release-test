import type { ModifiedFile } from '../types'
import type { AiWorkspaceWindowContext } from './openAiWorkspaceWindow'

export const ACTIVE_EDITOR_SURFACE_SELECTOR = '.editor__blocknote-container, .raw-editor-codemirror'

export function isActiveElementInsideEditorSurface(): boolean {
  const activeElement = document.activeElement
  if (!(activeElement instanceof HTMLElement)) return false
  return Boolean(activeElement.closest(ACTIVE_EDITOR_SURFACE_SELECTOR))
}

export function isTextEditingElementFocused(): boolean {
  const activeElement = document.activeElement
  if (!(activeElement instanceof HTMLElement)) return false
  return activeElement.tagName === 'INPUT'
    || activeElement.tagName === 'TEXTAREA'
    || activeElement.isContentEditable
    || activeElement.closest('[contenteditable="true"]') !== null
}

function isNativeTextFieldElement(element: HTMLElement): boolean {
  return element.tagName === 'INPUT' || element.tagName === 'TEXTAREA'
}

export function runNativeTextHistoryCommand(command: 'undo' | 'redo'): boolean {
  if (!isTextEditingElementFocused()) return false
  const activeElement = document.activeElement
  if (
    activeElement instanceof HTMLElement
    && !isNativeTextFieldElement(activeElement)
    && isActiveElementInsideEditorSurface()
  ) {
    return true
  }
  return document.execCommand(command)
}

function modifiedFileKey(file: ModifiedFile): string {
  return `${file.documentRootPath ?? ''}\0${file.relativePath}\0${file.status}`
}

export function activeDocumentRootModifiedFiles(files: ModifiedFile[], documentRootPath: string): ModifiedFile[] {
  return files.map((file) => ({ ...file, documentRootPath: file.documentRootPath ?? documentRootPath }))
}

export function mergeModifiedFiles(...groups: ModifiedFile[][]): ModifiedFile[] {
  const byKey = new Map<string, ModifiedFile>()
  for (const group of groups) {
    for (const file of group) {
      byKey.set(modifiedFileKey(file), file)
    }
  }
  return [...byKey.values()]
}

export function aiWorkspaceWindowContextForPath(resolvedPath: string): AiWorkspaceWindowContext {
  return {
    documentRootPath: resolvedPath,
    documentRootPaths: resolvedPath ? [resolvedPath] : [],
  }
}
