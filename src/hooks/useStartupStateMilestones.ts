import { useEffect } from 'react'
import { markStartupPhase } from '../lib/startupPerformance'

interface StartupStateMilestonesOptions {
  isDocumentContentLoading: boolean
  onboardingStatus: string
  settingsLoaded: boolean
  documentRootListLoaded: boolean
}

function markReadyStateMilestones(options: StartupStateMilestonesOptions): void {
  if (options.settingsLoaded) markStartupPhase('settings_loaded')
  if (options.documentRootListLoaded) markStartupPhase('document_locations_loaded')
  if (options.onboardingStatus === 'ready') markStartupPhase('onboarding_ready')
}

export function useStartupStateMilestones(options: StartupStateMilestonesOptions): void {
  useEffect(() => { markReadyStateMilestones(options); }, [options])

  useEffect(() => {
    if (options.isDocumentContentLoading || options.onboardingStatus !== 'ready') return

    let paintFrame = 0
    const commitFrame = requestAnimationFrame(() => {
      paintFrame = requestAnimationFrame(() => markStartupPhase('app_interactive'))
    })
    return () => {
      cancelAnimationFrame(commitFrame)
      cancelAnimationFrame(paintFrame)
    }
  }, [options.isDocumentContentLoading, options.onboardingStatus])
}
