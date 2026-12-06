use super::*;

#[test]
fn test_rename_note_with_cjk_title_writes_unicode_filename() {
    let dir = TempDir::new().unwrap();
    let document_root = dir.path();
    create_test_file(
        document_root,
        "untitled-note-1700000000.md",
        "---\ntype: Note\n---\n# Untitled Note\n",
    );

    let old_path = document_root.join("untitled-note-1700000000.md");
    let result = rename_document(RenameDocumentRequest {
        document_root_path: document_root.to_str().unwrap(),
        old_path: old_path.to_str().unwrap(),
        new_title: "你好",
        old_title_hint: None,
    })
    .unwrap();

    assert_unicode_rename_path(&result);
    assert_unicode_rename_filesystem(document_root, &old_path, &result);
    assert_unicode_rename_frontmatter(&result);
}

#[test]
fn test_rename_note_basic() {
    let dir = TempDir::new().unwrap();
    let document_root = dir.path();
    create_test_file(
        document_root,
        "note/weekly-review.md",
        "---\nIs A: Note\n---\n# Weekly Review\n\nContent here.\n",
    );

    let old_path = document_root.join("note/weekly-review.md");
    let result = rename_document(RenameDocumentRequest {
        document_root_path: document_root.to_str().unwrap(),
        old_path: old_path.to_str().unwrap(),
        new_title: "Sprint Retrospective",
        old_title_hint: None,
    })
    .unwrap();

    assert!(result.new_path.ends_with("sprint-retrospective.md"));
    assert!(!old_path.exists());
    assert!(Path::new(&result.new_path).exists());

    let new_content = fs::read_to_string(&result.new_path).unwrap();
    // H1 is body content — rename must NOT modify it
    assert!(new_content.contains("# Weekly Review"));
    assert!(new_content.contains("title: Sprint Retrospective"));
}

#[test]
fn test_rename_note_updates_wikilinks() {
    let dir = TempDir::new().unwrap();
    let document_root = dir.path();
    create_test_file(
        document_root,
        "note/weekly-review.md",
        "---\nIs A: Note\n---\n# Weekly Review\n\nContent.\n",
    );
    create_test_file(
        document_root,
        "note/other.md",
        "---\nIs A: Note\n---\n# Other\n\nSee [[Weekly Review]] for details.\n",
    );
    create_test_file(
        document_root,
        "project/my-project.md",
        "---\nIs A: Project\nRelated to:\n  - \"[[Weekly Review]]\"\n---\n# My Project\n",
    );

    let old_path = document_root.join("note/weekly-review.md");
    let result = rename_document(RenameDocumentRequest {
        document_root_path: document_root.to_str().unwrap(),
        old_path: old_path.to_str().unwrap(),
        new_title: "Sprint Retrospective",
        old_title_hint: None,
    })
    .unwrap();

    assert_eq!(result.updated_files, 2);

    let other_content = fs::read_to_string(document_root.join("note/other.md")).unwrap();
    assert!(other_content.contains("[[note/sprint-retrospective]]"));
    assert!(!other_content.contains("[[Weekly Review]]"));

    let project_content = fs::read_to_string(document_root.join("project/my-project.md")).unwrap();
    assert!(project_content.contains("[[note/sprint-retrospective]]"));
}

#[test]
fn test_rename_note_empty_title_error() {
    let dir = TempDir::new().unwrap();
    let document_root = dir.path();
    create_test_file(document_root, "note/test.md", "# Test\n");

    let old_path = document_root.join("note/test.md");
    let result = rename_document(RenameDocumentRequest {
        document_root_path: document_root.to_str().unwrap(),
        old_path: old_path.to_str().unwrap(),
        new_title: "  ",
        old_title_hint: None,
    });
    assert!(result.is_err());
}

#[test]
fn test_rename_note_noop_variants() {
    for old_title_hint in [None, Some("My Note")] {
        let dir = TempDir::new().unwrap();
        let document_root = dir.path();
        let (old_path, result) = rename_test_note_file(
            document_root,
            RenameTestRequest {
                path: "note/my-note.md",
                content: "# My Note\n\nContent.\n",
                new_title: "My Note",
                old_title_hint,
            },
        );

        assert_eq!(result.new_path, old_path.to_str().unwrap());
        assert_eq!(result.updated_files, 0);
        assert_eq!(result.failed_updates, 0);
    }
}

