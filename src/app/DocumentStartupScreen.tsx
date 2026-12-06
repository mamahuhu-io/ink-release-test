import { StartupScreen } from '../components/StartupScreen'
import type { DocumentApplicationOptions } from './documentSurfaceTypes'

export function DocumentStartupScreen(options: DocumentApplicationOptions) {
  const { documentFiles, aiAgentsOnboarding, aiAgentsStatus, isStartupLoading, appLocale, documentWindowParams, onboarding, runtimeMissingDocumentRootPath, saveSettings, settings, settingsLoaded, mcpSetupDialog, setToastMessage, toastMessage } = options
  return (
      <StartupScreen
        onCreateDocument={() => {
          const drafts = options.draftWorkspace
          if (drafts) void drafts.create(undefined, 'welcome').catch(drafts.report)
          else options.documentActions.handleCreateDocumentImmediate()
        }}
        onOpenDocument={documentFiles.openFile}
        aiAgentsOnboarding={aiAgentsOnboarding}
        aiAgentsStatus={aiAgentsStatus}
        isStartupLoading={isStartupLoading}
        locale={appLocale}
        documentWindowParams={documentWindowParams}
        onboarding={onboarding}
        runtimeMissingDocumentRootPath={runtimeMissingDocumentRootPath}
        saveSettings={saveSettings}
        settings={settings}
        settingsLoaded={settingsLoaded}
        showMcpSetupDialog={mcpSetupDialog.open}
        setToastMessage={setToastMessage}
        toastMessage={toastMessage}
      />
  )
}
