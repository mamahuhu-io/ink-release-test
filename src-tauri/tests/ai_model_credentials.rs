#[path = "support/model_http_server.rs"]
mod model_http_server;

use ink_lib::ai_models::{
    delete_provider_api_key, run_ai_model_stream, save_provider_api_key, AiModelStreamRequest,
};
use model_http_server::ModelServer;
use serde_json::json;
use std::fs;
use std::path::Path;

fn request(url: &str) -> AiModelStreamRequest {
    serde_json::from_value(json!({
        "provider": {"id": "fixture", "name": "Fixture", "kind": "open_ai",
            "base_url": url, "api_key_storage": "local_file", "models": []},
        "model_id": "fixture-model", "message": "Hello"
    }))
    .unwrap()
}

fn stored_key_reaches_only_the_provider_header() {
    let server = ModelServer::new("200 OK", r#"{"choices":[{"message":{"content":"OK"}}]}"#);
    run_ai_model_stream(request(&server.url), |_| {}).unwrap();
    let raw = server.request();
    let (headers, body) = raw.split_once("\r\n\r\n").unwrap();
    assert!(headers
        .to_lowercase()
        .contains("authorization: bearer fixture-only"));
    assert!(!body.contains("fixture-only"));
    assert!(!body.contains("ai-provider-secrets"));
}

fn deletion_preserves_other_providers(path: &Path) {
    save_provider_api_key("Other".into(), "other-fixture".into()).unwrap();
    delete_provider_api_key(" FIXTURE ".into()).unwrap();
    let stored: serde_json::Value = serde_json::from_slice(&fs::read(path).unwrap()).unwrap();
    assert!(stored["provider_api_keys"].get("fixture").is_none());
    assert_eq!(stored["provider_api_keys"]["other"], "other-fixture");
    let error = run_ai_model_stream(request("http://127.0.0.1:9/v1"), |_| {}).unwrap_err();
    assert!(error.contains("No local API key"));
    delete_provider_api_key("missing".into()).unwrap();
}

fn corrupt_credentials_are_not_overwritten(path: &Path) {
    fs::write(path, "not valid JSON").unwrap();
    assert!(save_provider_api_key("fixture".into(), "replacement".into()).is_err());
    assert!(delete_provider_api_key("fixture".into()).is_err());
    assert!(run_ai_model_stream(request("http://127.0.0.1:9/v1"), |_| {}).is_err());
    assert_eq!(fs::read_to_string(path).unwrap(), "not valid JSON");
}

fn invalid_inputs_do_not_create_secret_files(path: &Path) {
    assert!(save_provider_api_key(" ".into(), "fixture-only".into()).is_err());
    assert!(save_provider_api_key("fixture".into(), " ".into()).is_err());
    assert!(delete_provider_api_key(" ".into()).is_err());
    assert!(!path.exists());
}

#[test]
fn conversation_credentials_are_isolated_validated_and_preserved_on_failure() {
    // This integration-test binary has one test and an isolated config root.
    let temporary = tempfile::tempdir().unwrap();
    std::env::set_var("XDG_CONFIG_HOME", temporary.path());
    std::env::set_var("INK_APP_CONFIG_NAMESPACE", "io.mamahuhu.ink.dev");
    let path = temporary
        .path()
        .join("io.mamahuhu.ink.dev/ai-provider-secrets.json");
    invalid_inputs_do_not_create_secret_files(&path);
    save_provider_api_key(" FIXTURE ".into(), " fixture-only ".into()).unwrap();
    stored_key_reaches_only_the_provider_header();
    deletion_preserves_other_providers(&path);
    corrupt_credentials_are_not_overwritten(&path);
}
