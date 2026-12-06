use crate::filesystem::{self, FolderRenameResult};

use super::expand_tilde;

#[tauri::command]
pub fn rename_folder(
    document_root_path: String,
    folder_path: String,
    new_name: String,
) -> Result<FolderRenameResult, String> {
    let document_root_path = expand_tilde(&document_root_path);
    filesystem::rename_folder(
        std::path::Path::new(document_root_path.as_ref()),
        &folder_path,
        &new_name,
    )
}

#[tauri::command]
pub fn delete_folder(document_root_path: String, folder_path: String) -> Result<String, String> {
    let document_root_path = expand_tilde(&document_root_path);
    filesystem::delete_folder(
        std::path::Path::new(document_root_path.as_ref()),
        &folder_path,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn folder_commands_route_through_document_root_path_boundary() {
        let dir = tempfile::TempDir::new().unwrap();
        let document_root_path = dir.path().to_string_lossy().to_string();
        let folder = dir.path().join("Inbox");
        std::fs::create_dir(&folder).unwrap();
        std::fs::write(folder.join("note.md"), "# Note\n").unwrap();

        let renamed = rename_folder(
            document_root_path.clone(),
            "Inbox".to_string(),
            "Organized".to_string(),
        )
        .unwrap();
        assert!(renamed.new_path.ends_with("Organized"));
        assert!(dir.path().join("Organized/note.md").exists());

        let deleted = delete_folder(document_root_path, "Organized".to_string()).unwrap();
        assert_eq!(deleted, "Organized");
        assert!(!dir.path().join("Organized").exists());
    }
}
