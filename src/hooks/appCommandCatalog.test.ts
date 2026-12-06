import { describe, expect, it } from 'vitest'
import { createTranslator } from '../lib/i18n'
import { APP_COMMAND_IDS, APP_COMMAND_MENU_SECTIONS, getAppCommandMenuSections } from './appCommandCatalog'

describe('appCommandCatalog', () => {
  it('does not publish the retired metadata repair command', () => {
    expect(Object.values(APP_COMMAND_IDS)).not.toContain('vault-repair')
  })

  it('resolves document labels through the locale catalog', () => {
    const file = getAppCommandMenuSections(createTranslator('zh-CN')).find(section => section.label === '文件')
    expect(file?.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ commandId: APP_COMMAND_IDS.fileOpenDocument, label: '打开文件…' }),
      expect.objectContaining({ commandId: APP_COMMAND_IDS.fileSaveAs, label: '另存为…' }),
      expect.objectContaining({ commandId: APP_COMMAND_IDS.fileCloseTab, label: '关闭页签' }),
    ]))
  })

  it('keeps the AI panel toggle in the View menu', () => {
    const viewMenu = APP_COMMAND_MENU_SECTIONS.find(section => section.label === 'View')

    expect(viewMenu?.items).toEqual(expect.arrayContaining([
      expect.objectContaining({
        commandId: APP_COMMAND_IDS.viewToggleAiChat,
        label: 'Toggle AI Panel',
        menuItemId: APP_COMMAND_IDS.viewToggleAiChat,
      }),
    ]))
  })

  it('localizes custom desktop menu labels', () => {
    const viewMenu = getAppCommandMenuSections(createTranslator('zh-CN')).find(section => section.label === '视图')

    expect(viewMenu?.items).toEqual(expect.arrayContaining([
      expect.objectContaining({
        commandId: APP_COMMAND_IDS.viewToggleAiChat,
        label: '切换 AI 面板',
        menuItemId: APP_COMMAND_IDS.viewToggleAiChat,
      }),
      expect.objectContaining({
        commandId: APP_COMMAND_IDS.viewZoomReset,
        label: '实际大小',
      }),
    ]))
  })
})
