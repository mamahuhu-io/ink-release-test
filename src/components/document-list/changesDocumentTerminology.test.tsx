import { createRef } from 'react'
import { fireEvent, render, renderHook, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { makeCreationEntry } from '../../test-utils/documentEntryFixtures'
import { ChangeConfirmDialog, ChangesContextMenuNode } from './DocumentListChangesMenuView'
import { DocumentRetargetingDialogs } from '../document-retargeting/DocumentRetargetingDialogs'
import { useCommandRegistry } from '../../hooks/useCommandRegistry'
import { makeConfig, findCommand, requireCommand } from '../../hooks/useCommandRegistry.testUtils'

describe('deleted file restoration labels', () => {
  it.each([
    ['en', 'Restore deleted file', 'Restore'],
    ['zh-CN', '恢复已删除文件', '恢复'],
  ] as const)('uses file terminology in the %s menu and confirmation', (locale, label, confirmLabel) => {
    const entry = makeCreationEntry({ path: '/documents/report.md', filename: 'report.md' })
    const target = { entry, action: 'restore' as const, relativePath: 'report.md' }
    const select = vi.fn()
    const confirm = vi.fn()
    const menu = render(<ChangesContextMenuNode ctxMenu={{ entry, x: 0, y: 0 }}
      ctxMenuRef={createRef<HTMLDivElement>()} actionTarget={target} locale={locale} onSelect={select} />)
    fireEvent.click(screen.getByRole('button', { name: label, exact: true }))
    expect(select).toHaveBeenCalledOnce()
    menu.unmount()
    render(<ChangeConfirmDialog actionTarget={target} locale={locale} onCancel={vi.fn()} onConfirm={confirm} />)
    expect(screen.getByRole('heading', { name: label, exact: true })).toBeInTheDocument()
    expect(screen.getByText(/report\.md/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: confirmLabel, exact: true }))
    expect(confirm).toHaveBeenCalledOnce()
  })
})

describe('current document command labels', () => {
  it.each([
    ['en', 'Move document to folder…', 'Editor + List', 'Toggle Document History'],
    ['zh-CN', '将文档移动到文件夹…', '编辑器＋列表', '切换文档历史面板'],
  ] as const)('keeps the %s move, layout and history actions while updating labels', (locale, moveLabel, listLabel, historyLabel) => {
    const config = makeConfig({ locale, onMoveDocumentToFolder: vi.fn(), canMoveDocumentToFolder: true })
    const { result } = renderHook(() => useCommandRegistry(config))
    const move = requireCommand(findCommand(result.current, "move-document-to-folder"))
    expect(move.label).toBe(moveLabel)
    expect(move.enabled).toBe(true)
    const layout = requireCommand(findCommand(result.current, 'view-editor-list'))
    expect(layout.label).toBe(listLabel)
    layout.execute()
    expect(config.onSetViewMode).toHaveBeenCalledWith('editor-list')
    const history = requireCommand(findCommand(result.current, 'toggle-inspector'))
    expect(history.label).toBe(historyLabel)
    history.execute()
    expect(config.onToggleInspector).toHaveBeenCalledOnce()
  })
})

describe('moving a document to a folder', () => {
  it.each([
    ['en', 'Move document to folder', 'Search folders', 'No other folders available.'],
    ['zh-CN', '移动文档到文件夹', '搜索文件夹', '没有其他可用文件夹。'],
  ] as const)('localizes the active %s folder dialog', (locale, title, search, empty) => {
    render(<DocumentRetargetingDialogs locale={locale} dialogState={{ kind: 'folder', filePath: '/documents/report.md' }}
      dialogEntry={makeCreationEntry({ title: 'Report' })} typeOptions={[]} folderOptions={[]}
      onClose={vi.fn()} onSelectType={vi.fn()} onSelectFolder={vi.fn()} />)
    expect(screen.getByRole('heading', { name: title, exact: true })).toBeInTheDocument()
    expect(screen.getByPlaceholderText(search)).toBeInTheDocument()
    expect(screen.getByText(empty)).toBeInTheDocument()
    expect(screen.getByText(/Report/)).toBeInTheDocument()
  })
})
