import type { Settings } from '../types'

function withDefault<T>(value: T | null | undefined, fallback: T): T {
  return value ?? fallback
}

function gitSettings(s: Settings) {
  return {
    auto_pull_interval_minutes: withDefault(s.auto_pull_interval_minutes, 5),
    git_enabled: withDefault(s.git_enabled, null),
    git_path: withDefault(s.git_path, null),
    git_provider: withDefault(s.git_provider, null),
    git_wsl_distro: withDefault(s.git_wsl_distro, null),
  }
}

function automaticGitSettings(s: Settings) {
  return {
    autogit_enabled: withDefault(s.autogit_enabled, false),
    autogit_use_ai_commit_messages: withDefault(s.autogit_use_ai_commit_messages, false),
    autogit_idle_threshold_seconds: withDefault(s.autogit_idle_threshold_seconds, 90),
    autogit_inactive_threshold_seconds: withDefault(s.autogit_inactive_threshold_seconds, 30),
  }
}

function privacySettings(s: Settings) {
  return {
    telemetry_consent: s.telemetry_consent,
    crash_reporting_enabled: s.crash_reporting_enabled,
    analytics_enabled: s.analytics_enabled,
    anonymous_id: s.anonymous_id,
  }
}

function appearanceSettings(s: Settings) {
  return {
    theme_mode: withDefault(s.theme_mode, null),
    ui_language: withDefault(s.ui_language, null),
    date_display_format: withDefault(s.date_display_format, null),
    document_width_mode: withDefault(s.document_width_mode, null),
  }
}

function editorSettings(s: Settings) {
  return {
    multi_workspace_enabled: withDefault(s.multi_workspace_enabled, null),
  }
}

function aiSettings(s: Settings) {
  return {
    ai_features_enabled: withDefault(s.ai_features_enabled, null),
    default_ai_target: withDefault(s.default_ai_target, null),
    ai_model_providers: withDefault(s.ai_model_providers, null),
    ai_workspace_conversations: withDefault(s.ai_workspace_conversations, null),
  }
}

function fileVisibilitySettings(s: Settings) {
  return {
    hide_gitignored_files: withDefault(s.hide_gitignored_files, null),
    all_documents_show_pdfs: withDefault(s.all_documents_show_pdfs, null),
    all_documents_show_images: withDefault(s.all_documents_show_images, null),
    all_documents_show_unsupported: withDefault(s.all_documents_show_unsupported, null),
  }
}

function updateSettings(s: Settings) {
  return {
    release_channel: s.release_channel,
    automatic_update_checks_enabled: withDefault(s.automatic_update_checks_enabled, null),
  }
}

export function normalizeMockSettings(s: Settings): Settings {
  return {
    ...gitSettings(s),
    ...automaticGitSettings(s),
    ...privacySettings(s),
    ...appearanceSettings(s),
    ...editorSettings(s),
    ...aiSettings(s),
    ...fileVisibilitySettings(s),
    ...updateSettings(s),
  }
}