#[test]
fn test_rename_note_updates_legacy_wikilink_targets() {
    let cases = [
        WikilinkRewriteCase {
            ref_content: "# Ref\n\nSee [[Weekly Review|my review]] for info.\n",
            note_content: "# Weekly Review\n",
            new_title: "Sprint Retro",
            expected_link: "[[note/sprint-retro|my review]]",
            removed_link: None,
        },
        WikilinkRewriteCase {
            ref_content: "# Ref\n\nSee [[weekly-review]] for info.\n",
            note_content: "# Weekly Review\n",
            new_title: "Sprint Retro",
            expected_link: "[[note/sprint-retro]]",
            removed_link: Some("[[weekly-review]]"),
        },
        WikilinkRewriteCase {
            ref_content: "See [[Weekly Review]] for details.\n",
            note_content: "---\nIs A: Note\n---\n# Weekly Review\n\nContent.\n",
            new_title: "Sprint Retrospective",
            expected_link: "[[note/sprint-retrospective]]",
            removed_link: Some("[[Weekly Review]]"),
        },
    ];

    for case in cases {
        let dir = TempDir::new().unwrap();
        let document_root = dir.path();
        create_test_file(document_root, "note/ref.md", case.ref_content);
        let (_old_path, result) = rename_test_note_file(
            document_root,
            RenameTestRequest {
                path: "note/weekly-review.md",
                content: case.note_content,
                new_title: case.new_title,
                old_title_hint: None,
            },
        );

        assert_eq!(result.updated_files, 1);
        let ref_content = fs::read_to_string(document_root.join("note/ref.md")).unwrap();
        assert!(ref_content.contains(case.expected_link));
        if let Some(removed_link) = case.removed_link {
            assert!(!ref_content.contains(removed_link));
        }
    }
}

#[test]
fn test_rename_note_updates_title_frontmatter() {
    let dir = TempDir::new().unwrap();
    let document_root = dir.path();
    create_test_file(
        document_root,
        "note/old.md",
        "---\ntitle: Old Name\nIs A: Note\n---\n# Old Name\n",
    );

    let old_path = document_root.join("note/old.md");
    let result = rename_document(RenameDocumentRequest {
        document_root_path: document_root.to_str().unwrap(),
        old_path: old_path.to_str().unwrap(),
        new_title: "New Name",
        old_title_hint: None,
    })
    .unwrap();

    let content = fs::read_to_string(&result.new_path).unwrap();
    assert!(content.contains("title: New Name"));
    // H1 is body content — rename must NOT modify it
    assert!(content.contains("# Old Name"));
}

#[test]
fn test_rename_note_empty_file() {
    rename_test_note("note/empty.md", "", "Renamed Empty");
}

#[test]
fn test_rename_note_empty_frontmatter_no_body() {
    rename_test_note("note/empty-fm.md", "---\n---\n", "Renamed Note");
}

#[test]
fn test_rename_note_frontmatter_title_no_body() {
    let content = rename_test_note(
        "note/titled.md",
        "---\ntitle: Old Title\ntype: Note\n---\n",
        "New Title",
    );
    assert!(content.contains("title: New Title"));
}

#[test]
fn test_rename_note_h1_only_no_body() {
    let content = rename_test_note("note/heading-only.md", "# Old Heading\n", "New Heading");
    // H1 is body content — rename must NOT modify it
    assert!(content.contains("# Old Heading"));
    assert!(content.contains("title: New Heading"));
}

#[test]
fn test_rename_note_frontmatter_and_h1_no_body() {
    let content = rename_test_note(
        "note/full-empty.md",
        "---\ntitle: My Note\ntype: Note\nstatus: Active\n---\n\n# My Note\n\n",
        "Renamed Note",
    );
    assert!(content.contains("title: Renamed Note"));
    // H1 is body content — rename must NOT modify it
    assert!(content.contains("# My Note"));
}

#[test]
fn test_rename_note_filename_mismatch_same_title() {
    // Simulates: user created "Untitled note", changed H1 to "My New Note",
    // saved content (H1 now correct), but filename is still "untitled-note.md".
    let dir = TempDir::new().unwrap();
    let document_root = dir.path();
    create_test_file(
        document_root,
        "note/untitled-note.md",
        "---\ntitle: My New Note\ntype: Note\n---\n\n# My New Note\n\nContent.\n",
    );

    let old_path = document_root.join("note/untitled-note.md");
    let result = rename_document(RenameDocumentRequest {
        document_root_path: document_root.to_str().unwrap(),
        old_path: old_path.to_str().unwrap(),
        new_title: "My New Note",
        old_title_hint: None,
    })
    .unwrap();

    // File should be renamed to match the title slug
    assert!(
        result.new_path.ends_with("my-new-note.md"),
        "expected my-new-note.md, got {}",
        result.new_path
    );
    assert!(!old_path.exists(), "old file should be removed");
    assert!(Path::new(&result.new_path).exists());

    // Content should be preserved (title was already correct)
    let content = fs::read_to_string(&result.new_path).unwrap();
    assert!(content.contains("# My New Note"));
    assert!(content.contains("title: My New Note"));
}

