use std::path::Path;

pub(super) fn registration_document_root(directory: &str) -> Result<String, String> {
    let directory = Path::new(directory);
    if !directory.is_dir() {
        return Err("Choose an existing document directory before registering MCP tools".into());
    }
    directory
        .canonicalize()
        .map(|path| path.to_string_lossy().into_owned())
        .map_err(|error| format!("Cannot resolve document directory: {error}"))
}

pub(super) fn scope_environment(document_root: &str) -> serde_json::Value {
    let roots = serde_json::json!([document_root]).to_string();
    serde_json::json!({
        "WS_UI_PORT": "9711",
        "INK_APP_CONFIG_NAMESPACE": crate::app_config::namespace(),
        "INK_DOCUMENT_ROOT_PATH": document_root,
        "INK_ALLOWED_ROOTS": roots,
        "INK_WRITABLE_ROOTS": roots,
    })
}

pub(super) fn environment_authorizes_root(environment: &serde_json::Value, root: &str) -> bool {
    ["INK_ALLOWED_ROOTS", "INK_WRITABLE_ROOTS"]
        .iter()
        .all(|key| {
            environment[*key]
                .as_str()
                .and_then(|raw| serde_json::from_str::<Vec<String>>(raw).ok())
                .is_some_and(|roots| roots.iter().any(|value| value == root))
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn registration_requires_explicit_matching_read_and_write_grants() {
        let root = "/documents";
        let environment = scope_environment(root);
        assert!(environment_authorizes_root(&environment, root));
        assert!(!environment_authorizes_root(&environment, "/another"));
        assert!(!environment_authorizes_root(&serde_json::json!({}), root));
        let mut read_only = environment;
        read_only["INK_WRITABLE_ROOTS"] = serde_json::json!("[]");
        assert!(!environment_authorizes_root(&read_only, root));
    }
}
