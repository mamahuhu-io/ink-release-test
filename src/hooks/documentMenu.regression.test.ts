import { describe, expect, it } from 'vitest'
import { createTranslator } from '../lib/i18n'
import { getAppCommandMenuSections } from './appCommandCatalog'

describe('document system menu', () => {
  it('groups document and writing actions without knowledge menus', () => {
    const menus = getAppCommandMenuSections(createTranslator('en'))
    expect(menus.map(menu => menu.label)).toEqual(['File', 'Edit', 'Paragraph', 'Format', 'View', 'Git', 'Help'])
    const file = menus.find(menu => menu.label === 'File')
    expect(file?.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ commandId: 'folder-open', label: 'Open folder' }),
      expect.objectContaining({ commandId: "document-export-pdf", label: 'Export PDF…' }),
    ]))
    expect(menus.flatMap(menu => menu.items)).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ commandId: 'file-new-type' }),
    ]))
  })

  it('exposes clipboard commands on every desktop platform', () => {
    const edit = getAppCommandMenuSections().find(menu => menu.label === 'Edit')
    for (const id of ['edit-cut', 'edit-copy', 'edit-paste', 'edit-select-all']) {
      expect(edit?.items).toEqual(expect.arrayContaining([expect.objectContaining({ commandId: id })]))
    }
  })
})
