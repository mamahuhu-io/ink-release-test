use serde::Serialize;
use std::path::{Path, PathBuf};
use std::process::Child;

#[cfg(any(test, all(desktop, target_os = "linux")))]
mod extraction;
mod opencode;
mod paths;
mod runtime;
mod scope_config;
use scope_config::{registration_document_root, scope_environment};
mod subprocess;

#[cfg(all(desktop, target_os = "linux"))]
pub(crate) use extraction::extract_mcp_server_to_stable_dir;
pub(crate) use runtime::{find_mcp_runtime, find_node};

const MCP_SERVER_NAME: &str = "ink";
#[cfg(test)]
const LEGACY_MCP_SERVER_NAME: &str = "laputa";

/// Status of the MCP server installation.
#[derive(Debug, Serialize, Clone, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum McpStatus {
    /// MCP is registered in Claude config and server files exist.
    Installed,
    /// MCP server files or config are missing for the active document root.
    NotInstalled,
}

/// Resolve the path to `mcp-server/`.
///
/// In dev mode, prefers `CARGO_MANIFEST_DIR` and falls back to runtime checkout ancestors.
/// In release mode, uses launcher roots plus Tauri's trusted bundle resource directory.
pub(crate) fn mcp_server_dir() -> Result<PathBuf, String> {
    let dev_path = build_time_dev_mcp_server_dir();
    let resource_roots = paths::runtime_resource_roots();
    let candidates = mcp_server_dir_candidates(&dev_path, &resource_roots);
    if let Some(path) = candidates
        .iter()
        .find(|path| mcp_server_dir_has_files(path))
    {
        return Ok(std::fs::canonicalize(path).unwrap_or_else(|_| path.clone()));
    }

    let searched = candidates
        .iter()
        .map(|path| path.display().to_string())
        .collect::<Vec<_>>()
        .join(", ");
    Err(format!(
        "mcp-server not found. Searched these paths: {searched}"
    ))
}

pub(crate) fn set_runtime_resource_dir(resource_dir: PathBuf) {
    paths::set_runtime_resource_dir(resource_dir);
}

fn mcp_server_dir_for_registration() -> Result<PathBuf, String> {
    #[cfg(all(desktop, target_os = "linux"))]
    if let Some(stable_dir) = extraction::ready_stable_mcp_server_dir() {
        return Ok(stable_dir);
    }

    mcp_server_dir()
}

pub(crate) fn mcp_server_index_js_path_string() -> Result<String, String> {
    Ok(index_js_client_path(&mcp_server_dir()?))
}

fn index_js_client_path(server_dir: &Path) -> String {
    paths::client_script_path(&server_dir.join("index.js"))
}

fn build_time_dev_mcp_server_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("mcp-server")
}

fn mcp_server_dir_candidates(dev_path: &Path, resource_roots: &[PathBuf]) -> Vec<PathBuf> {
    let current_dir = std::env::current_dir().ok();

    mcp_server_dir_candidates_for(dev_path, resource_roots, current_dir.as_deref())
}

fn mcp_server_dir_candidates_for(
    dev_path: &Path,
    resource_roots: &[PathBuf],
    current_dir: Option<&Path>,
) -> Vec<PathBuf> {
    let mut candidates = Vec::new();
    push_unique_path(&mut candidates, dev_path.to_path_buf());

    for root in resource_roots {
        push_resource_root_candidates(&mut candidates, root);
    }

    for root in runtime_development_roots(current_dir) {
        push_development_root_candidates(&mut candidates, &root);
    }

    push_linux_package_candidates(&mut candidates, Path::new("/usr/local"));
    push_linux_package_candidates(&mut candidates, Path::new("/usr"));
    candidates
}

fn push_resource_root_candidates(candidates: &mut Vec<PathBuf>, root: &Path) {
    push_unique_path(candidates, root.join("mcp-server"));
    push_unique_path(candidates, root.join("resources").join("mcp-server"));
    push_linux_package_candidates(candidates, root);
}

