import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ModifiedFile } from '../types'
import {
  activeDocumentRootModifiedFiles,
  aiWorkspaceWindowContextForPath,
  mergeModifiedFiles,
  runNativeTextHistoryCommand,
} from './appOrchestration'

function modifiedFile(overrides: Partial<ModifiedFile>): ModifiedFile {
  return {
    path: `/vault/${overrides.relativePath ?? 'note.md'}`,
    relativePath: 'note.md',
    status: 'modified',
    ...overrides,
  }
}

const originalExecCommand = document.execCommand

function stubExecCommand(result = true) {
  const execCommand = vi.fn(() => result)
  Object.defineProperty(document, 'execCommand', {
    configurable: true,
    value: execCommand,
  })
  return execCommand
}

function focusElement(element: HTMLElement): void {
  if (!element.isConnected) document.body.appendChild(element)
  element.focus()
}

describe('app orchestration helpers', () => {
  afterEach(() => {
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: originalExecCommand,
    })
    document.body.replaceChildren()
    vi.restoreAllMocks()
  })

  it('fills missing document roots without replacing an explicit root', () => {
    expect(activeDocumentRootModifiedFiles([
      modifiedFile({ relativePath: 'a.md' }),
      modifiedFile({ relativePath: 'b.md', documentRootPath: '/other' }),
    ], '/vault')).toEqual([
      modifiedFile({ relativePath: 'a.md', documentRootPath: '/vault' }),
      modifiedFile({ relativePath: 'b.md', documentRootPath: '/other' }),
    ])
  })

  it('deduplicates modified files by document root, path, and status with later groups winning', () => {
    expect(mergeModifiedFiles(
      [modifiedFile({ relativePath: 'a.md', status: 'modified', documentRootPath: '/vault', addedLines: 1 })],
      [modifiedFile({ relativePath: 'a.md', status: 'modified', documentRootPath: '/vault', addedLines: 2 })],
      [modifiedFile({ relativePath: 'a.md', status: 'deleted', documentRootPath: '/vault' })],
      [modifiedFile({ relativePath: 'a.md', status: 'modified', documentRootPath: '/other' })],
    )).toEqual([
      modifiedFile({ relativePath: 'a.md', status: 'modified', documentRootPath: '/vault', addedLines: 2 }),
      modifiedFile({ relativePath: 'a.md', status: 'deleted', documentRootPath: '/vault' }),
      modifiedFile({ relativePath: 'a.md', status: 'modified', documentRootPath: '/other' }),
    ])
  })

  it('builds AI workspace context from a resolved document root path', () => {
    expect(aiWorkspaceWindowContextForPath('/vault')).toEqual({ documentRootPath: '/vault', documentRootPaths: ['/vault'] })
    expect(aiWorkspaceWindowContextForPath('')).toEqual({ documentRootPath: '', documentRootPaths: [] })
  })

  it('uses native history commands for focused text fields', () => {
    const execCommand = stubExecCommand()
    const input = document.createElement('input')
    focusElement(input)

    expect(runNativeTextHistoryCommand('undo')).toBe(true)
    expect(execCommand).toHaveBeenCalledWith('undo')
  })

  it('lets focused editor surfaces own history without native execCommand', () => {
    const execCommand = stubExecCommand()
    const container = document.createElement('div')
    const editable = document.createElement('div')
    container.className = 'editor__blocknote-container'
    editable.tabIndex = 0
    editable.setAttribute('contenteditable', 'true')
    container.appendChild(editable)
    focusElement(container)
    focusElement(editable)

    expect(runNativeTextHistoryCommand('undo')).toBe(true)
    expect(execCommand).not.toHaveBeenCalled()
  })
})
