import { AiAgentsOnboardingPrompt } from './AiAgentsOnboardingPrompt'
import { TelemetryConsentDialog } from './TelemetryConsentDialog'
import { Toast } from './Toast'
import { DocumentWelcomeScreen } from './DocumentWelcomeScreen'
import type { useAiAgentsOnboarding } from '../hooks/useAiAgentsOnboarding'
import type { useAiAgentsStatus } from '../hooks/useAiAgentsStatus'
import type { useOnboarding } from '../hooks/useOnboarding'
import type { Settings } from '../types'
import type { DocumentWindowParams } from '../utils/windowMode'
import type { AppLocale } from '../lib/i18n'

type OnboardingState = ReturnType<typeof useOnboarding>
type AiAgentsOnboardingState = ReturnType<typeof useAiAgentsOnboarding>

export interface StartupScreenParams {
  onOpenDocument?: () => void
  onCreateDocument?: () => void
  aiAgentsOnboarding: AiAgentsOnboardingState
  aiAgentsStatus: ReturnType<typeof useAiAgentsStatus>
  isStartupLoading: boolean
  locale?: AppLocale
  documentWindowParams: DocumentWindowParams | null
  onboarding: OnboardingState
  runtimeMissingDocumentRootPath: string | null
  saveSettings: (
    settings: Settings,
    onComplete?: (succeeded: boolean) => void,
  ) => Promise<void>
  settings: Settings
  settingsLoaded: boolean
  showMcpSetupDialog: boolean
  setToastMessage: (message: string | null) => void
  toastMessage: string | null
}

function shouldShowTelemetryConsent(params: StartupScreenParams): boolean {
  return !params.documentWindowParams
    && !params.isStartupLoading
    && params.settingsLoaded
    && params.settings.telemetry_consent === null
}

function shouldShowWelcomeView(params: StartupScreenParams): boolean {
  return !params.documentWindowParams
    && (
      Boolean(params.runtimeMissingDocumentRootPath)
      || params.onboarding.state.status === 'welcome'
      || params.onboarding.state.status === 'folder-missing'
    )
}

function welcomeOnboardingState(params: StartupScreenParams): OnboardingState {
  if (params.runtimeMissingDocumentRootPath) {
    return {
      ...params.onboarding,
      state: {
        status: 'folder-missing' as const,
        documentRootPath: params.runtimeMissingDocumentRootPath,
      },
    }
  }
  return params.onboarding
}

function shouldShowAiAgentsOnboarding(params: StartupScreenParams): boolean {
  return !params.documentWindowParams
    && params.onboarding.state.status === 'ready'
    && params.aiAgentsOnboarding.showPrompt
    && !params.showMcpSetupDialog
}

function WelcomeView({ onboarding, locale, onOpenDocument, onCreateDocument }: { onCreateDocument?: () => void; onOpenDocument?: () => void; onboarding: OnboardingState; locale?: AppLocale }) {
  const state = onboarding.state
  return (
    <div className="app-shell">
      <DocumentWelcomeScreen
        onCreateDocument={onCreateDocument}
        onOpenDocument={onOpenDocument}
        missingPath={state.status === 'folder-missing' ? state.documentRootPath : undefined}
        locale={locale}
        onCreateFolder={onboarding.handleCreateFolder}
        onOpenFolder={onboarding.handleOpenFolder}
        creatingFolder={onboarding.creating}
        error={onboarding.error}
      />
    </div>
  )
}

function AiAgentsOnboardingView({
  locale,
  statuses,
  onContinue,
}: {
  statuses: ReturnType<typeof useAiAgentsStatus>
  locale?: AppLocale
  onContinue: () => void
}) {
  return (
    <div className="app-shell">
      <AiAgentsOnboardingPrompt statuses={statuses} locale={locale} onContinue={onContinue} />
    </div>
  )
}

export function StartupScreen(params: StartupScreenParams) {
  if (shouldShowTelemetryConsent(params)) {
    return (
      <TelemetryConsentDialog
        locale={params.locale}
        onAccept={() => new Promise((resolve) => {
          const id = crypto.randomUUID()
          void params.saveSettings({
            ...params.settings,
            telemetry_consent: true,
            crash_reporting_enabled: true,
            analytics_enabled: true,
            anonymous_id: id,
          }, resolve)
        })}
        onDecline={() => new Promise((resolve) => {
          void params.saveSettings({
            ...params.settings,
            telemetry_consent: false,
            crash_reporting_enabled: false,
            analytics_enabled: false,
            anonymous_id: null,
          }, resolve)
        })}
      />
    )
  }

  if (shouldShowWelcomeView(params)) {
    return (
      <WelcomeView
        onCreateDocument={params.onCreateDocument}
        onOpenDocument={params.onOpenDocument}
        onboarding={welcomeOnboardingState(params)}
        locale={params.locale}
      />
    )
  }

  if (!shouldShowAiAgentsOnboarding(params)) return null
  return (
    <>
      <AiAgentsOnboardingView
        statuses={params.aiAgentsStatus}
        locale={params.locale}
        onContinue={params.aiAgentsOnboarding.dismissPrompt}
      />
      <Toast locale={params.locale} message={params.toastMessage} onDismiss={() => params.setToastMessage(null)} />
    </>
  )
}
