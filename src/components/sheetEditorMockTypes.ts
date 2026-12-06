export interface MockCellStyle {
  alignment?: {
    horizontal?: string
    vertical?: string
    wrap_text?: boolean
  }
  border: {
    bottom?: { color?: string; style?: string }
    left?: { color?: string; style?: string }
    right?: { color?: string; style?: string }
    top?: { color?: string; style?: string }
  }
  fill: {
    fg_color?: string
    pattern_type: string
  }
  font: {
    b?: boolean
    color: string
    i?: boolean
    strike?: boolean
    sz: number
    u?: boolean
  }
  num_fmt: string
}

export type SheetIndex = number

export type RowIndex = number

export type ColumnIndex = number

type ScreenCoordinate = number

export interface CellRange {
  endColumn: ColumnIndex
  endRow: RowIndex
  sheet: SheetIndex
  startColumn: ColumnIndex
  startRow: RowIndex
}

interface ColumnMutation {
  column: ColumnIndex
  sheet: SheetIndex
}

interface RowMutation {
  row: RowIndex
  sheet: SheetIndex
}

interface PointerSnapshot {
  clientX: ScreenCoordinate
  clientY: ScreenCoordinate
  pageX: ScreenCoordinate
  pageY: ScreenCoordinate
}

export interface SelectedView {
  column: ColumnIndex
  left_column: ColumnIndex
  range: [RowIndex, ColumnIndex, RowIndex, ColumnIndex]
  row: RowIndex
  sheet: SheetIndex
  top_row: RowIndex
}

export interface StyleRange {
  column: ColumnIndex
  height: number
  row: RowIndex
  sheet: SheetIndex
  width: number
}

export interface StyleUpdate {
  range: StyleRange
  stylePath: string
  value: string
}

export interface MockSheetModel {
  readonly clearFormattingRanges: CellRange[]
  readonly styleUpdates: StyleUpdate[]
  deleteColumn(sheet: SheetIndex, column: ColumnIndex): void
  deleteRow(sheet: SheetIndex, row: RowIndex): void
  evaluate(): void
  free(): void
  getCellContent(sheet: SheetIndex, row: RowIndex, column: ColumnIndex): string
  getCellStyle(sheet: SheetIndex, row: RowIndex, column: ColumnIndex): MockCellStyle
  getColumnWidth(): number
  getColumnsWithData(sheet: SheetIndex, row: RowIndex): Int32Array
  getFormattedCellValue(sheet: SheetIndex, row: RowIndex, column: ColumnIndex): string
  getFrozenColumnsCount(): number
  getFrozenRowsCount(): number
  getRawCellContent(sheet: SheetIndex, row: RowIndex, column: ColumnIndex): string
  getRowHeight(): number
  getRowsWithData(sheet: SheetIndex, column: ColumnIndex): Int32Array
  getSelectedSheet(): SheetIndex
  getSelectedView(): SelectedView
  getShowGridLines(): boolean
  insertColumn(sheet: SheetIndex, column: ColumnIndex): void
  insertRow(sheet: SheetIndex, row: RowIndex): void
  pauseEvaluation(): void
  rangeClearContents(...rangeArgs: SheetRangeArgs): void
  rangeClearFormatting(...rangeArgs: SheetRangeArgs): void
  resumeEvaluation(): void
  setAreaWithBorder(
    range: { column: ColumnIndex; row: RowIndex },
    borderArea: { item: { color?: string; style: string }; type: string },
  ): void
  setColumnsWidth(): void
  setFrozenColumnsCount(sheet: SheetIndex, count: ColumnIndex): void
  setFrozenRowsCount(sheet: SheetIndex, count: RowIndex): void
  setSelectedCell(row: RowIndex, column: ColumnIndex): void
  setRowsHeight(): void
  setSelectedSheet(): void
  setTopLeftVisibleCell(topRow: RowIndex, leftColumn: ColumnIndex): void
  setShowGridLines(sheet: SheetIndex, show: boolean): void
  setUserInput(sheet: SheetIndex, row: RowIndex, column: ColumnIndex, input: string): void
  updateRangeStyle(range: StyleRange, stylePath: string, value: string): void
}

export interface SheetEditorMockState {
  clearContentRanges: CellRange[]
  columnsWithDataCalls: number
  deletedColumns: ColumnMutation[]
  deletedRows: RowMutation[]
  downMoves: number
  editStarts: number
  focusBeforeGuardOnRender: boolean
  freedModels: Set<MockSheetModel>
  insertedColumns: ColumnMutation[]
  insertedRows: RowMutation[]
  lastModel: MockSheetModel | null
  lastPointer: PointerSnapshot | null
  modelConstructs: number
  rowsWithDataCalls: number
  selectedView: SelectedView
  workbookRenderGate: Promise<void> | null
  workbookRenderError: unknown
  workbookRenders: number
}

export type SheetRangeArgs = [
  sheet: SheetIndex,
  startRow: RowIndex,
  startColumn: ColumnIndex,
  endRow: RowIndex,
  endColumn: ColumnIndex,
]
