import { useCreateBlockNote } from '@blocknote/react'
import { fireEvent, render, renderHook, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { EditorRightPanel } from './EditorRightPanel'
import { DocumentInspector } from './DocumentInspector'
import { useAiPanelController } from './useAiPanelController'

vi.mock('./useAiPanelController', () => ({ useAiPanelController: vi.fn(() => ({ handleNewChat: vi.fn() })) }))

it('does not initialize the legacy AI controller when the editor side panel is closed', () => {
  const { result } = renderHook(() => useCreateBlockNote())
  render(<EditorRightPanel inspectorCollapsed inspectorWidth={320} editor={result.current}
    inspectorEntry={null} inspectorContent={null} entries={[]} gitHistory={[]} documentRootPath="/docs"
    onToggleInspector={vi.fn()} onNavigateWikilink={vi.fn()} onViewCommitDiff={vi.fn()} />)
  expect(useAiPanelController).not.toHaveBeenCalled()
})

it('opens document history and closes it without knowledge metadata props', () => {
  const onToggle = vi.fn()
  const onViewCommitDiff = vi.fn()
  const commit = { hash: 'abc123def456', shortHash: 'abc123', message: 'Save document', author: 'Test', date: 1 }
  render(<DocumentInspector collapsed={false} onToggle={onToggle} entry={null}
    gitHistory={[commit]} onViewCommitDiff={onViewCommitDiff} />)
  fireEvent.click(screen.getByRole('button', { name: /Save document/ }))
  expect(onViewCommitDiff).toHaveBeenCalledWith(commit.hash)
  fireEvent.click(screen.getByRole('button', { name: 'Close' }))
  expect(onToggle).toHaveBeenCalledTimes(1)
})
