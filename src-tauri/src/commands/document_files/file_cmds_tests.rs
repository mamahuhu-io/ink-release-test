use super::*;
use crate::commands::document_source::{
    create_document_source, read_document_source, save_document_source, validate_document_source,
};
use std::fs;
use tempfile::TempDir;

fn document_root(dir: &TempDir) -> PathBuf {
    dir.path().to_path_buf()
}

fn file_path(dir: &TempDir, name: &str) -> PathBuf {
    dir.path().join(name)
}

#[tokio::test]
async fn note_content_commands_roundtrip_with_requested_document_root() {
    let dir = TempDir::new().unwrap();
    let root = document_root(&dir);
    let note = file_path(&dir, "notes/command-note.md");

    create_document_source(
        note.clone(),
        "# Command Note\n".to_string(),
        Some(root.clone()),
    )
    .unwrap();
    assert_eq!(
        read_document_source(note.clone(), Some(root.clone())).unwrap(),
        "# Command Note\n"
    );

    let original_metadata =
        "---\ntitle: User Chosen Title\ncustom: untouched\n---\n# Command Note\nBody\n";
    save_document_source(note.clone(), original_metadata.into(), Some(root.clone()))
        .await
        .unwrap();
    assert_eq!(
        read_document_source(note.clone(), Some(root.clone())).unwrap(),
        original_metadata
    );

    save_document_source(
        note.clone(),
        "# Updated Command Note\n".to_string(),
        Some(root.clone()),
    )
    .await
    .unwrap();
    assert_eq!(
        read_document_source(note, Some(root)).unwrap(),
        "# Updated Command Note\n"
    );
}

#[tokio::test]
async fn note_content_commands_accept_windows_sensitive_valid_segments() {
    let dir = TempDir::new().unwrap();
    let root = document_root(&dir);
    let note = root
        .join("@raflymln")
        .join("notes with spaces")
        .join("résumé note.md");

    save_document_source(
        note.clone(),
        "# Windows-Sensitive Path\n\nBody\n".to_string(),
        Some(root.clone()),
    )
    .await
    .unwrap();

    assert_eq!(
        read_document_source(note, Some(root)).unwrap(),
        "# Windows-Sensitive Path\n\nBody\n"
    );
}

#[tokio::test]
async fn folder_and_listing_commands_use_expanded_document_root_root() {
    let dir = TempDir::new().unwrap();
    let root = document_root(&dir);
    fs::write(dir.path().join("root.md"), "# Root\n").unwrap();

    assert_eq!(
        create_folder(root.clone(), PathBuf::from("Projects"), None).unwrap(),
        "Projects"
    );
    fs::write(dir.path().join("Projects/project.md"), "# Project\n").unwrap();

    let entries = list_document_files(root.clone()).await.unwrap();
    assert!(entries.iter().any(|entry| entry.filename == "root.md"));
    assert!(entries.iter().any(|entry| entry.filename == "project.md"));

    let folders = list_document_folders(root).await.unwrap();
    assert!(folders.iter().any(|folder| folder.name == "Projects"));
}

#[test]
fn startup_snapshot_visibility_keeps_snapshot_and_filters_ignored_entries() {
    let dir = TempDir::new().unwrap();
    fs::write(dir.path().join("visible.md"), "# Visible\n").unwrap();
    fs::write(dir.path().join("ignored.md"), "# Ignored\n").unwrap();
    fs::write(dir.path().join(".gitignore"), "ignored.md\n").unwrap();
    std::process::Command::new("git")
        .arg("init")
        .current_dir(dir.path())
        .output()
        .unwrap();
    let entries = file_index::scan_document_index_cached(dir.path()).unwrap();

    let visible = filter_visible_file_entries(dir.path(), entries, true);

    assert!(visible.iter().any(|entry| entry.filename == "visible.md"));
    assert!(!visible.iter().any(|entry| entry.filename == "ignored.md"));
}

#[test]
fn commands_reject_paths_outside_requested_document_root() {
    let document_root = TempDir::new().unwrap();
    let outside = TempDir::new().unwrap();
    let outside_note = outside.path().join("outside.md");
    fs::write(&outside_note, "# Outside\n").unwrap();

    let error =
        read_document_source(outside_note, Some(document_root.path().to_path_buf())).unwrap_err();
    assert!(error.contains("native.error.pathOutsideDocumentFolder"));

    let folder_error = create_folder(
        document_root.path().to_path_buf(),
        PathBuf::from("../escape"),
        None,
    )
    .unwrap_err();
    assert!(folder_error.contains("native.error.pathOutsideDocumentFolder"));
}

#[test]
fn external_file_paths_accept_files_inside_requested_document_root() {
    let dir = TempDir::new().unwrap();
    let root = document_root(&dir);
    let attachment = file_path(&dir, "attachments/photo.png");
    fs::create_dir_all(attachment.parent().unwrap()).unwrap();
    fs::write(&attachment, "image-bytes").unwrap();

    let validated = with_external_file_path(
        attachment.as_path(),
        Some(root.as_path()),
        |validated_path| Ok(validated_path.to_path_buf()),
    )
    .unwrap();

    assert_eq!(validated, attachment);
}

