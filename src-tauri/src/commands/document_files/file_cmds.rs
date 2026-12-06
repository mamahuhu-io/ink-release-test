use crate::file_index::{FileEntry, FolderNode};
use crate::filesystem::filename_rules::validate_folder_name;
use crate::{document_assets, file_index, filesystem};
use std::path::{Path, PathBuf};

use super::boundary::{
    with_boundary, with_document_path, with_existing_paths, with_requested_root,
    with_validated_path, ValidatedPathMode,
};

const LOCALIZED_ERROR_PREFIX: &str = "ink:i18n-error:";
const FILE_ACTION_INSPECT_PATH_ERROR_KEY: &str = "fileActions.error.inspectPath";
const FILE_ACTION_PATH_MISSING_ERROR_KEY: &str = "fileActions.error.pathMissing";

fn with_external_file_path<T>(
    path: &Path,
    document_root_path: Option<&Path>,
    action: impl FnOnce(&Path) -> Result<T, String>,
) -> Result<T, String> {
    with_document_path(
        path,
        document_root_path,
        ValidatedPathMode::Existing,
        action,
    )
}

fn with_expanded_document_root<T>(
    path: &Path,
    action: impl FnOnce(&Path) -> Result<T, String>,
) -> Result<T, String> {
    with_requested_root_path(path, |root| action(Path::new(root)))
}

fn with_requested_root_path<T>(
    document_root_path: &Path,
    action: impl FnOnce(&str) -> Result<T, String>,
) -> Result<T, String> {
    let raw_document_root_path = document_root_path.to_string_lossy();
    with_requested_root(raw_document_root_path.as_ref(), action)
}

fn sync_image_asset_scope(
    app_handle: &tauri::AppHandle,
    requested_root: &str,
) -> Result<(), String> {
    #[cfg(desktop)]
    crate::sync_document_asset_scope(app_handle, Path::new(requested_root))?;
    #[cfg(not(desktop))]
    let _ = requested_root;
    #[cfg(not(desktop))]
    let _ = app_handle;
    Ok(())
}

fn with_image_asset_scope(
    app_handle: &tauri::AppHandle,
    document_root_path: &Path,
    action: impl FnOnce(&str) -> Result<String, String>,
) -> Result<String, String> {
    use tauri::Manager;
    let root =
        with_requested_root_path(document_root_path, |root| Ok(root.to_owned())).or_else(|_| {
            crate::document_access::attachment_directory(document_root_path)
                .map(|root| root.to_string_lossy().into_owned())
        })?;
    let saved_path = action(&root)?;
    app_handle
        .asset_protocol_scope()
        .allow_file(&saved_path)
        .map_err(|error| error.to_string())?;
    Ok(saved_path)
}

#[tauri::command]
pub fn sync_document_root_asset_scope_for_window(
    app_handle: tauri::AppHandle,
    document_root_path: PathBuf,
) -> Result<(), String> {
    with_requested_root_path(document_root_path.as_path(), |requested_root| {
        sync_image_asset_scope(&app_handle, requested_root)
    })
}

#[tauri::command]
pub fn open_file_external(
    app_handle: tauri::AppHandle,
    path: PathBuf,
    document_root_path: Option<PathBuf>,
) -> Result<(), String> {
    with_external_file_path(
        path.as_path(),
        document_root_path.as_deref(),
        |validated_path| open_path_with_default_app(&app_handle, validated_path),
    )
}

#[derive(Debug, Eq, PartialEq)]
enum FileManagerRevealAction {
    OpenPath(PathBuf),
    RevealItemInDir(PathBuf),
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
enum RevealPlatform {
    Windows,
    Other,
}

fn current_reveal_platform() -> RevealPlatform {
    if cfg!(windows) {
        RevealPlatform::Windows
    } else {
        RevealPlatform::Other
    }
}

fn open_path_with_default_app(app_handle: &tauri::AppHandle, path: &Path) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;

    app_handle
        .opener()
        .open_path(path.to_string_lossy().into_owned(), None::<String>)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn reveal_path_in_file_manager(
    app_handle: tauri::AppHandle,
    path: PathBuf,
) -> Result<(), String> {
    let action = file_manager_reveal_action(path.as_path(), current_reveal_platform())?;
    perform_file_manager_reveal(&app_handle, action)
}

fn file_manager_reveal_action(
    path: &Path,
    platform: RevealPlatform,
) -> Result<FileManagerRevealAction, String> {
    if !path.try_exists().map_err(|error| {
        localized_reveal_error(
            FILE_ACTION_INSPECT_PATH_ERROR_KEY,
            serde_json::json!({ "error": error.to_string() }),
        )
    })? {
        return Err(localized_reveal_error(
            FILE_ACTION_PATH_MISSING_ERROR_KEY,
            serde_json::json!({ "path": path.display().to_string() }),
        ));
    }

    if platform == RevealPlatform::Windows && path.is_dir() {
        return Ok(FileManagerRevealAction::OpenPath(path.to_path_buf()));
    }

    Ok(FileManagerRevealAction::RevealItemInDir(path.to_path_buf()))
}

fn localized_reveal_error(key: &str, values: serde_json::Value) -> String {
    let payload = serde_json::json!({
        "key": key,
        "values": values,
    });
    format!("{LOCALIZED_ERROR_PREFIX}{payload}")
}

fn perform_file_manager_reveal(
    app_handle: &tauri::AppHandle,
    action: FileManagerRevealAction,
) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;

