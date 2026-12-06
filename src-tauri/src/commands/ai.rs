use crate::ai_agents::{AiAgentStreamRequest, AiAgentsStatus};
use crate::ai_guidance::AiGuidanceStatus;
#[cfg(desktop)]
use crate::ai_models::{AiModelProviderTestRequest, AiModelStreamRequest};

use super::expand_tilde;

#[cfg(desktop)]
mod document_scope;

#[cfg(desktop)]
mod stream_runtime;
#[cfg(desktop)]
use stream_runtime::{run_desktop_stream, DesktopStreamScope, StreamEmitter};

#[cfg(desktop)]
const AGENT_DOCS_RESOURCE_DIR: &str = "agent-docs";

#[cfg(desktop)]
fn is_scoped_stream_event_name(default_event_name: &str, event_name: &str) -> bool {
    event_name
        .strip_prefix(default_event_name)
        .and_then(|suffix| suffix.strip_prefix('-'))
        .is_some_and(|suffix| {
            !suffix.is_empty()
                && suffix
                    .chars()
                    .all(|character| character.is_ascii_alphanumeric() || character == '-')
        })
}

#[cfg(desktop)]
fn stream_event_name(default_event_name: &'static str, requested: Option<&str>) -> String {
    requested
        .filter(|event_name| is_scoped_stream_event_name(default_event_name, event_name))
        .unwrap_or(default_event_name)
        .to_string()
}

// ── Claude CLI commands (desktop) ───────────────────────────────────────────

#[cfg(desktop)]
#[tauri::command]
pub async fn get_ai_agents_status() -> AiAgentsStatus {
    crate::ai_agents::get_ai_agents_status().await
}

#[cfg(desktop)]
#[tauri::command]
pub async fn get_ai_agent_model_catalog() -> Vec<crate::ai_agents::AiAgentModelCapability> {
    crate::ai_agents::get_ai_agent_model_catalog().await
}

#[cfg(desktop)]
#[tauri::command]
pub fn get_agent_docs_path(app_handle: tauri::AppHandle) -> Result<String, String> {
    use std::path::PathBuf;
    use tauri::path::BaseDirectory;
    use tauri::Manager;

    let mut candidates = Vec::new();

    if let Ok(resource_path) = app_handle
        .path()
        .resolve(AGENT_DOCS_RESOURCE_DIR, BaseDirectory::Resource)
    {
        candidates.push(resource_path);
    }

    candidates.push(
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("resources")
            .join(AGENT_DOCS_RESOURCE_DIR),
    );

    candidates
        .into_iter()
        .find(|path| path.join("index.md").is_file())
        .map(|path| path.to_string_lossy().into_owned())
        .ok_or_else(|| "Ink agent docs are not bundled in this build.".to_string())
}

#[tauri::command]
pub fn get_ai_guidance_status(document_root_path: String) -> Result<AiGuidanceStatus, String> {
    let document_root_path = expand_tilde(&document_root_path);
    crate::ai_guidance::get_ai_guidance_status(document_root_path.as_ref())
}

#[tauri::command]
pub fn restore_ai_guidance(document_root_path: String) -> Result<AiGuidanceStatus, String> {
    let document_root_path = expand_tilde(&document_root_path);
    crate::ai_guidance::restore_ai_guidance_files(document_root_path.as_ref())
}

#[cfg(desktop)]
fn expand_agent_request_paths(mut request: AiAgentStreamRequest) -> AiAgentStreamRequest {
    request.document_root_path = expand_tilde(&request.document_root_path).into_owned();
    request.allowed_roots = request
        .allowed_roots
        .into_iter()
        .map(|path| expand_tilde(&path).into_owned())
        .collect();
    request.writable_roots = request
        .writable_roots
        .into_iter()
        .map(|path| expand_tilde(&path).into_owned())
        .collect();
    request
}

#[cfg(desktop)]
fn normalize_agent_request(request: AiAgentStreamRequest) -> Result<AiAgentStreamRequest, String> {
    document_scope::validate(expand_agent_request_paths(request))
}

#[cfg(desktop)]
fn run_normalized_ai_agent_stream(
    request: AiAgentStreamRequest,
    emitter: StreamEmitter<crate::ai_agents::AiAgentStreamEvent>,
) -> Result<String, String> {
    crate::ai_agents::run_ai_agent_stream(normalize_agent_request(request)?, emitter)
}

#[cfg(desktop)]
#[tauri::command]
pub async fn stream_ai_agent(
    app_handle: tauri::AppHandle,
    window: tauri::WebviewWindow,
    conversation_id: String,
    request: AiAgentStreamRequest,
) -> Result<String, String> {
    let owner = crate::ai_agent_processes::StreamOwner::new(
        window.label(),
        &conversation_id,
        request.event_name.as_deref().unwrap_or_default(),
    )?;
    run_desktop_stream(
        app_handle,
        DesktopStreamScope::cancellable(owner),
        request,
        run_normalized_ai_agent_stream,
    )
    .await
}

