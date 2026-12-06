import { activateWorkbookRoot, focusFormulaInputForTest, getIronCalcMock, resetSheetEditorTestState } from './SheetEditor.testUtils'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SheetEditor } from './SheetEditor'


const ironCalcMock = getIronCalcMock()

describe('SheetEditor', () => {
  afterEach(() => {
    resetSheetEditorTestState()
  })

  it('keeps spreadsheet keyboard navigation from bubbling while the sheet is active', async () => {
    const onParentKeyDown = vi.fn()
    render(
      <fieldset onKeyDown={onParentKeyDown}>
        <SheetEditor
          content={'---\ntype: Sheet\n---\nMetric,January'}
          path="/vault/budget.md"
          onContentChange={vi.fn()}
        />
      </fieldset>,
    )

    const { workbookRoot } = await activateWorkbookRoot()
    fireEvent.keyDown(workbookRoot, { key: 'ArrowDown', shiftKey: true })

    expect(onParentKeyDown).not.toHaveBeenCalled()
  })

  it('releases spreadsheet keyboard capture after focusing outside the sheet', async () => {
    const onParentKeyDown = vi.fn()
    render(
      <fieldset onKeyDown={onParentKeyDown}>
        <SheetEditor
          content={'---\ntype: Sheet\n---\nMetric,January'}
          path="/vault/budget.md"
          onContentChange={vi.fn()}
        />
        <input aria-label="AI prompt" />
      </fieldset>,
    )

    await activateWorkbookRoot()
    const aiPrompt = screen.getByLabelText('AI prompt')
    act(() => {
      fireEvent.pointerDown(aiPrompt)
      aiPrompt.focus()
    })
    fireEvent.keyDown(aiPrompt, { key: 'a' })

    await waitFor(() => {
      expect(document.activeElement).toBe(aiPrompt)
    })
    expect(onParentKeyDown).toHaveBeenCalledTimes(1)
  })

  it('does not steal focus back from app panels after a sheet focus request', async () => {
    render(
      <div>
        <SheetEditor
          content={'---\ntype: Sheet\n---\nMetric,January'}
          path="/vault/budget.md"
          onContentChange={vi.fn()}
        />
        <input aria-label="Panel input" />
      </div>,
    )

    await screen.findByTestId('ironcalc-workbook')
    const editor = screen.getByTestId('sheet-editor')
    const panelInput = screen.getByLabelText('Panel input')
    act(() => {
      fireEvent.pointerDown(editor)
      panelInput.focus()
    })

    await waitFor(() => {
      expect(document.activeElement).toBe(panelInput)
    })
  })

  it('releases passive workbook focus claimed before the guard layout effect runs', async () => {
    ironCalcMock.state.focusBeforeGuardOnRender = true
    render(
      <SheetEditor
        content={'---\ntype: Sheet\n---\nMetric,January'}
        path="/vault/budget.md"
        onContentChange={vi.fn()}
      />,
    )

    await screen.findByTestId('ironcalc-workbook')

    await waitFor(() => {
      expect(document.activeElement).toBe(document.body)
    })
  })

  it('redirects passive workbook arrow navigation back to the global app handler', async () => {
    const windowKeyDown = vi.fn()
    window.addEventListener('keydown', windowKeyDown)

    try {
      render(
        <SheetEditor
          content={'---\ntype: Sheet\n---\nMetric,January'}
          path="/vault/budget.md"
          onContentChange={vi.fn()}
        />,
      )

      const workbookRoot = await screen.findByTestId('ironcalc-workbook')
      fireEvent.keyDown(workbookRoot, { code: 'ArrowDown', key: 'ArrowDown' })

      expect(windowKeyDown).toHaveBeenCalledTimes(1)
      expect(windowKeyDown.mock.calls[0]?.[0]).toMatchObject({ key: 'ArrowDown' })
    } finally {
      window.removeEventListener('keydown', windowKeyDown)
    }
  })

  it('promotes a passive sheet to grid-active focus when clicking a cell', async () => {
    const windowKeyDown = vi.fn()
    window.addEventListener('keydown', windowKeyDown)

    try {
      render(
        <div>
          <input aria-label="Note list focus" />
          <SheetEditor
            content={'---\ntype: Sheet\n---\nMetric,January'}
            path="/vault/budget.md"
            onContentChange={vi.fn()}
          />
        </div>,
      )

      const workbookRoot = await screen.findByTestId('ironcalc-workbook')
      const documentListFocus = screen.getByLabelText('Note list focus')
      const editor = screen.getByTestId('sheet-editor')

      act(() => {
        documentListFocus.focus()
      })
      act(() => {
        fireEvent.pointerDown(workbookRoot, {
          clientX: 320,
          clientY: 180,
          pageX: 320,
          pageY: 180,
        })
      })

      await waitFor(() => {
        expect(document.activeElement).toBe(workbookRoot)
        expect(editor).toHaveClass('sheet-editor--keyboard-active')
      })
      expect(ironCalcMock.state.selectedView).toEqual({
        column: 3,
        left_column: 1,
        range: [6, 3, 6, 3],
        row: 6,
        sheet: 0,
        top_row: 1,
      })

      fireEvent.keyDown(workbookRoot, { key: 'ArrowDown' })
      expect(windowKeyDown).not.toHaveBeenCalled()
    } finally {
      window.removeEventListener('keydown', windowKeyDown)
    }
  })

  it('does not steal focus from the active formula editor when clicking another cell', async () => {
    render(
      <SheetEditor
        content={'---\ntype: Sheet\n---\nMetric,January'}
        path="/vault/budget.md"
        onContentChange={vi.fn()}
      />,
    )

    const canvas = await screen.findByTestId('mock-sheet-canvas')
    const formulaInput = screen.getByLabelText<HTMLInputElement>('Formula')
    focusFormulaInputForTest(formulaInput)

    fireEvent.pointerDown(canvas)

    await waitFor(() => {
      expect(document.activeElement).toBe(formulaInput)
    })
  })

  it('starts editing the selected cell on Enter instead of moving down', async () => {
    render(
      <SheetEditor
        content={'---\ntype: Sheet\n---\nMetric,January'}
        path="/vault/budget.md"
        onContentChange={vi.fn()}
      />,
    )

    const { editor, workbookRoot } = await activateWorkbookRoot()
    fireEvent.keyDown(workbookRoot, { key: 'Enter' })

    expect(ironCalcMock.state.editStarts).toBe(1)
    expect(ironCalcMock.state.downMoves).toBe(0)
    expect(editor).toContainElement(document.activeElement)
  })

  it('returns from cell editing to grid focus before Escape releases the sheet', async () => {
    const windowKeyDown = vi.fn()
    window.addEventListener('keydown', windowKeyDown)

    try {
      render(
        <SheetEditor
          content={'---\ntype: Sheet\n---\nMetric,January'}
          path="/vault/budget.md"
          onContentChange={vi.fn()}
        />,
      )

      const { editor, workbookRoot } = await activateWorkbookRoot()
      const cellEditor = screen.getByLabelText<HTMLTextAreaElement>('Cell editor')

      cellEditor.focus()
      fireEvent.keyDown(cellEditor, { key: 'Escape' })

      await waitFor(() => {
        expect(document.activeElement).toBe(workbookRoot)
      })
      expect(editor).toHaveClass('sheet-editor--keyboard-active')

      fireEvent.keyDown(workbookRoot, { key: 'Escape' })

      await waitFor(() => {
        expect(document.activeElement).toBe(document.body)
      })
      expect(editor).toHaveClass('sheet-editor--passive')
      expect(windowKeyDown).not.toHaveBeenCalled()
    } finally {
      window.removeEventListener('keydown', windowKeyDown)
    }
  })

  it('clears the whole selected range on plain Delete and Backspace', async () => {
    render(
      <SheetEditor
        content={'---\ntype: Sheet\n---\nMetric,January'}
        path="/vault/budget.md"
        onContentChange={vi.fn()}
      />,
    )

    const { workbookRoot } = await activateWorkbookRoot()
    ironCalcMock.state.selectedView = {
      column: 2,
      left_column: 1,
      range: [2, 2, 4, 3],
      row: 4,
      sheet: 0,
      top_row: 1,
    }

    fireEvent.keyDown(workbookRoot, { key: 'Delete' })
    fireEvent.keyDown(workbookRoot, { key: 'Backspace' })

    expect(ironCalcMock.state.clearContentRanges).toEqual([
      { endColumn: 3, endRow: 4, sheet: 0, startColumn: 2, startRow: 2 },
      { endColumn: 3, endRow: 4, sheet: 0, startColumn: 2, startRow: 2 },
    ])
  })
})

