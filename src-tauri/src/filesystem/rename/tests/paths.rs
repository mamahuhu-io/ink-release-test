use super::*;

#[test]
fn test_rename_note_filename_preserves_title_and_updates_path_wikilinks() {
    let dir = TempDir::new().unwrap();
    let document_root = dir.path();
    create_test_file(
        document_root,
        "note/project-kickoff.md",
        "---\ntitle: Project Kickoff\ntype: Note\n---\n\n# Project Kickoff\n\nBody.\n",
    );
    create_test_file(
        document_root,
        "note/ref.md",
        "# Ref\n\nSee [[note/project-kickoff]] and [[Project Kickoff]].\n",
    );

    let old_path = document_root.join("note/project-kickoff.md");
    let result = rename_document_filename(RenameDocumentFilenameRequest {
        document_root_path: document_root.to_str().unwrap(),
        old_path: old_path.to_str().unwrap(),
        new_filename_stem: "manual-name",
    })
    .unwrap();

    assert!(result.new_path.ends_with("manual-name.md"));
    assert!(!old_path.exists());

    let renamed = fs::read_to_string(&result.new_path).unwrap();
    assert!(renamed.contains("title: Project Kickoff"));
    assert!(renamed.contains("# Project Kickoff"));

    let ref_content = fs::read_to_string(document_root.join("note/ref.md")).unwrap();
    assert!(ref_content.contains("[[note/manual-name]]"));
    assert!(!ref_content.contains("[[Project Kickoff]]"));
    assert!(!ref_content.contains("[[note/project-kickoff]]"));
}

#[test]
fn test_rename_note_filename_rejects_existing_destination() {
    assert_rename_note_filename_error(
        "manual-name",
        Some("note/manual-name.md"),
        "A file with that name already exists",
    );
}

#[test]
fn test_rename_note_filename_rejects_windows_invalid_names() {
    assert_rename_note_filename_error("quarterly:plan", None::<&str>, "Invalid filename");
}

#[test]
fn test_move_note_to_folder_preserves_filename_and_updates_wikilinks() {
    let dir = TempDir::new().unwrap();
    let document_root = dir.path();
    create_test_file(
        document_root,
        "projects/weekly-review.md",
        "---\ntitle: Weekly Review\n---\n# Weekly Review\nBody\n",
    );
    create_test_file(
        document_root,
        "areas/linked.md",
        "Reference [[projects/weekly-review]]\n",
    );

    let result = move_document_to_folder(MoveDocumentToFolderRequest {
        document_root_path: document_root.to_str().unwrap(),
        old_path: document_root
            .join("projects/weekly-review.md")
            .to_str()
            .unwrap(),
        destination_folder_path: document_root.join("areas").to_str().unwrap(),
    })
    .expect("move should succeed");

    assert!(result.new_path.ends_with("areas/weekly-review.md"));
    assert!(!document_root.join("projects/weekly-review.md").exists());
    assert!(document_root.join("areas/weekly-review.md").exists());
    assert_eq!(
        fs::read_to_string(document_root.join("areas/linked.md")).unwrap(),
        "Reference [[areas/weekly-review]]\n"
    );
}

#[test]
fn test_move_note_to_folder_updates_title_and_path_links_in_body_and_frontmatter() {
    let dir = TempDir::new().unwrap();
    let document_root = dir.path();
    create_test_file(
        document_root,
        "projects/weekly-review.md",
        "---\ntitle: Weekly Review\n---\n# Weekly Review\nBody\n",
    );
    create_test_file(
        document_root,
        "areas/linked.md",
        "---\nrelated_to:\n  - \"[[Weekly Review]]\"\n---\nReference [[projects/weekly-review|review notes]] and [[weekly-review]].\n",
    );

    let result = move_document_to_folder(MoveDocumentToFolderRequest {
        document_root_path: document_root.to_str().unwrap(),
        old_path: document_root
            .join("projects/weekly-review.md")
            .to_str()
            .unwrap(),
        destination_folder_path: document_root.join("areas").to_str().unwrap(),
    })
    .expect("move should succeed");

    assert_eq!(result.updated_files, 1);
    assert!(result.new_path.ends_with("areas/weekly-review.md"));
    assert_eq!(
        fs::read_to_string(document_root.join("areas/linked.md")).unwrap(),
        "---\nrelated_to:\n  - \"[[areas/weekly-review]]\"\n---\nReference [[areas/weekly-review|review notes]] and [[areas/weekly-review]].\n",
    );
}

#[test]
fn test_move_note_to_folder_noop_when_destination_matches_current_parent() {
    let dir = TempDir::new().unwrap();
    let document_root = dir.path();
    create_test_file(
        document_root,
        "projects/weekly-review.md",
        "# Weekly Review\n",
    );

    let source = document_root.join("projects/weekly-review.md");
    let result = move_document_to_folder(MoveDocumentToFolderRequest {
        document_root_path: document_root.to_str().unwrap(),
        old_path: source.to_str().unwrap(),
        destination_folder_path: document_root.join("projects").to_str().unwrap(),
    })
    .expect("move should noop");

    assert_eq!(result.new_path, source.to_string_lossy());
    assert!(source.exists());
    assert_eq!(result.updated_files, 0);
}

#[test]
fn test_move_note_to_folder_rejects_existing_destination() {
    assert_move_note_to_folder_error("A file with that name already exists");
}

#[test]
fn test_move_note_to_workspace_preserves_relative_path_and_updates_source_links() {
    let source = TempDir::new().unwrap();
    let destination = TempDir::new().unwrap();
    create_test_file(
        source.path(),
        "Projects/project-kickoff.md",
        "---\ntitle: Project Kickoff\ntype: Note\n---\n\nBody.\n",
    );
    create_test_file(
        source.path(),
        "source-ref.md",
        "# Ref\n\nSee [[Projects/project-kickoff]] and [[Project Kickoff]].\n",
    );

    let old_path = source.path().join("Projects/project-kickoff.md");
    let destination_path = destination.path().join("Projects/project-kickoff.md");
    let result = move_document_to_root(MoveDocumentToRootRequest {
        source_document_root_path: source.path().to_str().unwrap(),
        destination_document_root_path: destination.path().to_str().unwrap(),
        old_path: old_path.to_str().unwrap(),
        destination_path: destination_path.to_str().unwrap(),
        replacement_target: Some("team/Projects/project-kickoff"),
    })
    .unwrap();

    assert_eq!(result.new_path, destination_path.to_string_lossy());

    assert!(!old_path.exists());

    assert!(destination_path.exists());

    let source_reference = fs::read_to_string(source.path().join("source-ref.md")).unwrap();
    assert!(source_reference.contains("[[team/Projects/project-kickoff]]"));
}