fn push_development_root_candidates(candidates: &mut Vec<PathBuf>, root: &Path) {
    push_unique_path(candidates, root.join("mcp-server"));
    push_unique_path(candidates, root.join("resources").join("mcp-server"));
    push_unique_path(
        candidates,
        root.join("src-tauri").join("resources").join("mcp-server"),
    );
}

fn runtime_development_roots(current_dir: Option<&Path>) -> Vec<PathBuf> {
    let mut roots = Vec::new();

    if let Some(current_dir) = current_dir {
        push_ancestor_paths(&mut roots, current_dir);
    }

    roots
}

fn push_ancestor_paths(paths: &mut Vec<PathBuf>, start: &Path) {
    for ancestor in start.ancestors().filter(|path| path.parent().is_some()) {
        push_unique_path(paths, ancestor.to_path_buf());
    }
}

fn push_linux_package_candidates(candidates: &mut Vec<PathBuf>, root: &Path) {
    for path in linux_package_mcp_server_dirs(root) {
        push_unique_path(candidates, path);
    }
}

fn push_unique_path(paths: &mut Vec<PathBuf>, path: PathBuf) {
    if !path.as_os_str().is_empty() && !paths.iter().any(|existing| existing == &path) {
        paths.push(path);
    }
}

fn linux_package_mcp_server_dirs(root: &Path) -> Vec<PathBuf> {
    vec![
        root.join("Ink").join("mcp-server"),
        root.join("Ink").join("resources").join("mcp-server"),
        root.join("lib").join("Ink").join("mcp-server"),
        root.join("lib")
            .join("Ink")
            .join("resources")
            .join("mcp-server"),
        root.join("lib").join("ink").join("mcp-server"),
        root.join("lib")
            .join("ink")
            .join("resources")
            .join("mcp-server"),
    ]
}

fn mcp_server_dir_has_files(path: &Path) -> bool {
    path.join("index.js").is_file() && path.join("ws-bridge.js").is_file()
}

/// Spawn the WebSocket bridge as a child process.
pub fn spawn_ws_bridge(document_root_path: impl AsRef<Path>) -> Result<Child, String> {
    spawn_ws_bridge_with_paths(document_root_path, &[])
}

/// Spawn the WebSocket bridge with every active document root exposed to MCP tools.
pub fn spawn_ws_bridge_with_paths(
    document_root_path: impl AsRef<Path>,
    document_root_paths: &[PathBuf],
) -> Result<Child, String> {
    let runtime = find_mcp_runtime()?;
    let server_dir = mcp_server_dir()?;
    let script = server_dir.join("ws-bridge.js");
    let document_root_path = document_root_path.as_ref();
    let serialized_document_roots =
        serialize_document_root_paths(document_root_path, document_root_paths);

    let mut command = subprocess::command(&runtime.binary);
    let child = command
        .arg(&script)
        .env("INK_DOCUMENT_ROOT_PATH", document_root_path)
        .env("INK_ALLOWED_ROOTS", &serialized_document_roots)
        .env("INK_WRITABLE_ROOTS", &serialized_document_roots)
        .env("WS_PORT", "9710")
        .env("WS_UI_PORT", "9711")
        .env("INK_APP_CONFIG_NAMESPACE", crate::app_config::namespace())
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::piped())
        .spawn()
        .map_err(|e| format!("Failed to spawn ws-bridge: {e}"))?;

    log::info!(
        "ws-bridge spawned (pid: {}, runtime: {:?}, document root: {})",
        child.id(),
        runtime.kind,
        document_root_path.display()
    );
    Ok(child)
}

fn serialize_document_root_paths(
    document_root_path: &Path,
    document_root_paths: &[PathBuf],
) -> String {
    let mut paths = Vec::new();
    push_unique_bridge_document_root_path(&mut paths, document_root_path);
    for path in document_root_paths {
        push_unique_bridge_document_root_path(&mut paths, path);
    }
    serde_json::to_string(&paths).unwrap_or_else(|_| "[]".to_string())
}