#[test]
fn external_file_paths_reject_files_outside_requested_document_root() {
    let document_root = TempDir::new().unwrap();
    let outside = TempDir::new().unwrap();
    let outside_file = outside.path().join("photo.png");
    fs::write(&outside_file, "image-bytes").unwrap();

    let error = with_external_file_path(
        outside_file.as_path(),
        Some(document_root.path()),
        |validated_path| Ok(validated_path.to_path_buf()),
    )
    .unwrap_err();

    assert!(error.contains("native.error.pathOutsideDocumentFolder"));
}

#[test]
fn windows_folder_reveal_opens_nested_directory() {
    let dir = TempDir::new().unwrap();
    let nested = dir.path().join("Folder With Spaces").join("Nested");
    fs::create_dir_all(&nested).unwrap();

    let action = file_manager_reveal_action(nested.as_path(), RevealPlatform::Windows).unwrap();

    assert_eq!(action, FileManagerRevealAction::OpenPath(nested));
}

#[test]
fn windows_file_reveal_still_selects_file_in_parent() {
    let dir = TempDir::new().unwrap();
    let file = file_path(&dir, "Folder With Spaces/project.md");
    fs::create_dir_all(file.parent().unwrap()).unwrap();
    fs::write(&file, "# Project\n").unwrap();

    let action = file_manager_reveal_action(file.as_path(), RevealPlatform::Windows).unwrap();

    assert_eq!(action, FileManagerRevealAction::RevealItemInDir(file));
}

#[test]
fn non_windows_folder_reveal_still_selects_folder_in_parent() {
    let dir = TempDir::new().unwrap();
    let nested = dir.path().join("Folder With Spaces").join("Nested");
    fs::create_dir_all(&nested).unwrap();

    let action = file_manager_reveal_action(nested.as_path(), RevealPlatform::Other).unwrap();

    assert_eq!(action, FileManagerRevealAction::RevealItemInDir(nested));
}

#[test]
fn file_manager_reveal_rejects_missing_paths() {
    let dir = TempDir::new().unwrap();
    let missing = dir.path().join("missing");

    let error = file_manager_reveal_action(missing.as_path(), RevealPlatform::Windows).unwrap_err();

    assert!(error.starts_with(LOCALIZED_ERROR_PREFIX));
    assert!(error.contains(FILE_ACTION_PATH_MISSING_ERROR_KEY));
    assert!(error.contains("missing"));
}

#[test]
fn validate_note_content_compares_against_disk() {
    let dir = TempDir::new().unwrap();
    let root = document_root(&dir);
    let note = file_path(&dir, "note.md");
    fs::write(&note, "# Fresh\n").unwrap();

    assert!(
        validate_document_source(note.clone(), "# Fresh\n".to_string(), Some(root.clone()),)
            .unwrap()
    );
    assert!(!validate_document_source(note, "# Stale\n".to_string(), Some(root)).unwrap());
}

#[test]
fn chosen_nested_wikilink_file_has_exact_access_and_cannot_overwrite() {
    let directory = TempDir::new().unwrap();
    let target = directory.path().join("new-subdir/topic.md");
    assert!(crate::document_access::authorize_file(&target).is_err());
    // The user creates this parent in the system save panel, not through an Ink directory grant.
    fs::create_dir(target.parent().unwrap()).unwrap();
    let canonical = crate::document_access::authorize_file(&target).unwrap();
    let path = PathBuf::from(&canonical);
    create_document_source(path.clone(), "# Topic\n".into(), None).unwrap();
    assert!(create_document_source(path.clone(), "replacement".into(), None).is_err());
    assert_eq!(fs::read_to_string(&path).unwrap(), "# Topic\n");
    let sibling = path.with_file_name("sibling.md");
    assert!(crate::document_access::authorized_file(sibling.to_str().unwrap(), true).is_none());
    assert!(crate::document_access::authorized_tool_root(path.parent().unwrap()).is_err());
}

#[cfg(unix)]
#[test]
fn changed_nested_wikilink_parent_revokes_the_file_grant() {
    let directory = TempDir::new().unwrap();
    let outside = TempDir::new().unwrap();
    let parent = directory.path().join("new-subdir");
    fs::create_dir(&parent).unwrap();
    let target = parent.join("topic.md");
    crate::document_access::authorize_file(&target).unwrap();
    fs::remove_dir(&parent).unwrap();
    std::os::unix::fs::symlink(outside.path(), &parent).unwrap();
    assert!(crate::document_access::authorized_file(target.to_str().unwrap(), true).is_none());
    assert!(create_document_source(
        target,
        "must not escape".into(),
        Some(directory.path().into())
    )
    .is_err());
    assert!(!outside.path().join("topic.md").exists());
}
