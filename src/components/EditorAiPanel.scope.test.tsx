import { useCreateBlockNote } from '@blocknote/react'
import { act, render, renderHook } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { EditorAiPanel } from './EditorAiPanel'
import { AiPanelView } from './AiPanel'
import { streamAiAgent } from '../utils/streamAiAgent'
import { makeEntry } from '../test-utils/documentListTestUtils'

vi.mock('./AiPanel', () => ({ AiPanelView: vi.fn(() => null) }))
vi.mock('../lib/agentDocsPath', () => ({ getAgentDocsPath: vi.fn(async () => undefined) }))
vi.mock('../utils/streamAiAgent', () => ({ streamAiAgent: vi.fn(async () => {}) }))

beforeEach(() => { vi.clearAllMocks() })

function activeController() {
  const call = vi.mocked(AiPanelView).mock.calls.at(-1)
  if (!call) throw new Error('Editor AI panel did not render')
  return call[0].controller
}

it('sends an exact-file scope through the actual editor controller and retains it across navigation', async () => {
  const { result } = renderHook(() => useCreateBlockNote())
  const options = {
    showAIChat: true, inspectorCollapsed: true, inspectorWidth: 320, editor: result.current,
    inspectorContent: 'Document body', entries: [], gitHistory: [], documentRootPath: '/navigation',
    documentRootPaths: ['/navigation', '/another'], defaultAiAgent: 'codex' as const,
    onToggleInspector: vi.fn(), onNavigateWikilink: vi.fn(), onViewCommitDiff: vi.fn(),
  }
  const first = makeEntry({ path: '/chosen/file.md' })
  const view = render(<EditorAiPanel {...options} inspectorEntry={first} />)
  await act(async () => { await activeController().agent.sendMessage('Edit this document') })
  expect(streamAiAgent).toHaveBeenLastCalledWith(expect.objectContaining({
    documentRootPath: '/chosen', allowedRoots: ['/chosen/file.md'], writableRoots: ['/chosen/file.md'],
  }))
  const second = makeEntry({ path: '/different/second.md' })
  view.rerender(<EditorAiPanel {...options} inspectorEntry={second} />)
  await act(async () => { await activeController().agent.sendMessage('Continue') })
  expect(streamAiAgent).toHaveBeenLastCalledWith(expect.objectContaining({
    documentRootPath: '/chosen', allowedRoots: ['/chosen/file.md'], writableRoots: ['/chosen/file.md'],
  }))
  act(() => { activeController().handleNewChat() })
  await act(async () => { await activeController().agent.sendMessage('Start again') })
  expect(streamAiAgent).toHaveBeenLastCalledWith(expect.objectContaining({
    documentRootPath: '/different', allowedRoots: ['/different/second.md'], writableRoots: ['/different/second.md'],
  }))
})