#[cfg(desktop)]
#[tauri::command]
pub fn abort_ai_agent_stream(
    window: tauri::WebviewWindow,
    conversation_id: String,
    event_name: String,
) -> Result<bool, String> {
    let owner =
        crate::ai_agent_processes::StreamOwner::new(window.label(), &conversation_id, &event_name)?;
    crate::ai_agent_processes::abort_stream(&owner)
}

#[cfg(desktop)]
#[tauri::command]
pub async fn stream_ai_model(
    app_handle: tauri::AppHandle,
    request: AiModelStreamRequest,
) -> Result<String, String> {
    let event_name = stream_event_name("ai-model-stream", request.event_name.as_deref());
    run_desktop_stream(
        app_handle,
        DesktopStreamScope::shared(event_name),
        request,
        crate::ai_models::run_ai_model_stream,
    )
    .await
}

#[cfg(desktop)]
#[tauri::command]
pub fn save_ai_model_provider_api_key(provider_id: String, api_key: String) -> Result<(), String> {
    crate::ai_models::save_provider_api_key(provider_id, api_key)
}

#[cfg(desktop)]
#[tauri::command]
pub fn delete_ai_model_provider_api_key(provider_id: String) -> Result<(), String> {
    crate::ai_models::delete_provider_api_key(provider_id)
}

#[cfg(desktop)]
#[tauri::command]
pub fn test_ai_model_provider(request: AiModelProviderTestRequest) -> Result<String, String> {
    crate::ai_models::test_ai_model_provider(request)
}

// ── Claude CLI (mobile stubs) ───────────────────────────────────────────────

#[cfg(mobile)]
#[tauri::command]
pub fn get_ai_agents_status() -> AiAgentsStatus {
    AiAgentsStatus {
        claude_code: crate::ai_agents::AiAgentAvailability {
            installed: false,
            version: None,
        },
        codex: crate::ai_agents::AiAgentAvailability {
            installed: false,
            version: None,
        },
        copilot: crate::ai_agents::AiAgentAvailability {
            installed: false,
            version: None,
        },
        opencode: crate::ai_agents::AiAgentAvailability {
            installed: false,
            version: None,
        },
        pi: crate::ai_agents::AiAgentAvailability {
            installed: false,
            version: None,
        },
        antigravity: crate::ai_agents::AiAgentAvailability {
            installed: false,
            version: None,
        },
        kiro: crate::ai_agents::AiAgentAvailability {
            installed: false,
            version: None,
        },
        hermes: crate::ai_agents::AiAgentAvailability {
            installed: false,
            version: None,
        },
    }
}

#[cfg(mobile)]
#[tauri::command]
pub fn get_ai_agent_model_catalog() -> Vec<crate::ai_agents::AiAgentModelCapability> {
    Vec::new()
}

#[cfg(mobile)]
#[tauri::command]
pub fn get_agent_docs_path() -> Result<String, String> {
    Err("Bundled agent docs are only available in the desktop app.".into())
}

#[cfg(mobile)]
#[tauri::command]
pub async fn stream_ai_agent(
    _app_handle: tauri::AppHandle,
    _request: AiAgentStreamRequest,
) -> Result<String, String> {
    Err("CLI AI agents are not available on mobile".into())
}

#[cfg(mobile)]
#[tauri::command]
pub fn abort_ai_agent_stream(_event_name: String) -> Result<bool, String> {
    Err("CLI AI agents are not available on mobile".into())
}

#[cfg(mobile)]
#[tauri::command]
pub async fn stream_ai_model(
    _app_handle: tauri::AppHandle,
    _request: crate::ai_models::AiModelStreamRequest,
) -> Result<String, String> {
    Err("Direct AI model chat is not available in this mobile build yet.".into())
}

#[cfg(mobile)]
#[tauri::command]
pub fn save_ai_model_provider_api_key(
    _provider_id: String,
    _api_key: String,
) -> Result<(), String> {
    Err("Local AI provider secret storage is only available in the desktop app.".into())
}

#[cfg(mobile)]
#[tauri::command]
pub fn delete_ai_model_provider_api_key(_provider_id: String) -> Result<(), String> {
    Err("Local AI provider secret storage is only available in the desktop app.".into())
}

