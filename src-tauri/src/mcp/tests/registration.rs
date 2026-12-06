use super::*;

#[test]
fn build_mcp_entry_produces_correct_json() {
    let entry = build_mcp_entry("/usr/local/bin/node", "/path/to/index.js", "/documents");
    assert_eq!(
        entry,
        serde_json::json!({
            "type": "stdio",
            "command": "/usr/local/bin/node",
            "args": ["/path/to/index.js"],
            "env": scope_environment("/documents")
        })
    );
}

#[test]
fn build_mcp_entry_strips_windows_extended_length_script_prefix() {
    let entry = build_mcp_entry("node", r"\\?\D:\Ink\mcp-server\index.js", "/documents");

    assert_eq!(entry["args"][0], r"D:\Ink\mcp-server\index.js",);
}

#[test]
fn build_mcp_config_snippet_wraps_ink_server_entry() {
    let entry = test_mcp_entry("/path/to/index.js");
    let snippet = build_mcp_config_snippet(&entry).unwrap();
    let config: serde_json::Value = serde_json::from_str(&snippet).unwrap();

    assert_eq!(
        config["mcpServers"][MCP_SERVER_NAME]["args"][0],
        "/path/to/index.js"
    );
    assert_eq!(
        config["mcpServers"][MCP_SERVER_NAME]["env"]["INK_DOCUMENT_ROOT_PATH"],
        "/documents"
    );
}

#[test]
fn upsert_creates_new_config() {
    let tmp = tempfile::tempdir().unwrap();
    let config_path = tmp.path().join("mcp.json");
    let entry = test_mcp_entry("/test/index.js");

    let was_update = upsert_mcp_config(&config_path, &entry).unwrap();
    assert!(!was_update);

    let config = read_config(&config_path);
    assert_registered_ink_server(
        &config,
        ExpectedMcpServer {
            index_js: "/test/index.js",
        },
    );
}

#[test]
fn upsert_updates_existing_config() {
    let tmp = tempfile::tempdir().unwrap();
    let config_path = tmp.path().join("mcp.json");

    let entry1 = test_mcp_entry("/test/index.js");
    upsert_mcp_config(&config_path, &entry1).unwrap();

    let entry2 = test_mcp_entry("/test/index.js");
    let was_update = upsert_mcp_config(&config_path, &entry2).unwrap();
    assert!(was_update);

    let config = read_config(&config_path);
    assert_eq!(
        config["mcpServers"][MCP_SERVER_NAME]["env"]["INK_DOCUMENT_ROOT_PATH"],
        "/documents"
    );
}

#[test]
fn upsert_preserves_other_application_server_name() {
    let tmp = tempfile::tempdir().unwrap();
    let config_path = tmp.path().join("mcp.json");

    let existing = serde_json::json!({
        "mcpServers": {
            "example-editor": {
                "command": "node",
                "args": ["/old/index.js"],
                "env": { "INK_DOCUMENT_ROOT_PATH": "/old" }
            }
        }
    });
    std::fs::write(&config_path, serde_json::to_string(&existing).unwrap()).unwrap();

    let entry = test_mcp_entry("/test/index.js");
    let was_update = upsert_mcp_config(&config_path, &entry).unwrap();
    assert!(!was_update);

    let config = read_config(&config_path);
    assert!(config["mcpServers"]["example-editor"].is_object());
    assert_eq!(
        config["mcpServers"][MCP_SERVER_NAME]["args"][0],
        "/test/index.js"
    );
}

#[test]
fn upsert_preserves_other_servers() {
    let (_tmp, config_path) = temp_config_path("mcp.json");
    write_mcp_servers_config(
        &config_path,
        vec![(
            "other-server",
            serde_json::json!({ "command": "other", "args": [] }),
        )],
    );

    let entry = test_mcp_entry("/test/index.js");
    upsert_mcp_config(&config_path, &entry).unwrap();

    let raw = std::fs::read_to_string(&config_path).unwrap();
    let config: serde_json::Value = serde_json::from_str(&raw).unwrap();
    assert!(config["mcpServers"]["other-server"].is_object());
    assert!(config["mcpServers"][MCP_SERVER_NAME].is_object());
}

