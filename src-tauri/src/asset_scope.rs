use std::path::{Path, PathBuf};
use std::sync::Mutex;

pub(crate) struct AllowedAssetScopeRoots(pub(crate) Mutex<Vec<PathBuf>>);

pub(crate) fn document_asset_scope_roots(
    document_root_path: &Path,
) -> Result<Vec<PathBuf>, String> {
    let canonical_document_root_path =
        std::fs::canonicalize(document_root_path).map_err(|error| {
            format!(
                "Failed to resolve asset scope for {}: {error}",
                document_root_path.display()
            )
        })?;
    let mut roots = vec![canonical_document_root_path.clone()];
    let requested_document_root_path = document_root_path.to_path_buf();
    if requested_document_root_path != canonical_document_root_path {
        roots.push(requested_document_root_path);
    }
    Ok(roots)
}

pub(crate) fn missing_asset_scope_roots(
    allowed_roots: &[PathBuf],
    requested_roots: &[PathBuf],
) -> Vec<PathBuf> {
    requested_roots
        .iter()
        .filter(|root| !allowed_roots.contains(root))
        .cloned()
        .collect()
}

pub(crate) fn sync_document_asset_scope(
    app_handle: &tauri::AppHandle,
    document_root_path: &Path,
) -> Result<(), String> {
    use tauri::Manager;

    let requested_roots = document_asset_scope_roots(document_root_path)?;
    let scope = app_handle.asset_protocol_scope();
    let state: tauri::State<'_, AllowedAssetScopeRoots> = app_handle.state();
    let mut allowed_roots = state
        .0
        .lock()
        .map_err(|_| "Failed to lock asset scope state".to_string())?;
    let roots_to_allow = missing_asset_scope_roots(&allowed_roots, &requested_roots);

    for root in &roots_to_allow {
        scope.allow_directory(root, true).map_err(|error| {
            format!(
                "Failed to allow asset access for {}: {error}",
                root.display()
            )
        })?;
    }

    allowed_roots.extend(roots_to_allow);
    Ok(())
}
