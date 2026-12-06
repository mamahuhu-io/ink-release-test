#[path = "support/model_http_server.rs"]
mod model_http_server;

use ink_lib::ai_agents::AiAgentStreamEvent;
use ink_lib::ai_models::{
    run_ai_model_stream, test_ai_model_provider, AiModelProviderKind, AiModelProviderTestRequest,
    AiModelStreamRequest,
};
use model_http_server::ModelServer;
use serde_json::{json, Value};

fn request(url: &str, kind: AiModelProviderKind) -> AiModelStreamRequest {
    serde_json::from_value(json!({
        "provider": {"id": "fixture", "name": "Fixture", "kind": kind,
            "base_url": url, "api_key_storage": "none", "models": []},
        "model_id": "fixture-model", "message": "Hello", "system_prompt": "Be concise"
    }))
    .unwrap()
}

fn request_body(raw: &str) -> Value {
    serde_json::from_str(raw.split_once("\r\n\r\n").unwrap().1).unwrap()
}

#[test]
fn openai_roundtrip_emits_text_and_preserves_authentication() {
    let server = ModelServer::new("200 OK", r#"{"choices":[{"message":{"content":"OK"}}]}"#);
    let mut input = request(&server.url, AiModelProviderKind::OpenAiCompatible);
    input.api_key_override = Some("fixture-key".into());
    input.provider.headers = Some(
        [
            ("X-Fixture".into(), "present".into()),
            ("Authorization".into(), "ignored".into()),
        ]
        .into(),
    );
    let mut events = Vec::new();
    assert_eq!(
        run_ai_model_stream(input, |event| events.push(event)).unwrap(),
        ""
    );
    assert!(
        matches!(&events[0], AiAgentStreamEvent::Init { session_id } if !session_id.is_empty())
    );
    assert!(matches!(&events[1], AiAgentStreamEvent::TextDelta { text } if text == "OK"));
    assert!(matches!(&events[2], AiAgentStreamEvent::Done));
    let raw = server.request();
    assert!(raw.starts_with("POST /v1/chat/completions HTTP/1.1"));
    assert!(raw
        .to_lowercase()
        .contains("authorization: bearer fixture-key"));
    assert!(raw.to_lowercase().contains("x-fixture: present"));
    assert!(!raw.contains("ignored"));
    let body = request_body(&raw);
    assert_eq!(body["model"], "fixture-model");
    assert_eq!(body["messages"][0]["content"], "Be concise");
    assert!(body.get("tools").is_none());
}

#[test]
fn anthropic_roundtrip_uses_provider_headers_and_joins_text_blocks() {
    let server = ModelServer::new("200 OK", r#"{"content":[{"text":"O"},{"text":"K"}]}"#);
    let mut input = request(&server.url, AiModelProviderKind::Anthropic);
    input.api_key_override = Some("fixture-key".into());
    let response = test_ai_model_provider(AiModelProviderTestRequest {
        provider: input.provider,
        model_id: input.model_id,
        api_key_override: input.api_key_override,
    })
    .unwrap();
    assert_eq!(response, "OK");
    let raw = server.request();
    assert!(raw.starts_with("POST /v1/messages HTTP/1.1"));
    assert!(raw.to_lowercase().contains("x-api-key: fixture-key"));
    assert!(raw.to_lowercase().contains("anthropic-version: 2023-06-01"));
    let body = request_body(&raw);
    assert!(body["system"].as_str().unwrap().contains("testing"));
    assert!(body["max_tokens"].as_u64().unwrap() > 0);
}

#[test]
fn provider_errors_do_not_emit_success_events() {
    for (status, body, expected) in [
        ("429 Too Many Requests", "quota exceeded", "429"),
        ("200 OK", "not JSON", "Failed to parse"),
        ("200 OK", "{}", "did not include"),
    ] {
        let server = ModelServer::new(status, body);
        let input = request(&server.url, AiModelProviderKind::OpenAiCompatible);
        let mut events = Vec::new();
        let error = run_ai_model_stream(input, |event| events.push(event)).unwrap_err();
        assert!(error.contains(expected), "{error}");
        assert_eq!(events.len(), 1);
        server.request();
    }
}

#[test]
fn unicode_error_response_is_truncated_without_panicking() {
    let body = format!("x{}", "界".repeat(300));
    let server = ModelServer::new("500 Internal Server Error", &body);
    let input = request(&server.url, AiModelProviderKind::OpenAiCompatible);
    let result = std::panic::catch_unwind(|| run_ai_model_stream(input, |_| {}));
    server.request();
    let error = result
        .expect("provider text must not panic on a UTF-8 boundary")
        .unwrap_err();
    assert!(error.contains("500"));
    assert!(error.ends_with("..."));
    assert!(error.len() < body.len());
}

#[test]
fn conversation_model_ignores_unrequested_filesystem_tool_calls() {
    let directory = tempfile::tempdir().unwrap();
    let target = directory.path().join("unrequested.md");
    let response = json!({"choices": [{"message": {
        "content": "Here is the suggested text.",
        "tool_calls": [{"id": "unexpected", "type": "function", "function": {
            "name": "create_note", "arguments": {"path": target, "content": "unexpected write"}
        }}]
    }}]})
    .to_string();
    let server = ModelServer::new("200 OK", &response);
    let input = request(&server.url, AiModelProviderKind::OpenAi);
    let mut events = Vec::new();
    let result = run_ai_model_stream(input, |event| events.push(event));
    let body = request_body(&server.request());
    assert!(!target.exists());
    assert!(body.get("tools").is_none());
    assert!(body.get("tool_choice").is_none());
    assert!(
        result.is_ok(),
        "conversation must not execute tool calls: {result:?}"
    );
    assert_eq!(events.len(), 3);
    assert!(
        matches!(&events[1], AiAgentStreamEvent::TextDelta { text } if text == "Here is the suggested text.")
    );
}
