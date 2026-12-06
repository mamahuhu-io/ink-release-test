use super::*;

#[test]
fn workspace_move_to_the_same_path_is_a_noop() {
    let dir = TempDir::new().unwrap();
    let path = create_current_note(dir.path(), "current.md");
    let result = move_document_to_root(MoveDocumentToRootRequest {
        source_document_root_path: dir.path().to_str().unwrap(),
        destination_document_root_path: dir.path().to_str().unwrap(),
        old_path: path.to_str().unwrap(),
        destination_path: path.to_str().unwrap(),
        replacement_target: None,
    })
    .unwrap();
    assert_eq!(result.new_path, path.to_string_lossy());
    assert_eq!(result.updated_files, 0);
    assert_eq!(fs::read_to_string(&path).unwrap(), "# Current\n");
}

#[test]
fn workspace_move_rejects_a_collision_and_preserves_both_documents() {
    let source = TempDir::new().unwrap();
    let destination = TempDir::new().unwrap();
    let old_path = create_current_note(source.path(), "current.md");
    create_test_file(destination.path(), "current.md", "Destination bytes");
    let new_path = destination.path().join("current.md");
    let result = move_document_to_root(MoveDocumentToRootRequest {
        source_document_root_path: source.path().to_str().unwrap(),
        destination_document_root_path: destination.path().to_str().unwrap(),
        old_path: old_path.to_str().unwrap(),
        destination_path: new_path.to_str().unwrap(),
        replacement_target: None,
    });
    assert_eq!(result.unwrap_err(), "A file with that name already exists");
    assert_eq!(fs::read_to_string(&old_path).unwrap(), "# Current\n");
    assert_eq!(fs::read_to_string(&new_path).unwrap(), "Destination bytes");
}

#[test]
fn same_root_workspace_move_updates_each_reference_once_using_the_relative_path() {
    let dir = TempDir::new().unwrap();
    let old_path = create_current_note(dir.path(), "old/current.md");
    create_test_file(
        dir.path(),
        "reference.md",
        "[[old/current]] and [[Current]]",
    );
    let new_path = dir.path().join("new/current.md");
    let result = move_document_to_root(MoveDocumentToRootRequest {
        source_document_root_path: dir.path().to_str().unwrap(),
        destination_document_root_path: dir.path().to_str().unwrap(),
        old_path: old_path.to_str().unwrap(),
        destination_path: new_path.to_str().unwrap(),
        replacement_target: None,
    })
    .unwrap();
    assert_eq!(result.updated_files, 1);
    assert_eq!(result.failed_updates, 0);
    assert_eq!(
        fs::read_to_string(dir.path().join("reference.md")).unwrap(),
        "[[new/current]] and [[new/current]]"
    );
    assert_eq!(fs::read_to_string(&new_path).unwrap(), "# Current\n");
    assert!(!old_path.exists());
}

#[test]
fn workspace_move_preserves_source_when_the_destination_parent_is_a_file() {
    let source = TempDir::new().unwrap();
    let destination = TempDir::new().unwrap();
    let old_path = create_current_note(source.path(), "current.md");
    create_test_file(destination.path(), "parent", "Parent bytes");
    let new_path = destination.path().join("parent/current.md");
    let result = move_document_to_root(MoveDocumentToRootRequest {
        source_document_root_path: source.path().to_str().unwrap(),
        destination_document_root_path: destination.path().to_str().unwrap(),
        old_path: old_path.to_str().unwrap(),
        destination_path: new_path.to_str().unwrap(),
        replacement_target: None,
    });
    assert!(result.unwrap_err().starts_with("Failed to create "));
    assert_eq!(fs::read_to_string(&old_path).unwrap(), "# Current\n");
    assert_eq!(
        fs::read_to_string(destination.path().join("parent")).unwrap(),
        "Parent bytes"
    );
}
