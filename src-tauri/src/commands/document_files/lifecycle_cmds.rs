use crate::commands::expand_tilde;
use std::path::Path;

#[tauri::command]
pub fn create_document_folder(target_path: String) -> Result<String, String> {
    let path = expand_tilde(&target_path).into_owned();
    let directory = Path::new(&path);
    initialize_document_folder(directory)?;
    Ok(canonical_directory_path_string(directory))
}

fn initialize_document_folder(directory: &Path) -> Result<(), String> {
    ensure_directory_is_missing_or_empty(directory)?;
    std::fs::create_dir_all(directory)
        .map_err(|e| format!("Failed to create document directory: {e}"))?;

    Ok(())
}

fn ensure_directory_is_missing_or_empty(directory: &Path) -> Result<(), String> {
    if !directory.exists() {
        return Ok(());
    }

    let metadata = std::fs::metadata(directory)
        .map_err(|e| format!("Failed to inspect target folder: {e}"))?;
    if !metadata.is_dir() {
        return Err("Choose a folder path".to_string());
    }

    let has_entries = std::fs::read_dir(directory)
        .map_err(|e| format!("Failed to inspect target folder: {e}"))?
        .next()
        .is_some();
    if has_entries {
        return Err("Choose an empty folder to create a document directory".to_string());
    }

    Ok(())
}

fn canonical_directory_path_string(directory: &Path) -> String {
    directory
        .canonicalize()
        .unwrap_or_else(|_| directory.to_path_buf())
        .to_string_lossy()
        .to_string()
}

#[tauri::command]
pub async fn check_document_root_exists(path: String) -> Result<bool, String> {
    tokio::task::spawn_blocking(move || Path::new(&*expand_tilde(&path)).is_dir())
        .await
        .map_err(|error| format!("Folder availability task failed: {error}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn creating_a_document_folder_does_not_seed_metadata_or_git() {
        let dir = tempfile::TempDir::new().unwrap();
        let folder = dir.path().join("documents");
        initialize_document_folder(&folder).unwrap();
        assert_eq!(fs::read_dir(&folder).unwrap().count(), 0);
    }

    #[test]
    fn empty_document_root_target_validation_allows_missing_or_empty_directories() {
        let dir = tempfile::TempDir::new().unwrap();
        let missing = dir.path().join("new-vault");
        let empty = dir.path().join("empty-vault");
        fs::create_dir(&empty).unwrap();

        assert_eq!(ensure_directory_is_missing_or_empty(&missing), Ok(()));
        assert_eq!(ensure_directory_is_missing_or_empty(&empty), Ok(()));
    }

    #[test]
    fn empty_document_root_target_validation_rejects_files_and_nonempty_directories() {
        let dir = tempfile::TempDir::new().unwrap();
        let file = dir.path().join("vault.md");
        let nonempty = dir.path().join("vault");
        fs::write(&file, "# Not a folder").unwrap();
        fs::create_dir(&nonempty).unwrap();
        fs::write(nonempty.join("note.md"), "# Existing note").unwrap();

        assert_eq!(
            ensure_directory_is_missing_or_empty(&file),
            Err("Choose a folder path".to_string())
        );
        assert_eq!(
            ensure_directory_is_missing_or_empty(&nonempty),
            Err("Choose an empty folder to create a document directory".to_string())
        );
    }

    #[test]
    fn canonical_document_root_path_uses_existing_canonical_path_or_original_path() {
        let dir = tempfile::TempDir::new().unwrap();
        let existing = dir.path().join("existing");
        let missing = dir.path().join("missing");
        fs::create_dir(&existing).unwrap();

        assert_eq!(
            canonical_directory_path_string(&existing),
            existing.canonicalize().unwrap().to_string_lossy()
        );
        assert_eq!(
            canonical_directory_path_string(&missing),
            missing.to_string_lossy()
        );
    }

    #[tokio::test]
    async fn document_root_availability_accepts_plain_directories_only() {
        let dir = tempfile::TempDir::new().unwrap();
        let file = dir.path().join("document.md");
        fs::write(&file, "# Existing document").unwrap();
        assert!(
            check_document_root_exists(dir.path().to_string_lossy().into())
                .await
                .unwrap()
        );
        assert!(!check_document_root_exists(file.to_string_lossy().into())
            .await
            .unwrap());
        assert!(
            !check_document_root_exists(dir.path().join("missing").to_string_lossy().into())
                .await
                .unwrap()
        );
    }
}