fn push_unique_bridge_document_root_path(paths: &mut Vec<String>, path: &Path) {
    let value = path.to_string_lossy().trim().to_string();
    if value.is_empty() || paths.iter().any(|existing| existing == &value) {
        return;
    }
    paths.push(value);
}

fn mcp_config_paths() -> Vec<PathBuf> {
    dirs::home_dir()
        .map(|home| mcp_config_paths_for_home(&home))
        .unwrap_or_default()
}

fn mcp_config_paths_for_home(home: &Path) -> Vec<PathBuf> {
    vec![
        home.join(".claude.json"),
        home.join(".claude").join("mcp.json"),
        home.join(".gemini").join("config").join("mcp_config.json"),
        home.join(".cursor").join("mcp.json"),
        home.join(".config").join("mcp").join("mcp.json"),
    ]
}

fn read_registered_mcp_entry(config_path: &Path) -> Option<serde_json::Value> {
    let raw = std::fs::read_to_string(config_path).ok()?;
    let config: serde_json::Value = serde_json::from_str(&raw).ok()?;
    config
        .get("mcpServers")
        .and_then(|value| value.as_object())
        .and_then(|servers| servers.get(MCP_SERVER_NAME))
        .cloned()
}

fn entry_index_js_exists(entry: &serde_json::Value) -> bool {
    entry["args"]
        .as_array()
        .and_then(|args| args.first())
        .and_then(|value| value.as_str())
        .is_some_and(|index_js| Path::new(index_js).exists())
}

fn entry_uses_stdio(entry: &serde_json::Value) -> bool {
    entry["type"].as_str() == Some("stdio")
}

fn entry_has_ui_port(entry: &serde_json::Value) -> bool {
    entry["env"]["WS_UI_PORT"].as_str() == Some("9711")
}

/// Build the durable external MCP server entry JSON for an index.js path.
fn build_mcp_entry(
    runtime_command: &str,
    index_js: &str,
    document_root: &str,
) -> serde_json::Value {
    let index_js = paths::client_script_path(Path::new(index_js));
    serde_json::json!({
        "type": "stdio",
        "command": runtime_command,
        "args": [index_js],
        "env": scope_environment(document_root)
    })
}

fn build_mcp_config_snippet(entry: &serde_json::Value) -> Result<String, String> {
    let mut servers = serde_json::Map::new();
    servers.insert(MCP_SERVER_NAME.to_string(), entry.clone());
    let config = serde_json::json!({ "mcpServers": servers });

    serde_json::to_string_pretty(&config)
        .map_err(|e| format!("Failed to serialize MCP config snippet: {e}"))
}

/// Build the exact MCP config JSON users can copy into compatible tools.
pub fn mcp_config_snippet(document_root_path: &str) -> Result<String, String> {
    let document_root = registration_document_root(document_root_path)?;
    let runtime = find_mcp_runtime().map_err(|e| {
        format!("Node.js 18+ or Bun 1+ is required on PATH before Ink can build MCP config: {e}")
    })?;
    let server_dir = mcp_server_dir_for_registration()?;
    let index_js = index_js_client_path(&server_dir);
    let runtime_command = runtime.binary.to_string_lossy().into_owned();
    let entry = build_mcp_entry(&runtime_command, &index_js, &document_root);

    build_mcp_config_snippet(&entry)
}

/// Build the exact OpenCode MCP config JSON users can copy into opencode.json.
pub fn opencode_mcp_config_snippet(document_root_path: &str) -> Result<String, String> {
    let document_root = registration_document_root(document_root_path)?;
    let runtime = find_mcp_runtime().map_err(|e| {
        format!(
            "Node.js 18+ or Bun 1+ is required on PATH before Ink can build OpenCode MCP config: {e}"
        )
    })?;
    let server_dir = mcp_server_dir_for_registration()?;
    let index_js = index_js_client_path(&server_dir);
    let runtime_command = runtime.binary.to_string_lossy().into_owned();
    let entry = opencode::build_entry(&runtime_command, &index_js, &document_root);

    opencode::build_config_snippet(&entry)
}

