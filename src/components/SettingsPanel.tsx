import { Fragment } from 'react';
import { AiAgentSettingsSection } from './SettingsAiSection';
import { AppearanceSettingsSection } from './AppearanceSettingsSection';
import { X } from '@phosphor-icons/react';
import { createMissingAiAgentsStatus, type AiAgentsStatus } from '../lib/aiAgents';
import { normalizeAiModelProviders, resolveAiTarget, type AiModelProvider } from '../lib/aiTargets';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { GitProviderId, Settings } from '../types';
import { APP_LOCALES, SYSTEM_UI_LANGUAGE, createTranslator, localeDisplayName, resolveEffectiveLocale, serializeUiLanguagePreference, type AppLocale, type UiLanguagePreference } from '../lib/i18n';
import { applyThemeSelectionToDocument, DEFAULT_THEME_MODE, readStoredThemeMode, type ThemeMode, writeStoredThemeMode } from '../lib/themeMode';
import { normalizeReleaseChannel, serializeReleaseChannel, type ReleaseChannel } from '../lib/releaseChannel';
import { shouldHideGitignoredFiles } from '../lib/gitignoredVisibility';
import { areGitFeaturesEnabled } from '../lib/gitSettings';
import { areAiFeaturesEnabled } from '../lib/aiFeatures';
import { areAutomaticUpdateChecksEnabled } from '../lib/automaticUpdateChecks';
import { trackAllDocumentsVisibilityChanged } from '../lib/productAnalytics';
import { GitSettingsSection } from './GitSettingsSection';
import { PrivacySettingsSection } from './PrivacySettingsSection';
import { SettingsBodyNav } from './SettingsBodyNav';
import { SectionHeading, SelectControl, SettingsGroup, SettingsRow, SettingsSection } from './SettingsControls';
import { SettingsFooter } from './SettingsFooter';
import { resolveAllDocumentsFileVisibility, settingsWithAllDocumentsFileVisibility, type AllDocumentsFileVisibility } from '../utils/allDocumentsFileVisibility';
import { DEFAULT_DOCUMENT_WIDTH_MODE, normalizeDocumentWidthMode } from '../utils/documentWidth';
import { DEFAULT_DATE_DISPLAY_FORMAT, normalizeDateDisplayFormat, type DateDisplayFormat } from '../utils/dateDisplay';
import { Button } from './ui/button';
import type { DocumentWidthMode } from '../types';
import { SETTINGS_SECTION_IDS } from './settingsSectionIds';
import { trackSettingsPreferenceChanges, trackTelemetryConsentChange } from './settingsPreferenceTracking';
import { useSettingsPanelAutofocus, useSettingsPanelFocusTrap } from './useSettingsPanelFocus';
import { registerMacosDismissableEscapeSurface } from '../utils/macosDismissableEscapeSurface';
interface SettingsPanelProps {
    open: boolean;
    settings: Settings;
    aiAgentsStatus?: AiAgentsStatus;
    initialSectionId?: string | null;
    locale?: AppLocale;
    systemLocale?: AppLocale;
    onSave: (settings: Settings) => void;
    onCopyMcpConfig?: () => void;
    hasGitRepository?: boolean;
    documentRootPath?: string;
    onClose: () => void;
}
interface SettingsDraft {
    pullInterval: number;
    gitFeaturesEnabled: boolean;
    gitProvider: GitProviderId;
    gitWslDistro: string | null;
    autoGitEnabled: boolean;
    autoGitAiCommitMessagesEnabled: boolean;
    autoGitIdleThresholdSeconds: number;
    autoGitInactiveThresholdSeconds: number;
    aiFeaturesEnabled: boolean;
    defaultAiTarget: string;
    aiModelProviders: AiModelProvider[];
    releaseChannel: ReleaseChannel;
    automaticUpdateChecksEnabled: boolean;
    themeMode: ThemeMode;
    uiLanguage: UiLanguagePreference;
    dateDisplayFormat: DateDisplayFormat;
    defaultDocumentWidth: DocumentWidthMode;
    hideGitignoredFiles: boolean;
    allDocumentsFileVisibility: AllDocumentsFileVisibility;
    persistedWorkspacePreference: boolean;
    crashReporting: boolean;
    analytics: boolean;
}
interface SettingsBodyProps {
    t: Translate;
    pullInterval: number;
    setPullInterval: (value: number) => void;
    gitFeaturesEnabled: boolean;
    setGitFeaturesEnabled: (value: boolean) => void;
    gitProvider: GitProviderId;
    setGitProvider: (value: GitProviderId) => void;
    gitWslDistro: string | null;
    setGitWslDistro: (value: string | null) => void;
    hasGitRepository: boolean;
    documentRootPath: string;
    autoGitEnabled: boolean;
    setAutoGitEnabled: (value: boolean) => void;
    autoGitAiCommitMessagesEnabled: boolean;
    setAutoGitAiCommitMessagesEnabled: (value: boolean) => void;
    autoGitIdleThresholdSeconds: number;
    setAutoGitIdleThresholdSeconds: (value: number) => void;
    autoGitInactiveThresholdSeconds: number;
    setAutoGitInactiveThresholdSeconds: (value: number) => void;
    aiFeaturesEnabled: boolean;
    setAiFeaturesEnabled: (value: boolean) => void;
    aiAgentsStatus: AiAgentsStatus;
    defaultAiTarget: string;
    setDefaultAiTarget: (value: string) => void;
    aiModelProviders: AiModelProvider[];
    setAiModelProviders: (value: AiModelProvider[]) => void;
    onCopyMcpConfig?: () => void;
    themeMode: ThemeMode;
    setThemeMode: (value: ThemeMode) => void;
    uiLanguage: UiLanguagePreference;
    setUiLanguage: (value: UiLanguagePreference) => void;
    dateDisplayFormat: DateDisplayFormat;
    setDateDisplayFormat: (value: DateDisplayFormat) => void;
    defaultDocumentWidth: DocumentWidthMode;
    setDefaultDocumentWidth: (value: DocumentWidthMode) => void;
    locale: AppLocale;
    systemLocale: AppLocale;
    hideGitignoredFiles: boolean;
    setHideGitignoredFiles: (value: boolean) => void;
    allDocumentsFileVisibility: AllDocumentsFileVisibility;
    setAllDocumentsFileVisibility: (value: AllDocumentsFileVisibility) => void;
    persistedWorkspacePreference: boolean;
    setPersistedWorkspacePreference: (value: boolean) => void;
    crashReporting: boolean;
    setCrashReporting: (value: boolean) => void;
    analytics: boolean;
    setAnalytics: (value: boolean) => void;
}
const PULL_INTERVAL_OPTIONS = [1, 2, 5, 10, 15, 30] as const;
const DEFAULT_AUTOGIT_IDLE_THRESHOLD_SECONDS = 90;
const DEFAULT_AUTOGIT_INACTIVE_THRESHOLD_SECONDS = 30;
type Translate = ReturnType<typeof createTranslator>;
function isSaveShortcut(event: {
    ctrlKey: boolean;
    key: string;
    metaKey: boolean;
}): boolean {
    return event.key === 'Enter' && (event.metaKey || event.ctrlKey);
}
function gitDraftDefaults(settings: Settings) {
    return {
        pullInterval: settings.auto_pull_interval_minutes ?? 5,
        gitFeaturesEnabled: areGitFeaturesEnabled(settings),
        gitProvider: normalizeSettingsGitProvider(settings.git_provider),
        gitWslDistro: settings.git_wsl_distro?.trim() || null,
    };
}
function automaticGitDraftDefaults(settings: Settings) {
    return {
        autoGitEnabled: settings.autogit_enabled ?? false,
        autoGitAiCommitMessagesEnabled: settings.autogit_use_ai_commit_messages ?? false,
        autoGitIdleThresholdSeconds: sanitizePositiveInteger(settings.autogit_idle_threshold_seconds, DEFAULT_AUTOGIT_IDLE_THRESHOLD_SECONDS),
        autoGitInactiveThresholdSeconds: sanitizePositiveInteger(settings.autogit_inactive_threshold_seconds, DEFAULT_AUTOGIT_INACTIVE_THRESHOLD_SECONDS),
    };
}
function agentDraftDefaults(settings: Settings) {
    return {
        aiFeaturesEnabled: areAiFeaturesEnabled(settings),
        defaultAiTarget: resolveAiTarget(settings).id,
        aiModelProviders: normalizeAiModelProviders(settings.ai_model_providers),
        releaseChannel: normalizeReleaseChannel(settings.release_channel),
        automaticUpdateChecksEnabled: areAutomaticUpdateChecksEnabled(settings),
    };
}
function appearanceDraftDefaults(settings: Settings): Pick<SettingsDraft, 'themeMode' | 'uiLanguage' | 'dateDisplayFormat' | 'defaultDocumentWidth'> {
    return {
        themeMode: resolveSettingsDraftThemeMode(settings.theme_mode),
        uiLanguage: settings.ui_language ?? SYSTEM_UI_LANGUAGE,
        dateDisplayFormat: normalizeDateDisplayFormat(settings.date_display_format) ?? DEFAULT_DATE_DISPLAY_FORMAT,
        defaultDocumentWidth: normalizeDocumentWidthMode(settings.document_width_mode) ?? DEFAULT_DOCUMENT_WIDTH_MODE,
    };
}
function behaviorDraftDefaults(settings: Settings) {
    return {
        hideGitignoredFiles: shouldHideGitignoredFiles(settings),
        allDocumentsFileVisibility: resolveAllDocumentsFileVisibility(settings),
        persistedWorkspacePreference: settings.multi_workspace_enabled === true,
    };
}
function telemetryDraftDefaults(settings: Settings) {
    return {
        crashReporting: settings.crash_reporting_enabled ?? false,
        analytics: settings.analytics_enabled ?? false,
    };
}
function createSettingsDraft(settings: Settings): SettingsDraft {
    return {
        ...gitDraftDefaults(settings),
        ...automaticGitDraftDefaults(settings),
        ...agentDraftDefaults(settings),
        ...appearanceDraftDefaults(settings),
        ...behaviorDraftDefaults(settings),
        ...telemetryDraftDefaults(settings),
    };
}
function resolveSettingsDraftThemeMode(themeMode: Settings['theme_mode']): ThemeMode {
    if (themeMode)
        return themeMode;
    if (typeof window === 'undefined')
        return DEFAULT_THEME_MODE;
    return readStoredThemeMode(window.localStorage) ?? DEFAULT_THEME_MODE;
}
function resolveTelemetryConsent(settings: Settings, draft: SettingsDraft): boolean | null {
    if (draft.crashReporting || draft.analytics)
        return true;
    return settings.telemetry_consent === null ? null : false;
}
function resolveAnonymousId(settings: Settings, draft: SettingsDraft): string | null {
    if (draft.crashReporting || draft.analytics) {
        return settings.anonymous_id ?? crypto.randomUUID();
    }
    return settings.anonymous_id;
}
function buildSettingsFromDraft(settings: Settings, draft: SettingsDraft): Settings {
    const nextSettings = {
        auto_pull_interval_minutes: draft.pullInterval,
        git_enabled: draft.gitFeaturesEnabled,
        git_provider: draft.gitProvider === 'native' ? null : draft.gitProvider,
        git_wsl_distro: draft.gitProvider === 'wsl' ? draft.gitWslDistro : null,
        autogit_enabled: draft.autoGitEnabled,
        autogit_use_ai_commit_messages: draft.autoGitAiCommitMessagesEnabled,
        autogit_idle_threshold_seconds: draft.autoGitIdleThresholdSeconds,
        autogit_inactive_threshold_seconds: draft.autoGitInactiveThresholdSeconds,
        telemetry_consent: resolveTelemetryConsent(settings, draft),
        crash_reporting_enabled: draft.crashReporting,
        analytics_enabled: draft.analytics,
        anonymous_id: resolveAnonymousId(settings, draft),
        release_channel: serializeReleaseChannel(draft.releaseChannel),
        automatic_update_checks_enabled: draft.automaticUpdateChecksEnabled ? null : false,
        theme_mode: draft.themeMode,
        ui_language: serializeUiLanguagePreference(draft.uiLanguage),
        date_display_format: draft.dateDisplayFormat,
        document_width_mode: draft.defaultDocumentWidth,
        ai_features_enabled: draft.aiFeaturesEnabled,
        default_ai_target: draft.defaultAiTarget,
        ai_model_providers: draft.aiModelProviders.length > 0 ? draft.aiModelProviders : null,
        hide_gitignored_files: draft.hideGitignoredFiles,
        multi_workspace_enabled: draft.persistedWorkspacePreference,
    };
    return settingsWithAllDocumentsFileVisibility(nextSettings, draft.allDocumentsFileVisibility);
}
function normalizeSettingsGitProvider(value: Settings['git_provider']): GitProviderId {
    return value === 'wsl' ? 'wsl' : 'native';
}
function sanitizePositiveInteger(value: number | null | undefined, fallback: number): number {
    if (value === null || value === undefined || !Number.isFinite(value) || value < 1)
        return fallback;
    return Math.round(value);
}
function applyThemeModeSelection(value: ThemeMode): void {
    const matchMedia = typeof window !== 'undefined' ? window.matchMedia?.bind(window) : undefined;
    if (typeof document !== 'undefined')
        applyThemeSelectionToDocument(document, value, matchMedia);
    if (typeof window !== 'undefined')
        writeStoredThemeMode(window.localStorage, value);
}
export function SettingsPanel(options: SettingsPanelProps) {
    const { open, settings, aiAgentsStatus = createMissingAiAgentsStatus(), initialSectionId = null, locale = 'en', systemLocale = locale, onSave, onCopyMcpConfig, hasGitRepository = true, documentRootPath = '', onClose } = options;
    if (!open)
        return null;
    const initialDraft = createSettingsDraft(settings);
    return (<SettingsPanelInner key={JSON.stringify(initialDraft)} settings={settings} aiAgentsStatus={aiAgentsStatus} initialDraft={initialDraft} initialSectionId={initialSectionId} locale={locale} systemLocale={systemLocale} onSave={onSave} onCopyMcpConfig={onCopyMcpConfig} hasGitRepository={hasGitRepository} documentRootPath={documentRootPath} onClose={onClose}/>);
}
type SettingsPanelInnerProps = Omit<SettingsPanelProps, 'open' | 'aiAgentsStatus' | 'hasGitRepository' | 'documentRootPath'> & {
    aiAgentsStatus: AiAgentsStatus;
    initialDraft: SettingsDraft;
    initialSectionId: string | null;
    locale: AppLocale;
    systemLocale: AppLocale;
    hasGitRepository: boolean;
    documentRootPath: string;
};
function useSettingsDraftActions(options: Pick<SettingsPanelInnerProps, 'initialDraft' | 'onClose' | 'onSave' | 'settings'>) {
    const { initialDraft, onClose, onSave, settings } = options;
    const [draft, setDraft] = useState(initialDraft);
    const updateDraft = useCallback(<Key extends keyof SettingsDraft>(key: Key, value: SettingsDraft[Key]) => {
        setDraft((current) => ({ ...current, [key]: value }));
    }, []);
    const handleGitignoredVisibilityChange = useCallback((value: boolean) => {
        updateDraft('hideGitignoredFiles', value);
        onSave({ ...settings, hide_gitignored_files: value });
    }, [onSave, settings, updateDraft]);
    const handleAllDocumentsFileVisibilityChange = useCallback((value: AllDocumentsFileVisibility) => {
        trackAllDocumentsVisibilityChanged(draft.allDocumentsFileVisibility, value);
        updateDraft('allDocumentsFileVisibility', value);
        onSave(settingsWithAllDocumentsFileVisibility(settings, value));
    }, [draft.allDocumentsFileVisibility, onSave, settings, updateDraft]);
    const handleThemeModeChange = useCallback((value: ThemeMode) => {
        updateDraft('themeMode', value);
        applyThemeModeSelection(value);
        onSave({ ...settings, theme_mode: value });
    }, [onSave, settings, updateDraft]);
    const handleSave = useCallback(() => {
        trackTelemetryConsentChange(settings.analytics_enabled === true, draft.analytics);
        trackSettingsPreferenceChanges(settings, draft);
        onSave(buildSettingsFromDraft(settings, draft));
        onClose();
    }, [draft, onClose, onSave, settings]);
    return { draft, updateDraft, handleGitignoredVisibilityChange, handleAllDocumentsFileVisibilityChange, handleThemeModeChange, handleSave };
}
function useSettingsPanelInteractions(options: {
    backdropRef: React.RefObject<HTMLDivElement | null>;
    handleSave: () => void;
    initialSectionId?: string | null;
    onClose: () => void;
    panelRef: React.RefObject<HTMLDivElement | null>;
}): void {
    const { backdropRef, handleSave, initialSectionId, onClose, panelRef } = options;
    useEffect(registerMacosDismissableEscapeSurface, []);
    useSettingsPanelAutofocus(panelRef);
    useSettingsPanelFocusTrap(panelRef);
    useEffect(() => {
        if (!initialSectionId)
            return;
        const timer = window.setTimeout(() => document.getElementById(initialSectionId)?.scrollIntoView({ block: 'start' }), 50);
        return () => window.clearTimeout(timer);
    }, [initialSectionId]);
    useEffect(() => {
        const handleKeyDown = (event: globalThis.KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                onClose();
            }
            else if (isSaveShortcut(event)) {
                event.preventDefault();
                handleSave();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [handleSave, onClose]);
    useEffect(() => {
        const backdrop = backdropRef.current;
        if (!backdrop)
            return;
        const handleBackdropClick = (event: MouseEvent) => {
            if (event.target === backdrop)
                onClose();
        };
        backdrop.addEventListener('click', handleBackdropClick);
        return () => backdrop.removeEventListener('click', handleBackdropClick);
    }, [backdropRef, onClose]);
}
function SettingsPanelInner(options: SettingsPanelInnerProps) {
    const { settings, aiAgentsStatus, initialDraft, initialSectionId, systemLocale, onSave, onCopyMcpConfig, hasGitRepository, documentRootPath, onClose } = options;
    const backdropRef = useRef<HTMLDivElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const { draft, updateDraft, handleGitignoredVisibilityChange, handleAllDocumentsFileVisibilityChange, handleThemeModeChange, handleSave } = useSettingsDraftActions({ initialDraft, onClose, onSave, settings });
    const draftLocale = resolveEffectiveLocale(draft.uiLanguage, [systemLocale]);
    const t = createTranslator(draftLocale);
    useSettingsPanelInteractions({ backdropRef, handleSave, initialSectionId, onClose, panelRef });
    return (<div ref={backdropRef} className="fixed inset-0 z-[1300] flex items-center justify-center" style={{ background: 'var(--shadow-overlay)' }} data-testid="settings-panel">
      <SettingsBackdropCloseButton onClose={onClose} t={t}/>
      <div ref={panelRef} className="relative rounded-lg border border-border bg-background shadow-[0_18px_55px_var(--shadow-dialog)]" style={{
            width: 'min(960px, calc(100vw - 48px))',
            maxHeight: '86vh',
            display: 'flex',
            flexDirection: 'column',
        }}>
        <SettingsHeader onClose={onClose} t={t}/>
        <SettingsBodyFromDraft t={t} draft={draft} locale={draftLocale} systemLocale={systemLocale} updateDraft={updateDraft} hasGitRepository={hasGitRepository} documentRootPath={documentRootPath} aiAgentsStatus={aiAgentsStatus} onCopyMcpConfig={onCopyMcpConfig} setThemeMode={handleThemeModeChange} setHideGitignoredFiles={handleGitignoredVisibilityChange} setAllDocumentsFileVisibility={handleAllDocumentsFileVisibilityChange}/>
        <SettingsFooter onClose={onClose} onSave={handleSave} t={t}/>
      </div>
    </div>);
}
function SettingsBackdropCloseButton({ onClose, t }: {
    onClose: () => void;
    t: Translate;
}) {
    return (<button type="button" aria-label={t('settings.close')} className="absolute inset-0 cursor-default border-0 bg-transparent p-0" onClick={onClose}/>);
}
function SettingsHeader({ onClose, t }: {
    onClose: () => void;
    t: Translate;
}) {
    return (<div className="flex items-center justify-between shrink-0" style={{
            height: 56,
            padding: '0 24px',
            borderBottom: '1px solid var(--border)',
        }}>
      <span style={{ fontSize: 16, fontWeight: 600, color: 'var(--foreground)' }}>{t('settings.title')}</span>
      <Button variant="ghost" size="icon-sm" onClick={onClose} title={t('settings.close')} aria-label={t('settings.close')}>
        <X size={16}/>
      </Button>
    </div>);
}
interface SettingsBodyFromDraftProps {
    t: Translate;
    draft: SettingsDraft;
    locale: AppLocale;
    systemLocale: AppLocale;
    updateDraft: <Key extends keyof SettingsDraft>(key: Key, value: SettingsDraft[Key]) => void;
    hasGitRepository: boolean;
    documentRootPath: string;
    aiAgentsStatus: AiAgentsStatus;
    onCopyMcpConfig?: () => void;
    setThemeMode: (value: ThemeMode) => void;
    setHideGitignoredFiles: (value: boolean) => void;
    setAllDocumentsFileVisibility: (value: AllDocumentsFileVisibility) => void;
}
function SettingsBodyFromDraft(options: SettingsBodyFromDraftProps) {
    const { t, draft, locale, systemLocale, updateDraft, hasGitRepository, documentRootPath, aiAgentsStatus, onCopyMcpConfig, setThemeMode, setHideGitignoredFiles, setAllDocumentsFileVisibility } = options;
    return (<SettingsBody t={t} locale={locale} systemLocale={systemLocale} pullInterval={draft.pullInterval} setPullInterval={(value) => updateDraft('pullInterval', value)} gitFeaturesEnabled={draft.gitFeaturesEnabled} setGitFeaturesEnabled={(value) => updateDraft('gitFeaturesEnabled', value)} gitProvider={draft.gitProvider} setGitProvider={(value) => updateDraft('gitProvider', value)} gitWslDistro={draft.gitWslDistro} setGitWslDistro={(value) => updateDraft('gitWslDistro', value)} hasGitRepository={hasGitRepository} documentRootPath={documentRootPath} autoGitEnabled={draft.autoGitEnabled} setAutoGitEnabled={(value) => updateDraft('autoGitEnabled', value)} autoGitAiCommitMessagesEnabled={draft.autoGitAiCommitMessagesEnabled} setAutoGitAiCommitMessagesEnabled={(value) => updateDraft('autoGitAiCommitMessagesEnabled', value)} autoGitIdleThresholdSeconds={draft.autoGitIdleThresholdSeconds} setAutoGitIdleThresholdSeconds={(value) => updateDraft('autoGitIdleThresholdSeconds', value)} autoGitInactiveThresholdSeconds={draft.autoGitInactiveThresholdSeconds} setAutoGitInactiveThresholdSeconds={(value) => updateDraft('autoGitInactiveThresholdSeconds', value)} aiFeaturesEnabled={draft.aiFeaturesEnabled} setAiFeaturesEnabled={(value) => updateDraft('aiFeaturesEnabled', value)} aiAgentsStatus={aiAgentsStatus} defaultAiTarget={draft.defaultAiTarget} setDefaultAiTarget={(value) => updateDraft('defaultAiTarget', value)} aiModelProviders={draft.aiModelProviders} setAiModelProviders={(value) => updateDraft('aiModelProviders', value)} onCopyMcpConfig={onCopyMcpConfig} themeMode={draft.themeMode} setThemeMode={setThemeMode} uiLanguage={draft.uiLanguage} setUiLanguage={(value) => updateDraft('uiLanguage', value)} dateDisplayFormat={draft.dateDisplayFormat} setDateDisplayFormat={(value) => updateDraft('dateDisplayFormat', value)} defaultDocumentWidth={draft.defaultDocumentWidth} setDefaultDocumentWidth={(value) => updateDraft('defaultDocumentWidth', value)} hideGitignoredFiles={draft.hideGitignoredFiles} setHideGitignoredFiles={setHideGitignoredFiles} allDocumentsFileVisibility={draft.allDocumentsFileVisibility} setAllDocumentsFileVisibility={setAllDocumentsFileVisibility} persistedWorkspacePreference={draft.persistedWorkspacePreference} setPersistedWorkspacePreference={(value) => updateDraft('persistedWorkspacePreference', value)} crashReporting={draft.crashReporting} setCrashReporting={(value) => updateDraft('crashReporting', value)} analytics={draft.analytics} setAnalytics={(value) => updateDraft('analytics', value)}/>);
}
function SettingsSyncAndAppearanceSections(options: SettingsBodyProps) {
    const { t, locale, systemLocale, pullInterval, setPullInterval, gitFeaturesEnabled, setGitFeaturesEnabled, gitProvider, setGitProvider, gitWslDistro, setGitWslDistro, hasGitRepository, documentRootPath, autoGitEnabled, setAutoGitEnabled, autoGitAiCommitMessagesEnabled, setAutoGitAiCommitMessagesEnabled, autoGitIdleThresholdSeconds, setAutoGitIdleThresholdSeconds, autoGitInactiveThresholdSeconds, setAutoGitInactiveThresholdSeconds, themeMode, setThemeMode, uiLanguage, setUiLanguage } = options;
    return (<Fragment>
      <SettingsSection id={SETTINGS_SECTION_IDS.sync} showDivider={false}>
        <SyncAndUpdatesSection t={t} pullInterval={pullInterval} setPullInterval={setPullInterval}/>
      </SettingsSection>

      <SettingsSection id={SETTINGS_SECTION_IDS.autogit}>
        <GitSettingsSection t={t} gitFeaturesEnabled={gitFeaturesEnabled} setGitFeaturesEnabled={setGitFeaturesEnabled} gitProvider={gitProvider} setGitProvider={setGitProvider} gitWslDistro={gitWslDistro} setGitWslDistro={setGitWslDistro} hasGitRepository={hasGitRepository} documentRootPath={documentRootPath} autoGitEnabled={autoGitEnabled} setAutoGitEnabled={setAutoGitEnabled} autoGitAiCommitMessagesEnabled={autoGitAiCommitMessagesEnabled} setAutoGitAiCommitMessagesEnabled={setAutoGitAiCommitMessagesEnabled} autoGitIdleThresholdSeconds={autoGitIdleThresholdSeconds} setAutoGitIdleThresholdSeconds={setAutoGitIdleThresholdSeconds} autoGitInactiveThresholdSeconds={autoGitInactiveThresholdSeconds} setAutoGitInactiveThresholdSeconds={setAutoGitInactiveThresholdSeconds}/>
      </SettingsSection>

      <SettingsSection id={SETTINGS_SECTION_IDS.appearance}>
        <SectionHeading title={t('settings.appearance.title')}/>
        <SettingsGroup>
          <AppearanceSettingsSection t={t} themeMode={themeMode} setThemeMode={setThemeMode}/>
          <LanguageSettingsSection t={t} locale={locale} systemLocale={systemLocale} uiLanguage={uiLanguage} setUiLanguage={setUiLanguage}/>
        </SettingsGroup>
      </SettingsSection>
    </Fragment>);
}
function SettingsAgentWorkflowSections(options: SettingsBodyProps) {
    const { t, aiFeaturesEnabled, setAiFeaturesEnabled, aiAgentsStatus, defaultAiTarget, setDefaultAiTarget, aiModelProviders, setAiModelProviders, onCopyMcpConfig, crashReporting, setCrashReporting, analytics, setAnalytics } = options;
    return (<Fragment>
      <SettingsSection id={SETTINGS_SECTION_IDS.ai}>
        <AiAgentSettingsSection t={t} aiFeaturesEnabled={aiFeaturesEnabled} setAiFeaturesEnabled={setAiFeaturesEnabled} aiAgentsStatus={aiAgentsStatus} defaultAiTarget={defaultAiTarget} setDefaultAiTarget={setDefaultAiTarget} aiModelProviders={aiModelProviders} setAiModelProviders={setAiModelProviders} onCopyMcpConfig={onCopyMcpConfig}/>
      </SettingsSection>



      <SettingsSection id={SETTINGS_SECTION_IDS.privacy}>
        <PrivacySettingsSection t={t} crashReporting={crashReporting} setCrashReporting={setCrashReporting} analytics={analytics} setAnalytics={setAnalytics}/>
      </SettingsSection>
    </Fragment>);
}
function SyncAndUpdatesSection({ t, pullInterval, setPullInterval }: Pick<SettingsBodyProps, 't' | 'pullInterval' | 'setPullInterval'>) {
    return (<Fragment>
      <SectionHeading title={t('settings.sync.title')}/>

      <SettingsGroup>
        <SettingsRow label={t('settings.pullInterval')} description={t('settings.pullIntervalDescription')}>
          <SelectControl ariaLabel={t('settings.pullInterval')} value={`${pullInterval}`} onValueChange={(value) => setPullInterval(Number(value))} options={PULL_INTERVAL_OPTIONS.map((value) => ({
            value: `${value}`,
            label: `${value}`,
        }))} testId="settings-pull-interval" autoFocus={true}/>
        </SettingsRow>


      </SettingsGroup>
    </Fragment>);
}
function buildLanguageOptions(t: Translate, locale: AppLocale, systemLocale: AppLocale) {
    return [
        {
            value: SYSTEM_UI_LANGUAGE,
            label: t('settings.language.system', {
                language: localeDisplayName(systemLocale, locale),
            }),
        },
        ...APP_LOCALES.map((appLocale) => ({
            value: appLocale,
            label: localeDisplayName(appLocale, locale),
        })),
    ];
}
function LanguageSettingsSection({ t, locale, systemLocale, uiLanguage, setUiLanguage }: Pick<SettingsBodyProps, 't' | 'locale' | 'systemLocale' | 'uiLanguage' | 'setUiLanguage'>) {
    return (<SettingsRow label={t('settings.language.title')} description={`${t('settings.language.description')} ${t('settings.language.summary')}`}>
      <SelectControl ariaLabel={t('settings.language.label')} value={uiLanguage} onValueChange={(value) => setUiLanguage(value as UiLanguagePreference)} options={buildLanguageOptions(t, locale, systemLocale)} testId="settings-ui-language"/>
    </SettingsRow>);
}
function SettingsBody(props: SettingsBodyProps) {
    return (<div className="flex min-h-0 flex-1 overflow-hidden">
      <SettingsBodyNav t={props.t}/>
      <div className="min-w-0 flex-1 overflow-auto px-6 py-4">
        <SettingsSyncAndAppearanceSections {...props}/>

        <SettingsAgentWorkflowSections {...props}/>
      </div>
    </div>);
}