#[test]
fn upsert_preserves_other_top_level_settings() {
    let (_tmp, config_path) = temp_config_path(".claude.json");
    write_config_json(
        &config_path,
        serde_json::json!({
            "model": "sonnet",
            "theme": "dark",
            "mcpServers": {
                "other-server": { "command": "other", "args": [] }
            }
        }),
    );

    let entry = test_mcp_entry("/test/index.js");
    upsert_mcp_config(&config_path, &entry).unwrap();

    let config = read_config(&config_path);
    assert_eq!(
        (
            config["model"].as_str(),
            config["theme"].as_str(),
            config["mcpServers"]["other-server"].is_object(),
            config["mcpServers"][MCP_SERVER_NAME].is_object(),
        ),
        (Some("sonnet"), Some("dark"), true, true)
    );
}

#[test]
fn upsert_preserves_antigravity_mcp_config_fields() {
    let (_tmp, config_path) = temp_config_path("mcp_config.json");
    write_config_json(
        &config_path,
        serde_json::json!({
            "theme": "GitHub",
            "mcpServers": {
                "other": { "command": "example" }
            }
        }),
    );
    let entry = test_mcp_entry("/antigravity/index.js");

    let was_update = upsert_mcp_config(&config_path, &entry).unwrap();
    let config = read_config(&config_path);

    assert!(!was_update);
    assert_eq!(config["theme"], "GitHub");
    assert_eq!(config["mcpServers"]["other"]["command"], "example");
    assert_registered_ink_server(
        &config,
        ExpectedMcpServer {
            index_js: "/antigravity/index.js",
        },
    );
}

#[test]
fn upsert_creates_parent_dirs() {
    let tmp = tempfile::tempdir().unwrap();
    let config_path = tmp.path().join("nested").join("dir").join("mcp.json");
    let entry = test_mcp_entry("/test/index.js");

    upsert_mcp_config(&config_path, &entry).unwrap();
    assert!(config_path.exists());
}

#[test]
fn register_mcp_to_configs_returns_registered_for_new() {
    let tmp = tempfile::tempdir().unwrap();
    let config = tmp.path().join("claude").join("mcp.json");
    let entry = test_mcp_entry("/test/index.js");

    let status = register_mcp_to_configs(&entry, &[config]);
    assert_eq!(status, "registered");
}

#[test]
fn register_mcp_to_configs_returns_updated_for_existing() {
    let tmp = tempfile::tempdir().unwrap();
    let config = tmp.path().join("mcp.json");
    let entry = test_mcp_entry("/test/index.js");

    // First call
    register_mcp_to_configs(&entry, std::slice::from_ref(&config));
    // Second call
    let status = register_mcp_to_configs(&entry, &[config]);
    assert_eq!(status, "updated");
}

#[test]
fn spawn_ws_bridge_starts_and_can_be_killed() {
    let tmp = tempfile::tempdir().unwrap();
    let document_root_path = tmp.path().to_str().unwrap();

    let mut child = spawn_ws_bridge(document_root_path).unwrap();
    assert!(child.id() > 0, "child process should have a valid PID");

    // Clean up: kill the spawned process
    child.kill().unwrap();
    child.wait().unwrap();
}