const pointerCoordinateCases = [
    {
      canvasSize: null,
      expectedPointer: {
        clientX: 200,
        clientY: 140,
        pageX: 200,
        pageY: 140,
      },
      name: 'normalizes IronCalc pointer coordinates when app zoom is active',
      pointer: {
        clientX: 250,
        clientY: 190,
        pageX: 250,
        pageY: 190,
      },
      rect: {
        bottom: 440,
        height: 400,
        left: 100,
        right: 700,
        top: 40,
        width: 600,
        x: 100,
        y: 40,
      },
      zoom: '150%',
    },
    {
      canvasSize: {
        height: 860,
        width: 1600,
      },
      expectedPointer: {
        clientX: 592.5,
        clientY: 214.5,
        pageX: 592.5,
        pageY: 214.5,
      },
      name: 'uses the rendered canvas scale when normalizing zoomed pointer coordinates',
      pointer: {
        clientX: 474,
        clientY: 178,
        pageX: 474,
        pageY: 178,
      },
      rect: {
        bottom: 720,
        height: 688,
        left: 0,
        right: 1280,
        top: 32,
        width: 1280,
        x: 0,
        y: 32,
      },
      zoom: '80%',
    },
  ]

describe('SheetEditor', () => {
  afterEach(() => {
    resetSheetEditorTestState()
  })

  it('retints IronCalc selection chrome, squares its corners, expands borders, and hides the fill handle', async () => {
    render(
      <SheetEditor
        content={'---\ntype: Sheet\n---\nMetric,January'}
        path="/vault/budget.md"
        onContentChange={vi.fn()}
      />,
    )

    await screen.findByTestId('ironcalc-workbook')
    const outline = screen.getByTestId('mock-selection-outline')
    const rangeOutline = screen.getByTestId('mock-range-outline')
    const editingOutline = screen.getByTestId('mock-editing-outline')
    const handle = screen.getByTestId('mock-selection-handle')
    const formulaInput = screen.getByTestId('mock-formula-input')

    await waitFor(() => {
      expect(outline.style.borderTopColor).toBe('var(--accent-blue)')
    })
    expect(outline.style.borderRightColor).toBe('var(--accent-blue)')
    expect(outline.style.borderBottomColor).toBe('var(--accent-blue)')
    expect(outline.style.borderLeftColor).toBe('var(--accent-blue)')
    expect(outline.style.boxSizing).toBe('border-box')
    expect(outline.style.width).toBe('104px')
    expect(outline.style.height).toBe('24px')
    expect(outline.style.borderRadius).toBe('0px')
    expect(outline.style.boxShadow).toBe('')
    expect(rangeOutline.style.borderTopColor).toBe('var(--accent-blue)')
    expect(rangeOutline.style.borderRightColor).toBe('var(--accent-blue)')
    expect(rangeOutline.style.borderBottomColor).toBe('var(--accent-blue)')
    expect(rangeOutline.style.borderLeftColor).toBe('var(--accent-blue)')
    expect(rangeOutline.style.backgroundColor).toBe('var(--accent-blue-light)')
    expect(rangeOutline.style.boxSizing).toBe('border-box')
    expect(rangeOutline.style.width).toBe('102px')
    expect(rangeOutline.style.height).toBe('62px')
    expect(rangeOutline.style.borderRadius).toBe('0px')
    expect(editingOutline.style.borderTopColor).toBe('var(--accent-blue)')
    expect(editingOutline.style.borderRightColor).toBe('var(--accent-blue)')
    expect(editingOutline.style.borderBottomColor).toBe('var(--accent-blue)')
    expect(editingOutline.style.borderLeftColor).toBe('var(--accent-blue)')
    expect(editingOutline.style.boxSizing).toBe('border-box')
    expect(editingOutline.style.left).toBe('9px')
    expect(editingOutline.style.top).toBe('19px')
    expect(editingOutline.style.width).toBe('106px')
    expect(editingOutline.style.height).toBe('26px')
    expect(editingOutline.style.borderRadius).toBe('0px')
    expect(handle.style.visibility).toBe('hidden')
    expect(handle.style.pointerEvents).toBe('none')
    expect(formulaInput.style.caretColor).toBe('var(--accent-blue)')
  })

  it.each(pointerCoordinateCases)('$name', async ({ canvasSize, expectedPointer, pointer, rect, zoom }) => {
    const originalGetComputedStyle = window.getComputedStyle.bind(window)
    const getComputedStyleSpy = vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudoElement) => {
      const style = originalGetComputedStyle(element, pseudoElement)
      if (element === document.documentElement) {
        Object.defineProperty(style, 'zoom', {
          configurable: true,
          value: zoom,
        })
      }
      return style
    })

    try {
      render(
        <SheetEditor
          content={'---\ntype: Sheet\n---\nMetric,January'}
          path="/vault/budget.md"
          onContentChange={vi.fn()}
        />,
      )

      const workbookRoot = await screen.findByTestId('ironcalc-workbook')
      const canvas = screen.getByTestId('mock-sheet-canvas')
      if (canvasSize) {
        Object.defineProperty(canvas, 'clientWidth', {
          configurable: true,
          value: canvasSize.width,
        })
        Object.defineProperty(canvas, 'clientHeight', {
          configurable: true,
          value: canvasSize.height,
        })
      }
      canvas.getBoundingClientRect = () => ({
        ...rect,
        toJSON: () => ({}),
      })

      fireEvent.pointerDown(workbookRoot, {
        ...pointer,
        pointerId: 1,
        pointerType: 'mouse',
      })

      expect(ironCalcMock.state.lastPointer).toEqual(expectedPointer)
    } finally {
      getComputedStyleSpy.mockRestore()
    }
  })

  it('refreshes the workbook when app zoom changes', async () => {
    render(
      <SheetEditor
        content={'---\ntype: Sheet\n---\nMetric,January'}
        path="/vault/budget.md"
        onContentChange={vi.fn()}
      />,
    )

    await screen.findByTestId('ironcalc-workbook')
    const editor = screen.getByTestId('sheet-editor')
    const rendersBeforeZoom = ironCalcMock.state.workbookRenders
    const originalGetComputedStyle = window.getComputedStyle.bind(window)
    const getComputedStyleSpy = vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudoElement) => {
      const style = originalGetComputedStyle(element, pseudoElement)
      if (element === document.documentElement) {
        Object.defineProperty(style, 'zoom', {
          configurable: true,
          value: '80%',
        })
      }
      return style
    })

    try {
      fireEvent(window, new Event('ink:zoom-change'))

      await waitFor(() => {
        expect(ironCalcMock.state.workbookRenders).toBeGreaterThan(rendersBeforeZoom)
      })
      expect(editor.style.width).toBe('')
      expect(editor.style.height).toBe('')
      expect(editor.style.flex).toBe('')
    } finally {
      getComputedStyleSpy.mockRestore()
    }
  })
})
