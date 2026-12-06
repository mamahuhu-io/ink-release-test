
interface StartupOnboardingState {
  status: string
  documentRootPath?: string
}

interface UseStartupScreenStateArgs {
  aiAgentsPromptVisible: boolean
  isDocumentWindow: boolean
  onboardingState: StartupOnboardingState
  runtimeMissingDocumentRootPath: string | null
  settingsLoaded: boolean
  showMcpSetupDialog: boolean
  telemetryConsent: boolean | null
  isDocumentIndexLoading: boolean
}

interface StartupScreenState {
  isStartupLoading: boolean
  isDocumentContentLoading: boolean
  shouldShowStartupScreen: boolean
}

interface ShouldShowStartupScreenArgs {
  aiAgentsPromptVisible: boolean
  isDocumentWindow: boolean
  isStartupLoading: boolean
  onboardingState: StartupOnboardingState
  runtimeMissingDocumentRootPath: string | null
  settingsLoaded: boolean
  showMcpSetupDialog: boolean
  telemetryConsent: boolean | null
}

function needsTelemetryConsent(
  isStartupLoading: boolean,
  settingsLoaded: boolean,
  telemetryConsent: boolean | null,
): boolean {
  return !isStartupLoading && settingsLoaded && telemetryConsent === null
}

function needsAiAgentsOnboarding(
  onboardingState: StartupOnboardingState,
  aiAgentsPromptVisible: boolean,
  showMcpSetupDialog: boolean,
): boolean {
  return onboardingState.status === 'ready' && aiAgentsPromptVisible && !showMcpSetupDialog
}

function shouldShowStartupScreenForState(options: ShouldShowStartupScreenArgs): boolean {
  const {
    aiAgentsPromptVisible,
    isDocumentWindow,
    isStartupLoading,
    onboardingState,
    runtimeMissingDocumentRootPath,
    settingsLoaded,
    showMcpSetupDialog,
    telemetryConsent,
  } = options
  if (isDocumentWindow) return false

  const startupReasons = [
    needsTelemetryConsent(isStartupLoading, settingsLoaded, telemetryConsent),
    Boolean(runtimeMissingDocumentRootPath),
    onboardingState.status === 'welcome',
    onboardingState.status === 'folder-missing',
    needsAiAgentsOnboarding(onboardingState, aiAgentsPromptVisible, showMcpSetupDialog),
  ]
  return startupReasons.some(Boolean)
}

function isDocumentContentLoading(
  isDocumentWindow: boolean,
  isStartupLoading: boolean,
  onboardingState: StartupOnboardingState,
  isDocumentIndexLoading: boolean,
): boolean {
  const readyDocumentIndexIsLoading = onboardingState.status === 'ready' && isDocumentIndexLoading
  return !isDocumentWindow && (isStartupLoading || readyDocumentIndexIsLoading)
}

export function useStartupScreenState(options: UseStartupScreenStateArgs): StartupScreenState {
  const {
    aiAgentsPromptVisible,
    isDocumentWindow,
    onboardingState,
    runtimeMissingDocumentRootPath,
    settingsLoaded,
    showMcpSetupDialog,
    telemetryConsent,
    isDocumentIndexLoading,
  } = options
  const isStartupLoading = !isDocumentWindow && onboardingState.status === 'loading'
  const shouldShowStartupScreen = shouldShowStartupScreenForState({
    aiAgentsPromptVisible,
    isDocumentWindow,
    isStartupLoading,
    onboardingState,
    runtimeMissingDocumentRootPath,
    settingsLoaded,
    showMcpSetupDialog,
    telemetryConsent,
  })
  const documentContentLoading = isDocumentContentLoading(isDocumentWindow, isStartupLoading, onboardingState, isDocumentIndexLoading)

  return {
    isStartupLoading,
    isDocumentContentLoading: documentContentLoading,
    shouldShowStartupScreen,
  }
}
