pub(crate) fn ink_node_mcp_server(
    mcp_server_path: &str,
    document_root_path: &str,
    allowed_roots: &[String],
    writable_roots: &[String],
    include_ui_bridge_env: bool,
) -> serde_json::Value {
    let mut env = serde_json::json!({
        "INK_APP_CONFIG_NAMESPACE": crate::app_config::namespace(),
        "INK_DOCUMENT_ROOT_PATH": document_root_path,
        "INK_ALLOWED_ROOTS": super::tool_roots_json(allowed_roots),
        "INK_WRITABLE_ROOTS": super::tool_roots_json(writable_roots)
    });

    if include_ui_bridge_env {
        env["WS_UI_PORT"] = serde_json::json!("9711");
    }

    serde_json::json!({
        "command": "node",
        "args": [mcp_server_path],
        "env": env
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn context_does_not_grant_tool_access() {
        let config = ink_node_mcp_server("server.js", "/context", &[], &[], true);
        assert_eq!(config["env"]["INK_DOCUMENT_ROOT_PATH"], "/context");
        assert_eq!(config["env"]["INK_ALLOWED_ROOTS"], "[]");
        assert_eq!(config["env"]["INK_WRITABLE_ROOTS"], "[]");
    }
    #[test]
    fn read_and_write_grants_remain_separate() {
        let config = ink_node_mcp_server(
            "server.js",
            "/context",
            &["/read.md".into(), "/edit".into()],
            &["/edit".into()],
            false,
        );
        assert_eq!(
            config["env"]["INK_ALLOWED_ROOTS"],
            r#"["/read.md","/edit"]"#
        );
        assert_eq!(config["env"]["INK_WRITABLE_ROOTS"], r#"["/edit"]"#);
        assert!(config["env"].get("WS_UI_PORT").is_none());
    }
    #[test]
    fn shared_request_contract_rejects_missing_grants_and_legacy_fields() {
        let request = serde_json::json!({
            "message": "Explain", "document_root_path": "/context", "allowed_roots": [],
            "writable_roots": [], "permission_mode": "safe"
        });
        assert!(
            serde_json::from_value::<super::super::AgentStreamRequest>(request.clone()).is_ok()
        );
        let mut missing = request.clone();
        missing.as_object_mut().unwrap().remove("writable_roots");
        assert!(serde_json::from_value::<super::super::AgentStreamRequest>(missing).is_err());
        let mut retired = request;
        retired["vault_paths"] = serde_json::json!(["/unexpected"]);
        assert!(serde_json::from_value::<super::super::AgentStreamRequest>(retired).is_err());
    }
}