#[test]
fn register_mcp_to_configs_writes_multiple_configs() {
    let tmp = tempfile::tempdir().unwrap();
    let claude_user_cfg = tmp.path().join(".claude.json");
    let claude_cfg = tmp.path().join("claude").join("mcp.json");
    let antigravity_cfg = tmp
        .path()
        .join(".gemini")
        .join("config")
        .join("mcp_config.json");
    let cursor_cfg = tmp.path().join("cursor").join("mcp.json");
    let generic_cfg = tmp.path().join(".config").join("mcp").join("mcp.json");
    let entry = test_mcp_entry("/test/index.js");

    register_mcp_to_configs(
        &entry,
        &[
            claude_user_cfg.clone(),
            claude_cfg.clone(),
            antigravity_cfg.clone(),
            cursor_cfg.clone(),
            generic_cfg.clone(),
        ],
    );
    let config_paths = [
        &claude_user_cfg,
        &claude_cfg,
        &antigravity_cfg,
        &cursor_cfg,
        &generic_cfg,
    ];

    assert!(config_paths.iter().all(|config_path| config_path.exists()));

    let raw = std::fs::read_to_string(&claude_user_cfg).unwrap();
    let config: serde_json::Value = serde_json::from_str(&raw).unwrap();
    assert_registered_ink_server(
        &config,
        ExpectedMcpServer {
            index_js: "/test/index.js",
        },
    );
}

#[test]
fn mcp_config_paths_for_home_includes_all_supported_config_paths() {
    let home = Path::new("/Users/tester");
    let paths = mcp_config_paths_for_home(home);

    assert_eq!(
        paths,
        vec![
            home.join(".claude.json"),
            home.join(".claude").join("mcp.json"),
            home.join(".gemini").join("config").join("mcp_config.json"),
            home.join(".cursor").join("mcp.json"),
            home.join(".config").join("mcp").join("mcp.json"),
        ]
    );
}

#[test]
fn upsert_returns_error_for_invalid_json() {
    let tmp = tempfile::tempdir().unwrap();
    let config_path = tmp.path().join("mcp.json");
    std::fs::write(&config_path, "not valid json{{{{").unwrap();
    let entry = test_mcp_entry("/test/index.js");
    let result = upsert_mcp_config(&config_path, &entry);
    assert!(result.is_err());
}

#[test]
fn register_mcp_to_configs_handles_empty_list() {
    let entry = test_mcp_entry("/test/index.js");
    // Empty config list — function should return "registered" (no existing)
    let status = register_mcp_to_configs(&entry, &[]);
    // With empty config list, there were no updates, so status should be "registered"
    assert_eq!(status, "registered");
}

#[test]
fn read_registered_mcp_entry_only_accepts_ink_server_name() {
    let (_tmp, config_path) = temp_config_path("mcp.json");
    write_mcp_servers_config(
        &config_path,
        vec![
            (MCP_SERVER_NAME, managed_server("/primary/index.js")),
            (LEGACY_MCP_SERVER_NAME, managed_server("/legacy/index.js")),
        ],
    );

    let entry = read_registered_mcp_entry(&config_path).unwrap();
    assert_eq!(entry["args"][0], "/primary/index.js");

    write_mcp_servers_config(
        &config_path,
        vec![(LEGACY_MCP_SERVER_NAME, managed_server("/legacy/index.js"))],
    );
    assert!(read_registered_mcp_entry(&config_path).is_none());
}

#[test]
fn read_registered_mcp_entry_returns_none_for_invalid_or_missing_servers() {
    let tmp = tempfile::tempdir().unwrap();
    let invalid_path = tmp.path().join("invalid.json");
    std::fs::write(&invalid_path, "{not json").unwrap();
    assert!(read_registered_mcp_entry(&invalid_path).is_none());

    let empty_path = tmp.path().join("empty.json");
    let empty_config = serde_json::json!({ "other": {} });
    std::fs::write(&empty_path, serde_json::to_string(&empty_config).unwrap()).unwrap();
    assert!(read_registered_mcp_entry(&empty_path).is_none());

    let missing_path = tmp.path().join("missing.json");
    assert!(read_registered_mcp_entry(&missing_path).is_none());
}

#[test]
fn entry_index_js_exists_requires_existing_first_arg() {
    let tmp = tempfile::tempdir().unwrap();
    let index_js = tmp.path().join("index.js");
    std::fs::write(&index_js, "console.log('ok');").unwrap();

    let existing = serde_json::json!({
        "args": [index_js.to_string_lossy()]
    });
    assert!(entry_index_js_exists(&existing));

    let missing = serde_json::json!({
        "args": [tmp.path().join("missing.js").to_string_lossy()]
    });
    assert!(!entry_index_js_exists(&missing));

    let no_args = serde_json::json!({});
    assert!(!entry_index_js_exists(&no_args));
}

