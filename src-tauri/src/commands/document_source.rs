use crate::document_source;
use std::path::PathBuf;

use super::document_files::boundary::{with_document_path, with_validated_path, ValidatedPathMode};

fn with_writable_document_source_path<T>(
    path: PathBuf,
    document_root_path: Option<PathBuf>,
    action: impl FnOnce(&str) -> Result<T, String>,
) -> Result<T, String> {
    with_validated_path(
        path.to_string_lossy().as_ref(),
        document_root_path
            .as_ref()
            .map(|value| value.to_string_lossy())
            .as_deref(),
        ValidatedPathMode::Writable,
        action,
    )
}

#[tauri::command]
pub fn read_document_source(
    path: PathBuf,
    document_root_path: Option<PathBuf>,
) -> Result<String, String> {
    with_document_path(
        path.as_path(),
        document_root_path.as_deref(),
        ValidatedPathMode::Existing,
        document_source::read_document_source,
    )
}

#[tauri::command]
pub fn validate_document_source(
    path: PathBuf,
    content: String,
    document_root_path: Option<PathBuf>,
) -> Result<bool, String> {
    with_document_path(
        path.as_path(),
        document_root_path.as_deref(),
        ValidatedPathMode::Existing,
        |validated_path| document_source::document_source_matches(validated_path, &content),
    )
}

#[tauri::command]
pub async fn save_document_source(
    path: PathBuf,
    content: String,
    document_root_path: Option<PathBuf>,
) -> Result<(), String> {
    tokio::task::spawn_blocking(move || {
        with_writable_document_source_path(path, document_root_path, |validated_path| {
            document_source::save_document_source(validated_path, &content)
        })
    })
    .await
    .map_err(|e| format!("Task panicked: {e}"))?
}

#[tauri::command]
pub fn create_document_source(
    path: PathBuf,
    content: String,
    document_root_path: Option<PathBuf>,
) -> Result<(), String> {
    with_writable_document_source_path(path, document_root_path, |validated_path| {
        document_source::create_document_source(validated_path, &content)
    })
}
