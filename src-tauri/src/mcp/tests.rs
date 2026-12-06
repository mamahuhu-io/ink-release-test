use super::*;

fn read_config(config_path: &Path) -> serde_json::Value {
    let raw = std::fs::read_to_string(config_path).unwrap();
    serde_json::from_str(&raw).unwrap()
}

fn temp_config_path(file_name: &str) -> (tempfile::TempDir, PathBuf) {
    let tmp = tempfile::tempdir().unwrap();
    let config_path = tmp.path().join(file_name);
    (tmp, config_path)
}

fn write_config_json(config_path: &Path, config: serde_json::Value) {
    std::fs::write(config_path, serde_json::to_string(&config).unwrap()).unwrap();
}

fn managed_server(index_js: &str) -> serde_json::Value {
    serde_json::json!({
        "type": "stdio",
        "command": "node",
        "args": [index_js],
        "env": { "WS_UI_PORT": "9711" }
    })
}

fn test_mcp_entry(index_js: &str) -> serde_json::Value {
    build_mcp_entry("node", index_js, "/documents")
}

fn write_mcp_servers_config(config_path: &Path, servers: Vec<(&str, serde_json::Value)>) {
    let servers = servers
        .into_iter()
        .map(|(name, server)| (name.to_string(), server))
        .collect::<serde_json::Map<_, _>>();
    write_config_json(config_path, serde_json::json!({ "mcpServers": servers }));
}

struct ExpectedMcpServer<'a> {
    index_js: &'a str,
}

fn assert_registered_ink_server(config: &serde_json::Value, expected: ExpectedMcpServer<'_>) {
    let server = &config["mcpServers"][MCP_SERVER_NAME];
    assert_eq!(server["args"][0], expected.index_js);
    assert_eq!(server["env"]["INK_DOCUMENT_ROOT_PATH"], "/documents");
    assert_eq!(server["env"]["WS_UI_PORT"], "9711");
}

fn write_index_js(dir: &Path) -> PathBuf {
    let index_js = dir.join("index.js");
    std::fs::write(&index_js, "console.log('ok');").unwrap();
    index_js
}

fn assert_candidates_include(candidates: &[PathBuf], expected: &[PathBuf]) {
    for candidate in expected {
        assert!(
            candidates.contains(candidate),
            "missing {}",
            candidate.display()
        );
    }
}

mod discovery;
mod document_scope;
mod registration;