#[cfg(mobile)]
#[tauri::command]
pub fn test_ai_model_provider(
    _request: crate::ai_models::AiModelProviderTestRequest,
) -> Result<String, String> {
    Err("Direct AI model tests are not available in this mobile build yet.".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai_guidance::AiGuidanceFileState;

    #[cfg(desktop)]
    #[test]
    fn agent_request_pins_explicit_file_grants_to_canonical_paths() {
        let directory = tempfile::tempdir().unwrap();
        let file = directory.path().join("chosen.md");
        std::fs::create_dir(directory.path().join("sub")).unwrap();
        std::fs::write(&file, "unchanged").unwrap();
        let canonical = crate::document_access::authorize_file(&file).unwrap();
        let alias = directory
            .path()
            .join("sub/../chosen.md")
            .to_string_lossy()
            .into_owned();
        let request = AiAgentStreamRequest {
            agent: crate::ai_agents::AiAgentId::Codex,
            model: None,
            message: "Review".into(),
            system_prompt: None,
            document_root_path: directory.path().to_string_lossy().into_owned(),
            allowed_roots: vec![alias.clone()],
            writable_roots: vec![alias],
            permission_mode: None,
            event_name: None,
        };
        let normalized = normalize_agent_request(request).unwrap();
        assert_eq!(normalized.allowed_roots, vec![canonical.clone()]);
        assert_eq!(normalized.writable_roots, vec![canonical]);
    }

    #[cfg(desktop)]
    #[test]
    fn normalize_agent_request_expands_each_document_scope_path() {
        use crate::ai_agents::AiAgentId;

        let home = dirs::home_dir().unwrap();
        let request = AiAgentStreamRequest {
            agent: AiAgentId::ClaudeCode,
            message: "hi".into(),
            model: None,
            system_prompt: None,
            document_root_path: "~/Vaults/content".into(),
            allowed_roots: vec!["~/Vaults/secondary".into()],
            writable_roots: vec!["~/Documents/editable".into()],
            permission_mode: None,
            event_name: None,
        };

        let normalized = expand_agent_request_paths(request);

        assert_eq!(
            normalized.document_root_path,
            format!("{}/Vaults/content", home.display()),
            "document_root_path must be tilde-expanded so spawned agents can chdir into it",
        );
        assert_eq!(
            normalized.allowed_roots,
            vec![format!("{}/Vaults/secondary", home.display())],
            "allowed_roots must be tilde-expanded without adding the context root",
        );
        assert_eq!(
            normalized.writable_roots,
            vec![format!("{}/Documents/editable", home.display())]
        );
    }

    #[cfg(desktop)]
    #[test]
    fn normalize_agent_request_leaves_absolute_document_path_untouched() {
        use crate::ai_agents::AiAgentId;

        let request = AiAgentStreamRequest {
            agent: AiAgentId::Codex,
            message: "hi".into(),
            model: None,
            system_prompt: None,
            document_root_path: "/Users/example/vault".into(),
            allowed_roots: Vec::new(),
            writable_roots: Vec::new(),
            permission_mode: None,
            event_name: None,
        };

        let normalized = expand_agent_request_paths(request);

        assert_eq!(normalized.document_root_path, "/Users/example/vault");
    }

    #[cfg(desktop)]
    #[test]
    fn stream_event_name_accepts_only_scoped_names() {
        assert_eq!(
            stream_event_name("ai-agent-stream", Some("ai-agent-stream-chat-123")),
            "ai-agent-stream-chat-123",
        );
        assert_eq!(
            stream_event_name("ai-agent-stream", Some("ai-model-stream-chat-123")),
            "ai-agent-stream",
        );
        assert_eq!(
            stream_event_name("ai-agent-stream", Some("ai-agent-stream/../bad")),
            "ai-agent-stream",
        );
    }

    #[cfg(desktop)]
    #[test]
    fn abort_ai_agent_stream_rejects_unscoped_names() {
        let result = crate::ai_agent_processes::StreamOwner::new(
            "main",
            "conversation",
            "ai-model-stream-chat-123",
        );

        assert!(matches!(result, Err(message) if message.contains("Invalid AI agent stream id")));
    }

    #[test]
    fn guidance_commands_report_and_restore_document_guidance_files() {
        let dir = tempfile::TempDir::new().unwrap();
        let document_root_path = dir.path().to_string_lossy().to_string();

        let initial = get_ai_guidance_status(document_root_path.clone()).unwrap();
        assert_eq!(initial.agents_state, AiGuidanceFileState::Missing);
        assert_eq!(initial.claude_state, AiGuidanceFileState::Missing);
        assert_eq!(initial.gemini_state, AiGuidanceFileState::Missing);
        assert!(initial.can_restore);

        let restored = restore_ai_guidance(document_root_path.clone()).unwrap();
        assert_eq!(restored.agents_state, AiGuidanceFileState::Managed);
        assert_eq!(restored.claude_state, AiGuidanceFileState::Managed);
        assert_eq!(restored.gemini_state, AiGuidanceFileState::Managed);
        assert!(!restored.can_restore);

        assert!(dir.path().join("AGENTS.md").exists());
        assert!(dir.path().join("CLAUDE.md").exists());
        assert!(dir.path().join("GEMINI.md").exists());
    }
}
