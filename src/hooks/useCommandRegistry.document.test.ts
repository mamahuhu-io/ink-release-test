import { MENU_LABEL_KEYS } from './appCommandMenuLabels'
import { translate } from '../lib/i18n'
import { buildDocumentCommands } from './commands/documentCommands'
import { buildNavigationCommands } from './commands/navigationCommands'
import { renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useCommandRegistry } from './useCommandRegistry'
import { isDocumentCommand } from './documentCommandPolicy'
import { localizeCommandGroup } from './commands/localizeCommands'
import { makeConfig, findCommand, requireCommand } from './useCommandRegistry.testUtils'


it('skips knowledge type discovery and returns only document commands', () => {
  const { result } = renderHook(() => useCommandRegistry({
    activeTabPath: '/docs/a.md', entries: [], modifiedCount: 0,
    activeDocumentModified: false, zoomLevel: 100,
    onQuickOpen: vi.fn(), onCreateDocument: vi.fn(), onCreateDocumentOfType: vi.fn(), onSave: vi.fn(),
    onPastePlainText: vi.fn(), onOpenSettings: vi.fn(), onDeleteDocument: vi.fn(),
    onArchiveDocument: vi.fn(), onUnarchiveDocument: vi.fn(), onCommitPush: vi.fn(),
    onSetViewMode: vi.fn(), onToggleInspector: vi.fn(), onZoomIn: vi.fn(),
    onZoomOut: vi.fn(), onZoomReset: vi.fn(), onSelect: vi.fn(),
  }))
  expect(result.current.length).toBeGreaterThan(0)
  expect(result.current.every(command => isDocumentCommand(command.id))).toBe(true)
})

it.each([
  { locale: 'en' as const, labels: ['New document', 'Save', 'Find', 'Replace', 'Delete file…', 'Restore deleted file', 'Export PDF…', 'Search files', 'Files'] },
  { locale: 'zh-CN' as const, labels: ['新建文档', '保存', '查找', '替换', '删除文件…', '恢复已删除文件', '导出 PDF…', '搜索文件', '文件'] },
])('presents existing document actions in $locale', ({ locale, labels }) => {
  const { result } = renderHook(() => useCommandRegistry(makeConfig({ locale })))
  expect(result.current.map(command => command.label)).toEqual(expect.arrayContaining(labels))
})

it.each([
  { locale: 'en' as const, label: 'Document actions' },
  { locale: 'zh-CN' as const, label: '文档操作' },
])('names the document action group in $locale', ({ locale, label }) => {
  expect(localizeCommandGroup('Document', locale)).toBe(label)
})

it('retains document command targets and callbacks after presentation localization', () => {
  const config = makeConfig({ activeTabPath: '/docs/a.md', locale: 'en' })
  const { result } = renderHook(() => useCommandRegistry(config))
  requireCommand(findCommand(result.current, "create-document")).execute()
  requireCommand(findCommand(result.current, "save-document")).execute()
  requireCommand(findCommand(result.current, "search-files")).execute()
  requireCommand(findCommand(result.current, "delete-document")).execute()
  expect(config.onCreateDocument).toHaveBeenCalledOnce()
  expect(config.onSave).toHaveBeenCalledOnce()
  expect(config.onQuickOpen).toHaveBeenCalledOnce()
  expect(config.onDeleteDocument).toHaveBeenCalledExactlyOnceWith('/docs/a.md')
  expect(requireCommand(findCommand(result.current, "save-document")).enabled).toBe(true)
  expect(requireCommand(findCommand(result.current, "save-document")).shortcut).toBeTruthy()
})


it.each([
  { locale: 'en' as const, create: 'Create new document in current folder', width: 'Use wide document width', defaultWidth: 'Use wide document width by default' },
  { locale: 'zh-CN' as const, create: '在当前文件夹中新建文档', width: '使用宽版文档宽度', defaultWidth: '默认使用宽版文档宽度' },
])('retains folder and current/default width semantics in $locale', ({ locale, create, width, defaultWidth }) => {
  const onSetDocumentWidth = vi.fn()
  const onSetDefaultDocumentWidth = vi.fn()
  const config = makeConfig({ locale, selection: { kind: 'folder', path: 'drafts', rootPath: '/docs' }, documentWidth: 'normal', defaultDocumentWidth: 'normal', onSetDocumentWidth, onSetDefaultDocumentWidth })
  const { result } = renderHook(() => useCommandRegistry(config))
  expect(requireCommand(findCommand(result.current, "create-document-current-folder")).label).toBe(create)
  requireCommand(findCommand(result.current, "create-document-current-folder")).execute()
  expect(config.onCreateDocument).toHaveBeenCalledWith({ creationPath: 'folder_command_palette', folderPath: 'drafts', documentRootPath: '/docs' })
  const current = requireCommand(findCommand(result.current, "set-document-width-wide"))
  const defaults = requireCommand(findCommand(result.current, "set-default-document-width-wide"))
  expect(current.label).toBe(width)
  expect(defaults.label).toBe(defaultWidth)
  expect(current.enabled).toBe(true)
  expect(defaults.enabled).toBe(true)
  current.execute()
  expect(onSetDocumentWidth).toHaveBeenCalledExactlyOnceWith('wide')
  expect(onSetDefaultDocumentWidth).not.toHaveBeenCalled()
  defaults.execute()
  expect(onSetDefaultDocumentWidth).toHaveBeenCalledExactlyOnceWith('wide')
})


it('uses document/file terminology before the command localization boundary', () => {
  const config = makeConfig()
  const commands = [...buildDocumentCommands({ ...config, hasActiveDocument: true, isArchived: false }), ...buildNavigationCommands(config)]
  const labels = commands.filter(command => ['create-document', 'save-document', 'delete-document', 'restore-deleted-document', 'search-files', 'go-all'].includes(command.id)).map(command => command.label)
  expect(labels).toEqual(expect.arrayContaining(['New Document', 'Save Document', 'Delete File', 'Restore Deleted File', 'Search Files', 'Go to Files']))
  expect(labels.some(label => /\bnotes?\b/i.test(label))).toBe(false)
})


it.each([
  ['Delete File', 'Delete file…'],
  ['Restore Deleted File', 'Restore deleted file'],
  ['Export Document as PDF', 'Export PDF…'],
] as const)('maps current raw menu label %s to the current document presentation', (raw, label) => {
  const key = new Map(Object.entries(MENU_LABEL_KEYS)).get(raw)
  if (!key) throw new Error(`Missing menu translation for ${raw}`)
  expect(translate('en', key)).toBe(label)
})