#[test]
fn test_rename_note_collision_appends_suffix() {
    let dir = TempDir::new().unwrap();
    let document_root = dir.path();
    // Existing file with the slug we want
    create_test_file(
        document_root,
        "note/my-note.md",
        "---\ntitle: My Note\ntype: Note\n---\n\n# My Note\n\nExisting.\n",
    );
    // File with wrong name that should be renamed to my-note.md
    create_test_file(
        document_root,
        "note/untitled-note.md",
        "---\ntitle: My Note\ntype: Note\n---\n\n# My Note\n\nNew content.\n",
    );

    let old_path = document_root.join("note/untitled-note.md");
    let result = rename_document(RenameDocumentRequest {
        document_root_path: document_root.to_str().unwrap(),
        old_path: old_path.to_str().unwrap(),
        new_title: "My Note",
        old_title_hint: None,
    })
    .unwrap();

    // Should get a suffixed name to avoid collision
    assert!(
        result.new_path.ends_with("my-note-2.md"),
        "expected my-note-2.md, got {}",
        result.new_path
    );
    assert!(!old_path.exists());
    assert!(Path::new(&result.new_path).exists());
    // Original file should be untouched
    assert!(document_root.join("note/my-note.md").exists());
}

#[test]
fn test_rename_note_with_old_title_hint_updates_wikilinks() {
    // Simulates H1 sync: content already saved with new H1, but wikilinks still use old title.
    let dir = TempDir::new().unwrap();
    let document_root = dir.path();
    // Note file already has the NEW H1 (simulating savePendingForPath before rename)
    create_test_file(
        document_root,
        "note/weekly-review.md",
        "---\nIs A: Note\n---\n# Sprint Retrospective\n\nContent.\n",
    );
    create_test_file(
        document_root,
        "note/other.md",
        "---\nIs A: Note\n---\n# Other\n\nSee [[Weekly Review]] for details.\n",
    );
    create_test_file(
        document_root,
        "project/my-project.md",
        "---\nIs A: Project\nRelated to:\n  - \"[[Weekly Review]]\"\n---\n# My Project\n",
    );

    let old_path = document_root.join("note/weekly-review.md");
    // Without old_title_hint, rename_note would see H1 = "Sprint Retrospective" == new_title → noop
    // With old_title_hint = "Weekly Review", it knows to search for [[Weekly Review]] and replace
    let result = rename_document(RenameDocumentRequest {
        document_root_path: document_root.to_str().unwrap(),
        old_path: old_path.to_str().unwrap(),
        new_title: "Sprint Retrospective",
        old_title_hint: Some("Weekly Review"),
    })
    .unwrap();

    assert_eq!(result.updated_files, 2);
    assert!(result.new_path.ends_with("sprint-retrospective.md"));
    assert!(!document_root.join("note/weekly-review.md").exists());

    let other_content = fs::read_to_string(document_root.join("note/other.md")).unwrap();
    assert!(other_content.contains("[[note/sprint-retrospective]]"));
    assert!(!other_content.contains("[[Weekly Review]]"));

    let project_content = fs::read_to_string(document_root.join("project/my-project.md")).unwrap();
    assert!(project_content.contains("[[note/sprint-retrospective]]"));
}

#[test]
fn test_rename_note_does_not_modify_h1() {
    // H1 is body content — rename should only update frontmatter title, not H1
    let dir = TempDir::new().unwrap();
    let document_root = dir.path();
    create_test_file(
        document_root,
        "note/old.md",
        "---\ntitle: Old Title\ntype: Note\n---\n\n# Old Title\n\nSome body text.\n",
    );

    let old_path = document_root.join("note/old.md");
    let result = rename_document(RenameDocumentRequest {
        document_root_path: document_root.to_str().unwrap(),
        old_path: old_path.to_str().unwrap(),
        new_title: "Brand New Title",
        old_title_hint: None,
    })
    .unwrap();

    let content = fs::read_to_string(&result.new_path).unwrap();
    assert!(
        content.contains("title: Brand New Title"),
        "frontmatter title should be updated"
    );
    assert!(
        content.contains("# Old Title"),
        "H1 must NOT be modified by rename"
    );
    assert!(
        !content.contains("# Brand New Title"),
        "H1 must NOT match new title"
    );
}

#[test]
fn title_only_rename_preserves_the_path_and_body_when_the_filename_already_matches() {
    let dir = TempDir::new().unwrap();
    create_test_file(
        dir.path(),
        "new-title.md",
        "---\ntitle: Old Title\n---\n\n# Keep this body\n",
    );
    let path = dir.path().join("new-title.md");
    let result = rename_document(RenameDocumentRequest {
        document_root_path: dir.path().to_str().unwrap(),
        old_path: path.to_str().unwrap(),
        new_title: "New Title",
        old_title_hint: None,
    })
    .unwrap();
    assert_eq!(result.new_path, path.to_string_lossy());
    let saved = fs::read_to_string(&path).unwrap();
    assert!(saved.contains("title: New Title"));
    assert!(saved.contains("# Keep this body"));
    assert!(!dir.path().join(".ink-rename-txn").exists());
}
