use std::path::{Path, PathBuf};
use std::process::Child;
use std::sync::Mutex;

pub(crate) struct WsBridgeChild(pub(crate) Mutex<Option<Child>>);

pub(crate) fn selected_mcp_bridge_document_roots(
    document_locations: &crate::document_locations::DocumentLocations,
) -> Vec<PathBuf> {
    let mut paths = Vec::new();
    if let Some(selected_root) = document_locations
        .selected_root
        .as_deref()
        .map(str::trim)
        .filter(|path| !path.is_empty())
    {
        push_unique_mcp_bridge_document_root(&mut paths, selected_root);
    }

    paths
}

fn push_unique_mcp_bridge_document_root(paths: &mut Vec<PathBuf>, path: &str) {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return;
    }
    let path = PathBuf::from(trimmed);
    if paths.iter().any(|existing| existing == &path) {
        return;
    }
    paths.push(path);
}

pub(crate) fn validate_mcp_bridge_document_root(
    document_root_path: &Path,
) -> Result<PathBuf, String> {
    let resolved = std::fs::canonicalize(document_root_path).map_err(|error| {
        format!(
            "MCP bridge document root is not available: {} ({error})",
            document_root_path.display()
        )
    })?;

    if !resolved.is_dir() {
        return Err(format!(
            "MCP bridge document root is not available: {} is not a directory",
            document_root_path.display()
        ));
    }

    Ok(resolved)
}

pub(crate) fn stop_ws_bridge_child(active_child: &mut Option<Child>) {
    if let Some(mut child) = active_child.take() {
        let _ = child.kill();
        let _ = child.wait();
        log::info!("ws-bridge child process stopped");
    }
}

pub(crate) fn sync_document_root_bridge(
    app_handle: &tauri::AppHandle,
    document_root_path: Option<&Path>,
    selected_root_paths: &[PathBuf],
) -> Result<&'static str, String> {
    use tauri::Manager;

    let state: tauri::State<'_, WsBridgeChild> = app_handle.state();
    let mut active_child = state
        .0
        .lock()
        .map_err(|_| "Failed to lock ws-bridge state".to_string())?;

    let Some(document_root_path) = document_root_path else {
        stop_ws_bridge_child(&mut active_child);
        return Ok("stopped");
    };

    let resolved_document_root = match validate_mcp_bridge_document_root(document_root_path) {
        Ok(path) => path,
        Err(error) => {
            stop_ws_bridge_child(&mut active_child);
            return Err(error);
        }
    };

    stop_ws_bridge_child(&mut active_child);

    let resolved_selected_root_paths = selected_root_paths
        .iter()
        .filter_map(|path| validate_mcp_bridge_document_root(path).ok())
        .collect::<Vec<_>>();
    let child = crate::mcp::spawn_ws_bridge_with_paths(
        &resolved_document_root,
        &resolved_selected_root_paths,
    )?;

    *active_child = Some(child);
    Ok("started")
}

fn spawn_background_task<F>(thread_name: &'static str, task: F)
where
    F: FnOnce() + Send + 'static,
{
    if let Err(error) = std::thread::Builder::new()
        .name(thread_name.into())
        .spawn(task)
    {
        log::warn!("Failed to start {thread_name}: {error}");
    }
}

fn sync_selected_document_root_bridge(app_handle: &tauri::AppHandle) {
    let document_root_paths = match crate::document_locations::load_document_locations() {
        Ok(document_locations) => selected_mcp_bridge_document_roots(&document_locations),
        Err(error) => {
            log::warn!("Failed to load active document root for ws-bridge startup: {error}");
            Vec::new()
        }
    };

    let Some(document_root_path) = document_root_paths.first() else {
        log::info!("ws-bridge not started: no active document root selected");
        return;
    };

    if let Err(error) =
        sync_document_root_bridge(app_handle, Some(document_root_path), &document_root_paths)
    {
        log::warn!("Failed to start ws-bridge: {error}");
    }
}

pub(crate) fn spawn_initial_ws_bridge_sync(app: &tauri::App) {
    let app_handle = app.handle().clone();
    spawn_background_task("ink-ws-bridge-startup", move || {
        #[cfg(target_os = "linux")]
        if crate::linux_appimage::is_running() {
            let app_version = app_handle.package_info().version.to_string();
            if let Err(error) = crate::mcp::extract_mcp_server_to_stable_dir(&app_version) {
                log::warn!("Failed to extract MCP server to stable path: {error}");
            }
        }

        sync_selected_document_root_bridge(&app_handle);
    });
}
