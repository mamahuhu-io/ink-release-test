import { focusFormulaInputForTest, getIronCalcMock, makeEntry, markWorkbookDirtyForTest, openFormulaAutocomplete, resetSheetEditorTestState } from './SheetEditor.testUtils'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SheetEditor } from './SheetEditor'


const ironCalcMock = getIronCalcMock()

describe('SheetEditor', () => {
  afterEach(() => {
    resetSheetEditorTestState()
  })

  it('applies formula suggestions from the inline autocomplete', async () => {
    const formulaInput = await openFormulaAutocomplete()
    fireEvent.keyDown(formulaInput, { key: 'Enter' })

    expect(formulaInput.value).toBe('=SUM(')
  })

  it('opens note autocomplete from a sheet cell wikilink trigger and inserts the selected wikilink', async () => {
    render(
      <SheetEditor
        content={'---\ntype: Sheet\n---\nMetric,January'}
        entries={[
          makeEntry({ path: '/vault/project-alpha.md', filename: 'project-alpha.md', title: 'Project Alpha' }),
          makeEntry({ path: '/vault/project-beta.md', filename: 'project-beta.md', title: 'Project Beta' }),
        ]}
        path="/vault/budget.md"
        sourceEntry={makeEntry({ path: '/vault/budget.md', filename: 'budget.md', title: 'Budget' })}
        documentRootPath="/vault"
        onContentChange={vi.fn()}
      />,
    )

    await screen.findByTestId('ironcalc-workbook')
    const formulaInput = screen.getByLabelText<HTMLInputElement>('Formula')
    focusFormulaInputForTest(formulaInput)

    formulaInput.value = '[['
    formulaInput.setSelectionRange(2, 2)
    fireEvent.input(formulaInput)

    expect(await screen.findByTestId('sheet-wikilink-autocomplete')).toBeInTheDocument()
    expect(screen.getByText('Project Alpha')).toBeInTheDocument()

    formulaInput.value = '[[Pro'
    formulaInput.setSelectionRange(5, 5)
    fireEvent.input(formulaInput)
    fireEvent.keyDown(formulaInput, { key: 'Enter' })

    expect(formulaInput.value).toBe('[[project-alpha]]')
    expect(ironCalcMock.state.lastModel?.getCellContent(0, 1, 1)).toBe('[[project-alpha]]')
    expect(ironCalcMock.state.lastModel?.styleUpdates).toEqual(expect.arrayContaining([
      expect.objectContaining({ stylePath: 'font.color', value: '#155dff' }),
      expect.objectContaining({ stylePath: 'font.u', value: 'true' }),
    ]))
    expect(screen.queryByTestId('sheet-wikilink-autocomplete')).not.toBeInTheDocument()
  })

  it('keeps the keyboard-selected wikilink suggestion after keyup refreshes the autocomplete', async () => {
    render(
      <SheetEditor
        content={'---\ntype: Sheet\n---\nMetric,January'}
        entries={[
          makeEntry({ path: '/vault/project-alpha.md', filename: 'project-alpha.md', title: 'Project Alpha' }),
          makeEntry({ path: '/vault/project-beta.md', filename: 'project-beta.md', title: 'Project Beta' }),
        ]}
        path="/vault/budget.md"
        sourceEntry={makeEntry({ path: '/vault/budget.md', filename: 'budget.md', title: 'Budget' })}
        documentRootPath="/vault"
        onContentChange={vi.fn()}
      />,
    )

    await screen.findByTestId('ironcalc-workbook')
    const formulaInput = screen.getByLabelText<HTMLInputElement>('Formula')
    focusFormulaInputForTest(formulaInput)
    formulaInput.value = '[[Pro'
    formulaInput.setSelectionRange(5, 5)
    fireEvent.input(formulaInput)

    expect(await screen.findByTestId('sheet-wikilink-autocomplete')).toBeInTheDocument()
    fireEvent.keyDown(formulaInput, { key: 'ArrowDown' })
    fireEvent.keyUp(formulaInput, { key: 'ArrowDown' })
    fireEvent.keyDown(formulaInput, { key: 'Enter' })

    expect(formulaInput.value).toBe('[[project-beta]]')
    expect(ironCalcMock.state.lastModel?.getCellContent(0, 1, 1)).toBe('[[project-beta]]')
  })

  it('inserts a clicked sheet wikilink autocomplete suggestion into the selected cell', async () => {
    render(
      <SheetEditor
        content={'---\ntype: Sheet\n---\nMetric,January'}
        entries={[
          makeEntry({ path: '/vault/sheet-prototype.md', filename: 'sheet-prototype.md', title: 'Sheet Prototype', isA: 'Sheet' }),
          makeEntry({ path: '/vault/sheet.md', filename: 'sheet.md', title: 'Sheet', isA: 'Type' }),
        ]}
        path="/vault/budget.md"
        sourceEntry={makeEntry({ path: '/vault/budget.md', filename: 'budget.md', title: 'Budget', isA: 'Sheet' })}
        documentRootPath="/vault"
        onContentChange={vi.fn()}
      />,
    )

    await screen.findByTestId('ironcalc-workbook')
    const formulaInput = screen.getByLabelText<HTMLInputElement>('Formula')
    focusFormulaInputForTest(formulaInput)
    formulaInput.value = '[[Shee'
    formulaInput.setSelectionRange(7, 7)
    fireEvent.input(formulaInput)

    expect(await screen.findByTestId('sheet-wikilink-autocomplete')).toBeInTheDocument()
    const suggestionButton = screen.getByText('Sheet Prototype').closest('button')
    expect(suggestionButton).not.toBeNull()
    if (!suggestionButton) throw new Error('Expected the wikilink suggestion button')
    fireEvent.pointerDown(suggestionButton)

    expect(formulaInput.value).toBe('[[sheet-prototype]]')
    expect(ironCalcMock.state.lastModel?.getCellContent(0, 1, 1)).toBe('[[sheet-prototype]]')
    expect(screen.queryByTestId('sheet-wikilink-autocomplete')).not.toBeInTheDocument()
  })

  it('opens note autocomplete from a formula wikilink trigger without styling the formula cell', async () => {
    render(
      <SheetEditor
        content={'---\ntype: Sheet\n---\nMetric,January'}
        entries={[
          makeEntry({
            path: '/vault/revenue-sheet.md',
            filename: 'revenue-sheet.md',
            title: 'Revenue Sheet',
            isA: 'Sheet',
          }),
        ]}
        path="/vault/budget.md"
        sourceEntry={makeEntry({ path: '/vault/budget.md', filename: 'budget.md', title: 'Budget' })}
        documentRootPath="/vault"
        onContentChange={vi.fn()}
      />,
    )

    await screen.findByTestId('ironcalc-workbook')
    const formulaInput = screen.getByLabelText<HTMLInputElement>('Formula')
    focusFormulaInputForTest(formulaInput)

    formulaInput.value = '=[['
    formulaInput.setSelectionRange(3, 3)
    fireEvent.input(formulaInput)

    expect(await screen.findByTestId('sheet-wikilink-autocomplete')).toBeInTheDocument()
    expect(screen.getByText('Revenue Sheet')).toBeInTheDocument()

    formulaInput.value = '=[[Rev'
    formulaInput.setSelectionRange(6, 6)
    fireEvent.input(formulaInput)
    fireEvent.keyDown(formulaInput, { key: 'Enter' })

    expect(formulaInput.value).toBe('=[[revenue-sheet]]')
    expect(ironCalcMock.state.lastModel?.styleUpdates).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ stylePath: 'font.color', value: '#155dff' }),
    ]))
  })

  it('does not open sheet wikilink autocomplete inside a quoted formula string', async () => {
    render(
      <SheetEditor
        content={'---\ntype: Sheet\n---\nMetric,January'}
        entries={[makeEntry({ title: 'Project Alpha' })]}
        path="/vault/budget.md"
        onContentChange={vi.fn()}
      />,
    )

    await screen.findByTestId('ironcalc-workbook')
    const formulaInput = screen.getByLabelText<HTMLInputElement>('Formula')
    focusFormulaInputForTest(formulaInput)

    formulaInput.value = '=CONCAT("[[Pr")'
    formulaInput.setSelectionRange(formulaInput.value.length, formulaInput.value.length)
    fireEvent.input(formulaInput)

    expect(screen.queryByTestId('sheet-wikilink-autocomplete')).not.toBeInTheDocument()
  })

  it('styles loaded wikilink cells without serializing default wikilink styling metadata', async () => {
    const onContentChange = vi.fn()
    const { unmount } = render(
      <SheetEditor
        content={'---\ntype: Sheet\n---\n[[project-alpha]],January'}
        path="/vault/budget.md"
        onContentChange={onContentChange}
      />,
    )

    await screen.findByTestId('ironcalc-workbook')

    expect(ironCalcMock.state.lastModel?.styleUpdates).toEqual(expect.arrayContaining([
      expect.objectContaining({ stylePath: 'font.color', value: '#155dff' }),
      expect.objectContaining({ stylePath: 'font.u', value: 'true' }),
    ]))

    unmount()

    expect(onContentChange).not.toHaveBeenCalled()
  })

  it('renders wikilink cells as note titles while preserving raw cell content', async () => {
    const entry = makeEntry({
      icon: '📈',
      path: '/vault/project-alpha.md',
      filename: 'project-alpha.md',
      title: 'Project Alpha',
    })

    render(
      <SheetEditor
        content={'---\ntype: Sheet\n---\n[[project-alpha]],January'}
        entries={[entry]}
        path="/vault/budget.md"
        sourceEntry={makeEntry({ path: '/vault/budget.md', filename: 'budget.md', title: 'Budget' })}
        onContentChange={vi.fn()}
      />,
    )

    await screen.findByTestId('ironcalc-workbook')

    expect(ironCalcMock.state.lastModel?.getCellContent(0, 1, 1)).toBe('[[project-alpha]]')
    expect(ironCalcMock.state.lastModel?.getFormattedCellValue(0, 1, 1)).toBe('📈 Project Alpha')
  })

  it('opens a wikilink target on command-click without changing raw cell content', async () => {
    const onNavigateWikilink = vi.fn()
    const onContentChange = vi.fn()
    const { unmount } = render(
      <SheetEditor
        content={'---\ntype: Sheet\n---\n[[project-alpha]],January'}
        entries={[
          makeEntry({ path: '/vault/project-alpha.md', filename: 'project-alpha.md', title: 'Project Alpha' }),
        ]}
        path="/vault/budget.md"
        sourceEntry={makeEntry({ path: '/vault/budget.md', filename: 'budget.md', title: 'Budget' })}
        onContentChange={onContentChange}
        onNavigateWikilink={onNavigateWikilink}
      />,
    )

    await screen.findByTestId('ironcalc-workbook')
    ironCalcMock.state.lastModel?.setUserInput(0, 1, 2, 'Updated January')
    markWorkbookDirtyForTest()
    const canvas = screen.getByTestId('mock-sheet-canvas')
    canvas.getBoundingClientRect = vi.fn(() => ({
      bottom: 500,
      height: 500,
      left: 0,
      right: 500,
      top: 0,
      width: 500,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }))

    fireEvent.pointerDown(canvas, { button: 0, buttons: 1, clientX: 40, clientY: 40, metaKey: true })

    expect(onContentChange).toHaveBeenCalledWith(
      '/vault/budget.md',
      '---\ntype: Sheet\n---\n[[project-alpha]],Updated January',
    )
    expect(onContentChange.mock.invocationCallOrder[0]).toBeLessThan(onNavigateWikilink.mock.invocationCallOrder[0])
    expect(onNavigateWikilink).toHaveBeenCalledWith('project-alpha')
    expect(ironCalcMock.state.lastModel?.getCellContent(0, 1, 1)).toBe('[[project-alpha]]')
    unmount()
  })

  it('keeps the workbook mounted and focused when formula autocomplete appears', async () => {
    render(
      <SheetEditor
        content={'---\ntype: Sheet\n---\nMetric,January'}
        path="/vault/budget.md"
        onContentChange={vi.fn()}
      />,
    )

    await screen.findByTestId('ironcalc-workbook')
    const formulaInput = screen.getByLabelText<HTMLInputElement>('Formula')
    const rendersBeforeAutocomplete = ironCalcMock.state.workbookRenders
    focusFormulaInputForTest(formulaInput)

    formulaInput.value = '=su'
    formulaInput.setSelectionRange(3, 3)
    fireEvent.input(formulaInput)

    await waitFor(() => {
      expect(document.querySelector('.sheet-formula-autocomplete')).not.toBeNull()
    })
    expect(ironCalcMock.state.workbookRenders).toBe(rendersBeforeAutocomplete)
    expect(document.activeElement).toBe(formulaInput)
  })

  it('keeps the keyboard-selected formula suggestion after keyup refreshes the autocomplete', async () => {
    const formulaInput = await openFormulaAutocomplete('=SU')
    fireEvent.keyDown(formulaInput, { key: 'ArrowDown' })
    fireEvent.keyUp(formulaInput, { key: 'ArrowDown' })
    fireEvent.keyDown(formulaInput, { key: 'Enter' })

    expect(formulaInput.value).toBe('=SUMIF(')
  })

  it('applies common formatting through the sheet context menu', async () => {
    render(
      <SheetEditor
        content={'---\ntype: Sheet\n---\nMetric,January'}
        path="/vault/budget.md"
        onContentChange={vi.fn()}
      />,
    )

    await screen.findByTestId('ironcalc-workbook')
    const editor = screen.getByTestId('sheet-editor')
    fireEvent.contextMenu(editor, { clientX: 32, clientY: 48 })
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Percentage' }))

    expect(ironCalcMock.state.lastModel?.styleUpdates.at(-1)).toEqual({
      range: { column: 1, height: 1, row: 1, sheet: 0, width: 1 },
      stylePath: 'num_fmt',
      value: '0.00%',
    })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('keeps a multi-cell range selected when opening the sheet context menu with right-click', async () => {
    render(
      <SheetEditor
        content={'---\ntype: Sheet\n---\nMetric,January\nRevenue,1200\nExpansion,1300'}
        path="/vault/budget.md"
        onContentChange={vi.fn()}
      />,
    )

    const workbookRoot = await screen.findByTestId('ironcalc-workbook')
    ironCalcMock.state.selectedView = {
      column: 2,
      left_column: 1,
      range: [2, 2, 4, 3],
      row: 2,
      sheet: 0,
      top_row: 1,
    }

    fireEvent.pointerDown(workbookRoot, { button: 2, buttons: 2 })
    fireEvent.contextMenu(workbookRoot, { clientX: 32, clientY: 48 })
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Percentage' }))

    expect(ironCalcMock.state.lastPointer).toBeNull()
    expect(ironCalcMock.state.lastModel?.styleUpdates.at(-1)).toEqual({
      range: { column: 2, height: 3, row: 2, sheet: 0, width: 2 },
      stylePath: 'num_fmt',
      value: '0.00%',
    })
  })

  it('applies row, column, freeze, and wrap actions through the sheet context menu', async () => {
    render(
      <SheetEditor
        content={'---\ntype: Sheet\n---\nMetric,January\nRevenue,1200\nExpansion,1300'}
        path="/vault/budget.md"
        onContentChange={vi.fn()}
      />,
    )

    const workbookRoot = await screen.findByTestId('ironcalc-workbook')
    ironCalcMock.state.selectedView = {
      column: 2,
      left_column: 1,
      range: [3, 2, 3, 2],
      row: 3,
      sheet: 0,
      top_row: 1,
    }

    const openMenu = async () => {
      fireEvent.contextMenu(workbookRoot, { clientX: 32, clientY: 48 })
      return screen.findByRole('menu')
    }

    await openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Insert 1 row below' }))
    expect(ironCalcMock.state.insertedRows).toEqual([{ row: 4, sheet: 0 }])
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()

    await openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Insert 1 column left' }))
    expect(ironCalcMock.state.insertedColumns).toEqual([{ column: 2, sheet: 0 }])

    await openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Freeze up to row 3' }))
    expect(ironCalcMock.state.lastModel?.getFrozenRowsCount()).toBe(3)

    await openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Freeze up to column B' }))
    expect(ironCalcMock.state.lastModel?.getFrozenColumnsCount()).toBe(2)

    await openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Wrap text' }))
    expect(ironCalcMock.state.lastModel?.styleUpdates.at(-1)).toEqual({
      range: { column: 2, height: 1, row: 3, sheet: 0, width: 1 },
      stylePath: 'alignment.wrap_text',
      value: 'true',
    })

    await openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete row 3' }))
    expect(ironCalcMock.state.deletedRows).toEqual([{ row: 3, sheet: 0 }])

    await openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete column B' }))
    expect(ironCalcMock.state.deletedColumns).toEqual([{ column: 2, sheet: 0 }])
  })
})