#[test]
fn upsert_returns_error_for_non_object_config() {
    let tmp = tempfile::tempdir().unwrap();
    let config_path = tmp.path().join("mcp.json");
    std::fs::write(&config_path, "[]").unwrap();

    let entry = test_mcp_entry("/test/index.js");
    let result = upsert_mcp_config(&config_path, &entry);
    assert!(matches!(result, Err(ref error) if error.contains("Config is not a JSON object")));
}

#[test]
fn upsert_returns_error_for_non_object_mcp_servers() {
    let tmp = tempfile::tempdir().unwrap();
    let config_path = tmp.path().join("mcp.json");
    let config = serde_json::json!({
        "mcpServers": []
    });
    std::fs::write(&config_path, serde_json::to_string(&config).unwrap()).unwrap();

    let entry = test_mcp_entry("/test/index.js");
    let result = upsert_mcp_config(&config_path, &entry);
    assert!(matches!(result, Err(ref error) if error.contains("mcpServers is not a JSON object")));
}

#[test]
fn remove_mcp_from_config_removes_only_ink_entry() {
    let tmp = tempfile::tempdir().unwrap();
    let config_path = tmp.path().join("mcp.json");
    let config = serde_json::json!({
        "mcpServers": {
            "ink": { "command": "node", "args": ["/index.js"] },
            "example-editor": { "command": "node", "args": ["/legacy.js"] },
            "other-server": { "command": "other", "args": [] }
        }
    });
    std::fs::write(&config_path, serde_json::to_string(&config).unwrap()).unwrap();

    let removed = remove_mcp_from_config(&config_path).unwrap();
    assert!(removed);

    let updated = read_config(&config_path);
    assert!(updated["mcpServers"][MCP_SERVER_NAME].is_null());
    assert!(updated["mcpServers"]["example-editor"].is_object());
    assert!(updated["mcpServers"]["other-server"].is_object());
}

#[test]
fn remove_mcp_from_config_returns_false_when_entry_missing() {
    let tmp = tempfile::tempdir().unwrap();
    let config_path = tmp.path().join("mcp.json");
    let config = serde_json::json!({
        "mcpServers": {
            "other-server": { "command": "other", "args": [] }
        }
    });
    std::fs::write(&config_path, serde_json::to_string(&config).unwrap()).unwrap();

    let removed = remove_mcp_from_config(&config_path).unwrap();
    assert!(!removed);
}

#[test]
fn durable_entry_without_explicit_grants_requires_registration() {
    let tmp = tempfile::tempdir().unwrap();
    let index_js = write_index_js(tmp.path());
    let config_path = tmp.path().join("mcp.json");
    let config = serde_json::json!({
        "mcpServers": {
            "ink": {
                "type": "stdio",
                "command": "node",
                "args": [index_js.to_string_lossy()],
                "env": { "WS_UI_PORT": "9711" }
            }
        }
    });
    std::fs::write(&config_path, serde_json::to_string(&config).unwrap()).unwrap();

    let entry = read_registered_mcp_entry(&config_path).unwrap();
    assert!(entry_uses_stdio(&entry));
    assert!(entry_index_js_exists(&entry));
    assert!(entry_has_ui_port(&entry));
    assert!(!scope_config::environment_authorizes_root(
        &entry["env"],
        "/documents"
    ));
}

#[test]
fn mcp_status_serializes_to_snake_case() {
    let json = serde_json::to_string(&McpStatus::Installed).unwrap();
    assert_eq!(json, r#""installed""#);
    let json = serde_json::to_string(&McpStatus::NotInstalled).unwrap();
    assert_eq!(json, r#""not_installed""#);
}
