use super::*;

#[test]
fn missing_source_is_reported_before_an_invalid_title_or_destination() {
    let dir = TempDir::new().unwrap();
    let missing = dir.path().join("missing.md");
    let expected = format!("File does not exist: {}", missing.display());
    assert_eq!(
        rename_document(RenameDocumentRequest {
            document_root_path: dir.path().to_str().unwrap(),
            old_path: missing.to_str().unwrap(),
            new_title: "",
            old_title_hint: None,
        })
        .unwrap_err(),
        expected
    );
    assert_eq!(
        move_document_to_folder(MoveDocumentToFolderRequest {
            document_root_path: dir.path().to_str().unwrap(),
            old_path: missing.to_str().unwrap(),
            destination_folder_path: dir.path().join("missing-folder").to_str().unwrap(),
        })
        .unwrap_err(),
        expected
    );
}

#[test]
fn filename_rename_rejects_empty_stems_without_changing_source_bytes() {
    let dir = TempDir::new().unwrap();
    let path = create_current_note(dir.path(), "current.md");
    for stem in ["", " .md "] {
        assert_eq!(
            rename_document_filename(RenameDocumentFilenameRequest {
                document_root_path: dir.path().to_str().unwrap(),
                old_path: path.to_str().unwrap(),
                new_filename_stem: stem,
            })
            .unwrap_err(),
            "New filename cannot be empty"
        );
        assert_eq!(fs::read_to_string(&path).unwrap(), "# Current\n");
    }
}

#[test]
fn filename_rename_to_the_normalized_current_name_is_a_noop() {
    let dir = TempDir::new().unwrap();
    let path = create_current_note(dir.path(), "current.md");
    let result = rename_document_filename(RenameDocumentFilenameRequest {
        document_root_path: dir.path().to_str().unwrap(),
        old_path: path.to_str().unwrap(),
        new_filename_stem: " current.md ",
    })
    .unwrap();
    assert_eq!(result.new_path, path.to_string_lossy());
    assert_eq!(result.updated_files, 0);
    assert_eq!(fs::read_to_string(&path).unwrap(), "# Current\n");
    assert!(!dir.path().join(".ink-rename-txn").exists());
}

#[test]
fn folder_moves_reject_missing_and_file_destinations_without_removing_source() {
    let dir = TempDir::new().unwrap();
    let path = create_current_note(dir.path(), "current.md");
    create_test_file(dir.path(), "not-a-directory", "User-owned bytes");
    for (name, prefix) in [
        ("missing-folder", "Folder does not exist"),
        ("not-a-directory", "Folder is not a directory"),
    ] {
        let destination = dir.path().join(name);
        let result = move_document_to_folder(MoveDocumentToFolderRequest {
            document_root_path: dir.path().to_str().unwrap(),
            old_path: path.to_str().unwrap(),
            destination_folder_path: destination.to_str().unwrap(),
        });
        assert_eq!(
            result.unwrap_err(),
            format!("{}: {}", prefix, destination.display())
        );
        assert_eq!(fs::read_to_string(&path).unwrap(), "# Current\n");
    }
}

#[test]
fn unreadable_document_source_is_reported_before_a_path_rename() {
    let dir = TempDir::new().unwrap();
    let path = dir.path().join("directory.md");
    fs::create_dir(&path).unwrap();
    let result = rename_document_filename(RenameDocumentFilenameRequest {
        document_root_path: dir.path().to_str().unwrap(),
        old_path: path.to_str().unwrap(),
        new_filename_stem: "new-name",
    });
    assert!(result
        .unwrap_err()
        .starts_with(&format!("Failed to read {}:", path.display())));
    assert!(path.is_dir());
    assert!(!dir.path().join("new-name.md").exists());
}