/// Write MCP registration to a list of config file paths.
/// Returns "registered" on first registration, "updated" if already present.
fn register_mcp_to_configs(entry: &serde_json::Value, config_paths: &[PathBuf]) -> String {
    let mut status = "registered";
    for config_path in config_paths {
        match upsert_mcp_config(config_path, entry) {
            Ok(true) => status = "updated",
            Ok(false) => {}
            Err(e) => log::warn!("Failed to update {}: {}", config_path.display(), e),
        }
    }
    status.to_string()
}

/// Register Ink as an MCP server in external AI tool config files.
pub fn register_mcp(document_root_path: &str) -> Result<String, String> {
    register_mcp_with_configs(
        document_root_path,
        &mcp_config_paths(),
        opencode::config_path().as_deref(),
    )
}

fn register_mcp_with_configs(
    document_root_path: &str,
    config_paths: &[PathBuf],
    opencode_path: Option<&Path>,
) -> Result<String, String> {
    let document_root = registration_document_root(document_root_path)?;
    let runtime = find_mcp_runtime().map_err(|e| {
        format!("Node.js 18+ or Bun 1+ is required on PATH before Ink can register MCP tools: {e}")
    })?;
    let server_dir = mcp_server_dir_for_registration()?;
    let index_js = index_js_client_path(&server_dir);
    let runtime_command = runtime.binary.to_string_lossy().into_owned();

    let entry = build_mcp_entry(&runtime_command, &index_js, &document_root);
    let opencode_entry = opencode::build_entry(&runtime_command, &index_js, &document_root);
    if let Some(config_path) = opencode_path {
        if let Err(e) = opencode::upsert_config(config_path, &opencode_entry) {
            log::warn!("Failed to update {}: {}", config_path.display(), e);
        }
    }

    let status = register_mcp_to_configs(&entry, config_paths);
    Ok(status)
}

/// Insert or update the Ink entry in an MCP config file.
fn read_mcp_config(config_path: &Path) -> Result<serde_json::Value, String> {
    if !config_path.exists() {
        return Ok(serde_json::json!({}));
    }
    let raw = std::fs::read_to_string(config_path)
        .map_err(|e| format!("Cannot read {}: {e}", config_path.display()))?;
    serde_json::from_str(&raw)
        .map_err(|e| format!("Invalid JSON in {}: {e}", config_path.display()))
}

fn ensure_config_directory(config_path: &Path) -> Result<(), String> {
    if let Some(parent) = config_path.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("Cannot create dir {}: {e}", parent.display()))?;
    }
    Ok(())
}

fn upsert_mcp_config(config_path: &Path, entry: &serde_json::Value) -> Result<bool, String> {
    ensure_config_directory(config_path)?;

    let mut config = read_mcp_config(config_path)?;

    let servers = config
        .as_object_mut()
        .ok_or("Config is not a JSON object")?
        .entry("mcpServers")
        .or_insert_with(|| serde_json::json!({}));

    let servers = servers
        .as_object_mut()
        .ok_or("mcpServers is not a JSON object")?;

    let was_update = servers.get(MCP_SERVER_NAME).is_some();
    servers.insert(MCP_SERVER_NAME.to_string(), entry.clone());

    let json = serde_json::to_string_pretty(&config)
        .map_err(|e| format!("Failed to serialize config: {e}"))?;
    std::fs::write(config_path, json)
        .map_err(|e| format!("Cannot write {}: {e}", config_path.display()))?;

    Ok(was_update)
}

