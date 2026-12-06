use super::*;

#[test]
fn test_title_to_slug() {
    assert_eq!(title_to_slug("Weekly Review"), "weekly-review");
    assert_eq!(title_to_slug("My  Note!  "), "my-note");
    assert_eq!(title_to_slug("Hello World"), "hello-world");
}

#[test]
fn test_title_to_slug_preserves_unicode_letters() {
    assert_slug_case("你好", "你好");
    assert_slug_case("こんにちは", "こんにちは");
    assert_slug_case("My Note 你好", "my-note-你好");
    assert_slug_case("项目-2025  ✦  Q1", "项目-2025-q1");
}

#[test]
fn test_title_to_slug_falls_back_to_untitled_for_symbol_only_titles() {
    assert_eq!(title_to_slug("！？"), "untitled");
    assert_eq!(title_to_slug("---"), "untitled");
}

#[test]
fn test_detect_renames_preserves_chinese_markdown_paths() {
    let dir = TempDir::new().unwrap();
    let document_root = dir.path();

    init_git_repo_with_quoted_paths(document_root);
    create_test_file(document_root, "旧名.md", "# 旧名\n");
    run_git(document_root, &["add", "旧名.md"]);
    run_git(document_root, &["commit", "-m", "add chinese note"]);
    fs::rename(document_root.join("旧名.md"), document_root.join("新名.md")).unwrap();
    run_git(document_root, &["add", "-A"]);

    let renames = detect_renames(document_root).unwrap();

    assert_eq!(renames.len(), 1);
    assert_eq!(renames[0].old_path, "旧名.md");
    assert_eq!(renames[0].new_path, "新名.md");
}

#[test]
fn test_detect_renames_in_nested_document_root_excludes_parent_files() {
    let dir = TempDir::new().unwrap();
    let repository = dir.path();
    let document_root = repository.join("docs");
    fs::create_dir(&document_root).unwrap();
    init_git_repo_with_quoted_paths(repository);
    create_test_file(&document_root, "old.md", "# Vault\n");
    create_test_file(repository, "outside-old.md", "# Outside\n");
    run_git(repository, &["add", "-A"]);
    run_git(repository, &["commit", "-m", "initial"]);
    fs::rename(document_root.join("old.md"), document_root.join("new.md")).unwrap();
    fs::rename(
        repository.join("outside-old.md"),
        repository.join("outside-new.md"),
    )
    .unwrap();
    run_git(repository, &["add", "-A"]);

    let renames = detect_renames(&document_root).unwrap();

    assert_eq!(renames.len(), 1);
    assert_eq!(renames[0].old_path, "old.md");
    assert_eq!(renames[0].new_path, "new.md");
}

#[test]
fn test_path_stem_normalizes_tmp_aliases_and_separators() {
    assert_eq!(
        to_path_stem(
            Path::new("/tmp/ink-vault/projects\\weekly-review.md"),
            Path::new("/private/tmp/ink-vault")
        ),
        "projects/weekly-review"
    );
}

#[test]
fn test_replace_wikilinks_in_files_reports_failed_updates() {
    let dir = TempDir::new().unwrap();
    let document_root = dir.path();
    create_test_file(
        document_root,
        "note/ref.md",
        "See [[Old Note]] for details.\n",
    );

    let pattern = build_wikilink_pattern(&["Old Note"]).unwrap();
    let summary = replace_wikilinks_in_files(
        vec![
            document_root.join("note/ref.md"),
            document_root.join("note/missing.md"),
        ],
        &pattern,
        "note/new-note",
    );

    assert_eq!(summary.updated_files, 1);
    assert_eq!(summary.failed_updates, 1);
}

#[test]
fn test_recover_pending_rename_transactions_restores_backup_when_new_file_is_missing() {
    let dir = TempDir::new().unwrap();
    let document_root = dir.path();
    let old_path = document_root.join("note/original.md");
    let new_path = document_root.join("note/renamed.md");

    create_test_file(document_root, "note/original.md", "# Original\n");

    let txn_dir = document_root.join(".ink-rename-txn");
    fs::create_dir_all(&txn_dir).unwrap();

    let backup_path = txn_dir.join("rename-backup.bak");
    let manifest_path = txn_dir.join("rename-transaction.json");
    fs::rename(&old_path, &backup_path).unwrap();
    fs::write(
        &manifest_path,
        serde_json::json!({
            "old_path": old_path.to_string_lossy().to_string(),
            "new_path": new_path.to_string_lossy().to_string(),
            "backup_path": backup_path.to_string_lossy().to_string(),
        })
        .to_string(),
    )
    .unwrap();

    recover_pending_rename_transactions(document_root).unwrap();

    assert!(old_path.exists());
    assert!(!new_path.exists());
    assert!(!backup_path.exists());
    assert!(!manifest_path.exists());
}
