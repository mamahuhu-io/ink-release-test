use crate::file_index::FileEntry;
use crate::search::SearchResponse;
use crate::{file_index, search};
use std::path::{Path, PathBuf};

use super::boundary::{with_requested_root, with_validated_path, ValidatedPathMode};

#[tauri::command]
pub fn read_file_entry(
    path: PathBuf,
    document_root_path: Option<PathBuf>,
) -> Result<FileEntry, String> {
    let raw_path = path.to_string_lossy();
    let raw_document_root_path = document_root_path
        .as_ref()
        .map(|value| value.to_string_lossy().into_owned());
    with_validated_path(
        &raw_path,
        raw_document_root_path.as_deref(),
        ValidatedPathMode::Existing,
        |validated_path| file_index::read_file_entry(Path::new(validated_path)),
    )
}

#[tauri::command]
pub async fn refresh_document_index(
    app_handle: tauri::AppHandle,
    path: String,
) -> Result<Vec<crate::file_index::FileEntry>, String> {
    let path = with_requested_root(&path, |root| Ok(root.to_owned()))?;
    crate::sync_document_asset_scope(&app_handle, Path::new(&path))?;
    tokio::task::spawn_blocking(move || {
        let document_root_path = Path::new(&path);
        let entries = file_index::refresh_document_index_cache(document_root_path)?;
        Ok(file_index::filter_gitignored_entries(
            document_root_path,
            entries,
            crate::settings::hide_gitignored_files_enabled(),
        ))
    })
    .await
    .map_err(|e| format!("Task panicked: {e}"))?
}

#[tauri::command]
pub async fn search_document_files(
    document_root_path: String,
    query: String,
    limit: Option<usize>,
    exclude_frontmatter: Option<bool>,
) -> Result<SearchResponse, String> {
    let document_root_path = with_requested_root(&document_root_path, |root| Ok(root.to_owned()))?;
    let limit = limit.unwrap_or(20);
    let exclude_frontmatter = exclude_frontmatter.unwrap_or(false);
    tokio::task::spawn_blocking(move || {
        search::search_document_files_with_options(search::SearchOptions {
            document_root_path,
            query,
            mode: "keyword".to_string(),
            limit,
            hide_gitignored_files: crate::settings::hide_gitignored_files_enabled(),
            exclude_frontmatter,
        })
    })
    .await
    .map_err(|e| format!("Search task failed: {e}"))?
}

#[cfg(test)]
mod tests {
    use super::{read_file_entry, search_document_files};
    use std::path::Path;

    fn write_note(root: &Path, name: &str, content: &str) -> std::path::PathBuf {
        let path = root.join(name);
        std::fs::write(&path, content).unwrap();
        path
    }

    #[test]
    fn read_file_entry_command_reads_note_inside_document_root() {
        let dir = tempfile::TempDir::new().unwrap();
        let file_path = write_note(dir.path(), "note.md", "# Reloaded Title\n\nBody");

        let entry = read_file_entry(file_path, Some(dir.path().to_path_buf())).unwrap();

        assert_eq!(entry.title, "Reloaded Title");
    }

    #[tokio::test]
    async fn search_document_files_command_uses_default_limit_and_returns_results() {
        let dir = tempfile::Builder::new()
            .prefix("scan-search-")
            .tempdir_in(std::env::current_dir().unwrap())
            .unwrap();
        write_note(dir.path(), "search.md", "# Searchable\n\nneedle");

        let response = search_document_files(
            dir.path().to_string_lossy().into_owned(),
            "needle".to_string(),
            None,
            None,
        )
        .await
        .unwrap();

        assert_eq!(response.results.len(), 1);
        assert_eq!(response.results[0].title, "Searchable");
        assert_eq!(response.mode, "keyword");
    }

    #[tokio::test]
    async fn search_document_files_command_honors_explicit_limit() {
        let dir = tempfile::Builder::new()
            .prefix("scan-search-limit-")
            .tempdir_in(std::env::current_dir().unwrap())
            .unwrap();
        write_note(dir.path(), "first.md", "# First\n\nneedle");
        write_note(dir.path(), "second.md", "# Second\n\nneedle");

        let response = search_document_files(
            dir.path().to_string_lossy().into_owned(),
            "needle".to_string(),
            Some(1),
            None,
        )
        .await
        .unwrap();

        assert_eq!(response.results.len(), 1);
    }
}