fn remove_mcp_from_configs(config_paths: &[PathBuf]) -> String {
    let mut removed_any = false;
    for config_path in config_paths {
        match remove_mcp_from_config(config_path) {
            Ok(true) => removed_any = true,
            Ok(false) => {}
            Err(e) => log::warn!("Failed to update {}: {}", config_path.display(), e),
        }
    }

    if removed_any {
        "removed".to_string()
    } else {
        "already_absent".to_string()
    }
}

fn remove_mcp_from_config(config_path: &Path) -> Result<bool, String> {
    if !config_path.exists() {
        return Ok(false);
    }

    let raw = std::fs::read_to_string(config_path)
        .map_err(|e| format!("Cannot read {}: {e}", config_path.display()))?;
    let mut config: serde_json::Value = serde_json::from_str(&raw)
        .map_err(|e| format!("Invalid JSON in {}: {e}", config_path.display()))?;

    let Some(config_object) = config.as_object_mut() else {
        return Err("Config is not a JSON object".into());
    };

    let Some(servers_value) = config_object.get_mut("mcpServers") else {
        return Ok(false);
    };

    let Some(servers) = servers_value.as_object_mut() else {
        return Err("mcpServers is not a JSON object".into());
    };

    let removed_primary = servers.remove(MCP_SERVER_NAME).is_some();
    if !removed_primary {
        return Ok(false);
    }

    if servers.is_empty() {
        config_object.remove("mcpServers");
    }

    let json = serde_json::to_string_pretty(&config)
        .map_err(|e| format!("Failed to serialize config: {e}"))?;
    std::fs::write(config_path, json)
        .map_err(|e| format!("Cannot write {}: {e}", config_path.display()))?;

    Ok(true)
}

fn mcp_removal_status(removed_configs: &[bool]) -> String {
    if removed_configs.iter().any(|removed| *removed) {
        "removed".to_string()
    } else {
        "already_absent".to_string()
    }
}

pub fn remove_mcp() -> String {
    remove_registered_configs(&mcp_config_paths(), opencode::config_path().as_deref())
}

fn remove_registered_configs(config_paths: &[PathBuf], opencode_path: Option<&Path>) -> String {
    let removed_standard = remove_mcp_from_configs(config_paths) == "removed";
    let removed_opencode = opencode_path.is_some_and(|config_path| {
        opencode::remove_config(config_path).unwrap_or_else(|e| {
            log::warn!("Failed to update {}: {}", config_path.display(), e);
            false
        })
    });

    mcp_removal_status(&[removed_standard, removed_opencode])
}

/// Check whether the MCP server is properly installed and registered.
///
/// Returns `Installed` when the Ink entry exists for the active document root in
/// an external AI tool config and the referenced index.js file is present.
/// Otherwise returns `NotInstalled`.
pub fn check_mcp_status(document_root_path: &str) -> McpStatus {
    let Ok(document_root) = registration_document_root(document_root_path) else {
        return McpStatus::NotInstalled;
    };
    check_mcp_status_with_configs(
        &document_root,
        &mcp_config_paths(),
        opencode::config_path().as_deref(),
    )
}

fn check_mcp_status_with_configs(
    document_root: &str,
    config_paths: &[PathBuf],
    opencode_path: Option<&Path>,
) -> McpStatus {
    let installed_standard = config_paths.iter().any(|config_path| {
        read_registered_mcp_entry(config_path).is_some_and(|entry| {
            entry_uses_stdio(&entry)
                && entry_index_js_exists(&entry)
                && entry_has_ui_port(&entry)
                && scope_config::environment_authorizes_root(&entry["env"], document_root)
        })
    });
    let installed_opencode = opencode_path.is_some_and(|config_path| {
        opencode::read_registered_entry(config_path).is_some_and(|entry| {
            opencode::entry_is_installed(&entry)
                && scope_config::environment_authorizes_root(&entry["environment"], document_root)
        })
    });

    if installed_standard || installed_opencode {
        McpStatus::Installed
    } else {
        McpStatus::NotInstalled
    }
}

#[cfg(test)]
mod tests;