    match action {
        FileManagerRevealAction::OpenPath(path) => app_handle
            .opener()
            .open_path(path.to_string_lossy().into_owned(), None::<String>),
        FileManagerRevealAction::RevealItemInDir(path) => {
            app_handle.opener().reveal_item_in_dir(path)
        }
    }
    .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn delete_document(path: PathBuf) -> Result<String, String> {
    with_validated_path(
        path.to_string_lossy().as_ref(),
        None,
        ValidatedPathMode::Existing,
        filesystem::delete_document,
    )
}

#[tauri::command]
pub fn batch_delete_documents(paths: Vec<PathBuf>) -> Result<Vec<String>, String> {
    let raw_paths = paths
        .iter()
        .map(|path| path.to_string_lossy().into_owned())
        .collect::<Vec<_>>();
    with_existing_paths(&raw_paths, None, |validated_paths| {
        filesystem::batch_delete_documents(&validated_paths)
    })
}

#[tauri::command]
pub fn create_folder(
    document_root_path: PathBuf,
    folder_name: PathBuf,
    parent_path: Option<PathBuf>,
) -> Result<String, String> {
    let raw_document_root_path = document_root_path.to_string_lossy();
    with_boundary(Some(raw_document_root_path.as_ref()), |boundary| {
        let folder_name = folder_name.to_string_lossy();
        let relative_path = match parent_path.as_deref() {
            Some(parent) if !parent.as_os_str().is_empty() => parent.join(folder_name.as_ref()),
            _ => PathBuf::from(folder_name.as_ref()),
        };
        let folder_path = boundary.child_path(&relative_path.to_string_lossy())?;
        validate_folder_name(folder_name.as_ref())?;
        ensure_missing_folder(&folder_path, folder_name.as_ref())?;
        std::fs::create_dir_all(&folder_path)
            .map_err(|e| format!("Failed to create folder: {e}"))?;
        Ok(folder_name.into_owned())
    })
}

fn ensure_missing_folder(folder_path: &Path, folder_name: &str) -> Result<(), String> {
    if folder_path.exists() {
        return Err(format!("Folder '{folder_name}' already exists"));
    }
    Ok(())
}

fn scan_visible_file_entries(document_root_path: &Path) -> Result<Vec<FileEntry>, String> {
    let entries = file_index::scan_document_index_cached(document_root_path)?;
    Ok(filter_visible_file_entries(
        document_root_path,
        entries,
        crate::settings::hide_gitignored_files_enabled(),
    ))
}

fn filter_visible_file_entries(
    document_root_path: &Path,
    entries: Vec<FileEntry>,
    hide_gitignored: bool,
) -> Vec<FileEntry> {
    file_index::filter_gitignored_entries(document_root_path, entries, hide_gitignored)
}

fn scan_visible_document_folders(document_root_path: &Path) -> Result<Vec<FolderNode>, String> {
    let folders = file_index::scan_document_folders(document_root_path)?;
    Ok(file_index::filter_gitignored_folders(
        document_root_path,
        folders,
        crate::settings::hide_gitignored_files_enabled(),
    ))
}

#[tauri::command]
pub fn save_image(
    app_handle: tauri::AppHandle,
    document_root_path: PathBuf,
    filename: String,
    data: String,
) -> Result<String, String> {
    with_image_asset_scope(
        &app_handle,
        document_root_path.as_path(),
        |requested_root| document_assets::save_image(requested_root, &filename, &data),
    )
}

#[tauri::command]
pub fn copy_image_to_document_root(
    app_handle: tauri::AppHandle,
    document_root_path: PathBuf,
    source_path: PathBuf,
) -> Result<String, String> {
    with_image_asset_scope(
        &app_handle,
        document_root_path.as_path(),
        |requested_root| {
            document_assets::copy_image_to_document_root(
                requested_root,
                source_path.to_string_lossy().as_ref(),
            )
        },
    )
}

#[tauri::command]
pub async fn download_remote_image_to_document_root(
    app_handle: tauri::AppHandle,
    document_root_path: PathBuf,
    url: String,
) -> Result<String, String> {
    tokio::task::spawn_blocking(move || {
        with_image_asset_scope(
            &app_handle,
            document_root_path.as_path(),
            |requested_root| document_assets::download_remote_image(requested_root, &url),
        )
    })
    .await
    .map_err(|error| format!("Remote image task failed: {error}"))?
}

#[tauri::command]
pub async fn list_document_files(path: PathBuf) -> Result<Vec<FileEntry>, String> {
    tokio::task::spawn_blocking(move || {
        with_expanded_document_root(path.as_path(), scan_visible_file_entries)
    })
    .await
    .map_err(|e| format!("Task panicked: {e}"))?
}

#[tauri::command]
pub async fn read_document_index_snapshot(path: PathBuf) -> Result<Option<Vec<FileEntry>>, String> {
    let hide_gitignored = crate::settings::hide_gitignored_files_enabled();
    tokio::task::spawn_blocking(move || {
        with_expanded_document_root(path.as_path(), |document_root_path| {
            let snapshot = file_index::read_document_index_snapshot(document_root_path)?;
            Ok(snapshot.map(|entries| {
                filter_visible_file_entries(document_root_path, entries, hide_gitignored)
            }))
        })
    })
    .await
    .map_err(|e| format!("Task panicked: {e}"))?
}

#[tauri::command]
pub async fn list_document_folders(path: PathBuf) -> Result<Vec<FolderNode>, String> {
    tokio::task::spawn_blocking(move || {
        with_expanded_document_root(path.as_path(), scan_visible_document_folders)
    })
    .await
    .map_err(|e| format!("Task panicked: {e}"))?
}

#[cfg(test)]
#[path = "file_cmds_tests.rs"]
mod tests;
