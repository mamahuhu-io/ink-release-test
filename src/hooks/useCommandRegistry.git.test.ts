import { describe, it, expect, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useCommandRegistry, type CommandAction } from './useCommandRegistry'

function makeConfig(overrides: Record<string, unknown> = {}) {
  return {
    activeTabPath: '/vault/test.md',
    entries: [],
    modifiedCount: 0,
    onQuickOpen: vi.fn(),
    onCreateDocument: vi.fn(),
    onCreateDocumentOfType: vi.fn(),
    onSave: vi.fn(),
    onPastePlainText: vi.fn(),
    onOpenSettings: vi.fn(),
    onDeleteDocument: vi.fn(),
    onArchiveDocument: vi.fn(),
    onUnarchiveDocument: vi.fn(),
    onToggleOrganized: vi.fn(),
    onCommitPush: vi.fn(),
    onResolveConflicts: vi.fn(),
    onSetViewMode: vi.fn(),
    onToggleInspector: vi.fn(),
    onToggleDiff: vi.fn(),
    onToggleRawEditor: vi.fn(),
    documentWidth: 'normal',
    defaultDocumentWidth: 'normal',
    onSetDocumentWidth: vi.fn(),
    onSetDefaultDocumentWidth: vi.fn(),
    onToggleAIChat: vi.fn(),
    onOpenFolder: vi.fn(),
    activeDocumentModified: false,
    onZoomIn: vi.fn(),
    onZoomOut: vi.fn(),
    onZoomReset: vi.fn(),
    zoomLevel: 100,
    onSelect: vi.fn(),
    onCloseTab: vi.fn(),
    onGoBack: vi.fn(),
    onGoForward: vi.fn(),
    canGoBack: false,
    canGoForward: false,
    onCheckForUpdates: vi.fn(),
    onCreateType: vi.fn(),
    ...overrides,
  }
}

function findCommand(commands: CommandAction[], id: string): CommandAction | undefined {
  return commands.find(c => c.id === id)
}

function requireCommand(commands: CommandAction[], id: string): CommandAction {
  const command = findCommand(commands, id)
  if (!command) throw new Error(`Missing command: ${id}`)
  return command
}

describe('useCommandRegistry Git commands', () => {
  it('includes resolve-conflicts command in Git group', () => {
    const config = makeConfig()
    const { result } = renderHook(() => useCommandRegistry(config))
    const cmd = requireCommand(result.current, 'resolve-conflicts')
    expect(cmd).toBeDefined()
    expect(cmd.group).toBe('Git')
    expect(cmd.label).toBe('Resolve Conflicts')
  })

  it('resolve-conflicts is always enabled', () => {
    const config = makeConfig()
    const { result } = renderHook(() => useCommandRegistry(config))
    const cmd = requireCommand(result.current, 'resolve-conflicts')
    expect(cmd.enabled).toBe(true)
  })

  it('resolve-conflicts executes onResolveConflicts callback', () => {
    const onResolveConflicts = vi.fn()
    const config = makeConfig({ onResolveConflicts })
    const { result } = renderHook(() => useCommandRegistry(config))
    const cmd = requireCommand(result.current, 'resolve-conflicts')
    cmd.execute()
    expect(onResolveConflicts).toHaveBeenCalled()
  })

  it('resolve-conflicts has searchable keywords', () => {
    const config = makeConfig()
    const { result } = renderHook(() => useCommandRegistry(config))
    const cmd = requireCommand(result.current, 'resolve-conflicts')
    expect(cmd.keywords).toContain('conflict')
    expect(cmd.keywords).toContain('merge')
  })

  it('commit-push is enabled when modifiedCount > 0', () => {
    const config = makeConfig({ modifiedCount: 5 })
    const { result } = renderHook(() => useCommandRegistry(config))
    const cmd = requireCommand(result.current, 'commit-push')
    expect(cmd.enabled).toBe(true)
  })

  it('commit-push is disabled when modifiedCount is 0', () => {
    const config = makeConfig({ modifiedCount: 0 })
    const { result } = renderHook(() => useCommandRegistry(config))
    const cmd = requireCommand(result.current, 'commit-push')
    expect(cmd.enabled).toBe(false)
  })

  it('includes initialize-git command for non-git folders', () => {
    const onInitializeGit = vi.fn()
    const config = makeConfig({ hasGitRepository: false, onInitializeGit })
    const { result } = renderHook(() => useCommandRegistry(config))
    const cmd = requireCommand(result.current, 'initialize-git')

    expect(cmd).toBeDefined()
    expect(cmd.group).toBe('Git')
    expect(cmd.label).toBe('Initialize Git for Current Folder')
    expect(cmd.enabled).toBe(true)

    cmd.execute()
    expect(onInitializeGit).toHaveBeenCalledOnce()
  })

  it('hides remote git commands for non-git folders', () => {
    const config = makeConfig({ hasGitRepository: false, modifiedCount: 5 })
    const { result } = renderHook(() => useCommandRegistry(config))

    expect(findCommand(result.current, 'commit-push')).toBeUndefined()
    expect(findCommand(result.current, 'git-pull')).toBeUndefined()
    expect(findCommand(result.current, 'add-remote')).toBeUndefined()
    expect(findCommand(result.current, 'view-changes')).toBeUndefined()
  })

  it('hides all Git commands when Git features are disabled globally', () => {
    const config = makeConfig({ gitFeaturesEnabled: false, hasGitRepository: false, modifiedCount: 5 })
    const { result } = renderHook(() => useCommandRegistry(config))

    expect(findCommand(result.current, 'initialize-git')).toBeUndefined()
    expect(findCommand(result.current, 'commit-push')).toBeUndefined()
    expect(findCommand(result.current, 'git-pull')).toBeUndefined()
    expect(findCommand(result.current, 'add-remote')).toBeUndefined()
    expect(findCommand(result.current, 'view-changes')).toBeUndefined()
  })

  it('exposes a single pull command for all active repositories', () => {
    const onPull = vi.fn()
    const onPullRepository = vi.fn()
    const config = makeConfig({
      gitRepositories: [
        { path: '/vault/main', label: 'Main Vault', defaultForNewNotes: true },
        { path: '/vault/brian', label: 'Brian', defaultForNewNotes: false },
      ],
      onPull,
      onPullRepository,
    })
    const { result } = renderHook(() => useCommandRegistry(config))

    expect(findCommand(result.current, 'git-pull-0')).toBeUndefined()
    expect(findCommand(result.current, 'git-pull-1')).toBeUndefined()

    const pull = findCommand(result.current, 'git-pull')
    expect(pull?.label).toBe('Pull from Remote')
    pull?.execute()
    expect(onPull).toHaveBeenCalled()
    expect(onPullRepository).not.toHaveBeenCalled()
  })

  it('resolve-conflicts stays enabled across rerenders', () => {
    const config = makeConfig()
    const { result, rerender } = renderHook(
      (props) => useCommandRegistry(props),
      { initialProps: config },
    )
    expect(requireCommand(result.current, 'resolve-conflicts').enabled).toBe(true)

    rerender(makeConfig())
    expect(requireCommand(result.current, 'resolve-conflicts').enabled).toBe(true)
  })

})
