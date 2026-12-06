import type { SearchPanel as SearchPanelComponent } from './SearchPanel'
import type { AppAiWorkspaceSurface as AppAiWorkspaceSurfaceComponent } from './AppAiWorkspaceSurface'
import type { CommitDialog as CommitDialogComponent } from './CommitDialog'
import type { McpSetupDialog as McpSetupDialogComponent } from './McpSetupDialog'
import type { FeedbackDialog as FeedbackDialogComponent } from './FeedbackDialog'
import type { SettingsPanel as SettingsPanelComponent } from './SettingsPanel'
import { lazy, Suspense, useEffect, useState, type ComponentProps, type ComponentType } from 'react'

/** Load on first use, then preserve the surface's existing close/reopen state. */
function deferredSurface<Props extends { open: boolean }>(load: () => Promise<{ default: ComponentType<Props> }>) {
  const Surface = lazy(load)
  return function DeferredSurface(props: Props) {
    const [opened, setOpened] = useState(props.open)
    useEffect(() => { if (props.open) setOpened(true) }, [props.open])
    if (!opened && !props.open) return null
    return <Suspense fallback={null}><Surface {...props} /></Suspense>
  }
}

export const SettingsPanel = deferredSurface<ComponentProps<typeof SettingsPanelComponent>>(() => import('./SettingsPanel').then(module => ({ default: module.SettingsPanel })))
export const FeedbackDialog = deferredSurface<ComponentProps<typeof FeedbackDialogComponent>>(() => import('./FeedbackDialog').then(module => ({ default: module.FeedbackDialog })))
export const McpSetupDialog = deferredSurface<ComponentProps<typeof McpSetupDialogComponent>>(() => import('./McpSetupDialog').then(module => ({ default: module.McpSetupDialog })))
export const CommitDialog = deferredSurface<ComponentProps<typeof CommitDialogComponent>>(() => import('./CommitDialog').then(module => ({ default: module.CommitDialog })))
export const AppAiWorkspaceSurface = deferredSurface<ComponentProps<typeof AppAiWorkspaceSurfaceComponent>>(() => import('./AppAiWorkspaceSurface').then(module => ({ default: module.AppAiWorkspaceSurface })))

const WorkspaceWindow = lazy(() => import('./AiWorkspaceWindowApp').then(module => ({ default: module.AiWorkspaceWindowApp })))
export function AiWorkspaceWindowApp() {
  return <Suspense fallback={null}><WorkspaceWindow /></Suspense>
}

export const SearchPanel = deferredSurface<ComponentProps<typeof SearchPanelComponent>>(() => import('./SearchPanel').then(module => ({ default: module.SearchPanel })))
