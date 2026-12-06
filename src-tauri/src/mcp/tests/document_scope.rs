use super::*;

#[test]
fn installation_status_requires_the_selected_directory_grants() {
    let temporary = tempfile::tempdir().unwrap();
    let document_root = registration_document_root(temporary.path().to_str().unwrap()).unwrap();
    let script = write_index_js(temporary.path());
    let config = temporary.path().join("client.json");
    let entry = test_mcp_entry(script.to_str().unwrap());
    upsert_mcp_config(&config, &entry).unwrap();
    let paths = vec![config.clone()];
    assert_eq!(
        check_mcp_status_with_configs(&document_root, &paths, None),
        McpStatus::NotInstalled
    );
    let authorized = build_mcp_entry("node", script.to_str().unwrap(), &document_root);
    upsert_mcp_config(&config, &authorized).unwrap();
    assert_eq!(
        check_mcp_status_with_configs(&document_root, &paths, None),
        McpStatus::Installed
    );
    std::fs::remove_file(script).unwrap();
    assert_eq!(
        check_mcp_status_with_configs(&document_root, &paths, None),
        McpStatus::NotInstalled
    );
}

#[test]
fn opencode_status_uses_the_same_directory_grants() {
    let temporary = tempfile::tempdir().unwrap();
    let root = registration_document_root(temporary.path().to_str().unwrap()).unwrap();
    let script = write_index_js(temporary.path());
    let config = temporary.path().join("opencode.json");
    let entry = opencode::build_entry("node", script.to_str().unwrap(), &root);
    opencode::upsert_config(&config, &entry).unwrap();
    assert_eq!(
        check_mcp_status_with_configs(&root, &[], Some(&config)),
        McpStatus::Installed
    );
    assert_eq!(
        check_mcp_status_with_configs("/another", &[], Some(&config)),
        McpStatus::NotInstalled
    );
}

#[test]
fn snippets_include_explicit_grants_and_reject_non_directory_context() {
    let temporary = tempfile::tempdir().unwrap();
    let root = temporary.path().to_str().unwrap();
    let canonical = registration_document_root(root).unwrap();
    let standard: serde_json::Value =
        serde_json::from_str(&mcp_config_snippet(root).unwrap()).unwrap();
    let opencode: serde_json::Value =
        serde_json::from_str(&opencode_mcp_config_snippet(root).unwrap()).unwrap();
    assert!(scope_config::environment_authorizes_root(
        &standard["mcpServers"]["ink"]["env"],
        &canonical
    ));
    assert!(scope_config::environment_authorizes_root(
        &opencode["mcp"]["ink"]["environment"],
        &canonical
    ));
    let file = temporary.path().join("document.md");
    std::fs::write(&file, "# Document").unwrap();
    assert!(mcp_config_snippet(file.to_str().unwrap()).is_err());
    assert!(opencode_mcp_config_snippet(file.to_str().unwrap()).is_err());
    assert!(register_mcp(file.to_str().unwrap()).is_err());
    assert_eq!(
        check_mcp_status(file.to_str().unwrap()),
        McpStatus::NotInstalled
    );
}

#[test]
fn register_and_remove_preserve_other_clients_and_clear_only_ink() {
    let temporary = tempfile::tempdir().unwrap();
    let root = temporary.path().to_str().unwrap();
    let standard = temporary.path().join("standard.json");
    let opencode = temporary.path().join("opencode.json");
    let old_config = temporary.path().join("old-client.json");
    let entry = test_mcp_entry("/example/index.js");
    upsert_mcp_config(&old_config, &entry).unwrap();
    std::fs::write(&standard, r#"{"mcpServers":{"other":{"command":"other"}}}"#).unwrap();
    let paths = vec![standard.clone()];
    let untouched_client = std::fs::read(&old_config).unwrap();
    assert_eq!(
        register_mcp_with_configs(root, &paths, Some(&opencode)).unwrap(),
        "registered"
    );
    assert_eq!(
        check_mcp_status_with_configs(
            &registration_document_root(root).unwrap(),
            &paths,
            Some(&opencode)
        ),
        McpStatus::Installed
    );
    assert_eq!(std::fs::read(&old_config).unwrap(), untouched_client);
    assert_eq!(
        register_mcp_with_configs(root, &paths, Some(&opencode)).unwrap(),
        "updated"
    );
    assert_eq!(
        remove_registered_configs(&paths, Some(&opencode)),
        "removed"
    );
    assert_eq!(
        remove_registered_configs(&paths, Some(&opencode)),
        "already_absent"
    );
    assert_eq!(std::fs::read(&old_config).unwrap(), untouched_client);
    assert_eq!(
        read_config(&standard)["mcpServers"]["other"]["command"],
        "other"
    );
}

#[test]
fn invalid_external_configurations_remain_unchanged_during_removal() {
    let temporary = tempfile::tempdir().unwrap();
    let standard = temporary.path().join("standard.json");
    let opencode = temporary.path().join("opencode.json");
    for original in ["not json", "[]", r#"{"mcpServers":[],"mcp":[]}"#] {
        std::fs::write(&standard, original).unwrap();
        std::fs::write(&opencode, original).unwrap();
        assert_eq!(
            remove_registered_configs(std::slice::from_ref(&standard), Some(&opencode)),
            "already_absent"
        );
        assert_eq!(std::fs::read_to_string(&standard).unwrap(), original);
        assert_eq!(std::fs::read_to_string(&opencode).unwrap(), original);
    }
}

#[test]
fn missing_or_unrelated_external_entries_are_not_removed() {
    let temporary = tempfile::tempdir().unwrap();
    let path = temporary.path().join("client.json");
    assert!(!opencode::remove_config(&path).unwrap());
    for original in ["{}", r#"{"mcpServers":{"other":{}},"mcp":{"other":{}}}"#] {
        std::fs::write(&path, original).unwrap();
        assert!(!remove_mcp_from_config(&path).unwrap());
        assert!(!opencode::remove_config(&path).unwrap());
        assert_eq!(std::fs::read_to_string(&path).unwrap(), original);
    }
}

#[test]
fn registration_reports_unwritable_file_targets_without_overwriting_them() {
    let temporary = tempfile::tempdir().unwrap();
    let blocker = temporary.path().join("blocked");
    std::fs::write(&blocker, "preserve").unwrap();
    let destination = blocker.join("client.json");
    assert!(upsert_mcp_config(&destination, &test_mcp_entry("/index.js")).is_err());
    assert!(read_mcp_config(temporary.path()).is_err());
    assert!(remove_mcp_from_config(temporary.path()).is_err());
    register_mcp_to_configs(&test_mcp_entry("/index.js"), &[destination]);
    assert_eq!(std::fs::read_to_string(blocker).unwrap(), "preserve");
}
