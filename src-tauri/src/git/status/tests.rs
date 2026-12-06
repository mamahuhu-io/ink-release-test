use super::*;
use crate::git::git_command;
use crate::git::git_commit;
use crate::git::tests::setup_git_repo;
use std::fs;

#[test]
fn non_markdown_status_is_excluded_from_document_changes() {
    let dir = setup_git_repo();
    let scope = GitDocumentScope::resolve(dir.path()).unwrap().unwrap();
    let entry = StatusEntry {
        status_code: "A ".to_string(),
        relative_path: "image.png".to_string(),
    };
    assert!(modified_document_file(&scope, entry, &HashMap::new(), true).is_none());
}

#[test]
fn corrupt_index_returns_status_and_stats_errors_without_repair() {
    let dir = setup_git_repo();
    fs::write(dir.path().join("document.md"), "# Document\n").unwrap();
    git_commit(dir.path().to_str().unwrap(), "Initial document").unwrap();
    let scope = GitDocumentScope::resolve(dir.path()).unwrap().unwrap();
    let index = dir.path().join(".git/index");
    fs::write(&index, b"invalid-index").unwrap();
    let status_error = get_modified_files(dir.path()).unwrap_err();
    let stats_error = load_diff_stats(&scope).unwrap_err();
    assert!(status_error.starts_with("git status failed:"));
    assert!(stats_error.starts_with("git diff --numstat failed:"));
    assert_eq!(fs::read(index).unwrap(), b"invalid-index");
}

#[test]
fn status_parser_keeps_changes_after_malformed_and_source_fields() {
    let entries = parse_status_output(
        b"x\0A  added.md\0D  deleted.md\0R  renamed.md\0old.md\0C  copy.md\0source.md\0",
    );
    let paths: Vec<_> = entries
        .iter()
        .map(|entry| entry.relative_path.as_str())
        .collect();
    assert_eq!(paths, ["added.md", "deleted.md", "renamed.md", "copy.md"]);
    assert_eq!(
        FileChangeStatus::from_code(&entries[0].status_code).label(),
        "added"
    );
    assert_eq!(
        FileChangeStatus::from_code(&entries[1].status_code).label(),
        "deleted"
    );
}

#[test]
fn numstat_parser_preserves_binary_and_rename_destination() {
    let stats = parse_numstat_output(b"invalid\0-\t-\tbinary.md\0\02\t1\t\0old.md\0new.md\0");
    assert_eq!(stats.len(), 2);
    assert!(stats["binary.md"].binary);
    assert_eq!(stats["binary.md"].added_lines, None);
    assert_eq!(stats["new.md"].added_lines, Some(2));
    assert_eq!(stats["new.md"].deleted_lines, Some(1));
    assert!(!stats.contains_key("old.md"));
}

#[test]
fn truncated_numstat_rename_is_ignored() {
    assert!(parse_numstat_output(b"2\t1\t\0old.md\0").is_empty());
}

#[test]
fn initial_repository_reports_untracked_document_line_count() {
    let dir = tempfile::TempDir::new().unwrap();
    assert!(git_command()
        .args(["init"])
        .current_dir(dir.path())
        .output()
        .unwrap()
        .status
        .success());
    fs::write(dir.path().join("draft.md"), "# Draft\n\nBody\n").unwrap();
    let changes = get_modified_files_with_stats(dir.path()).unwrap();
    assert_eq!(changes.len(), 1);
    assert_eq!(changes[0].relative_path, "draft.md");
    assert_eq!(changes[0].status, "untracked");
    assert_eq!(changes[0].added_lines, Some(3));
}

#[cfg(unix)]
#[test]
fn discard_rejects_symlink_to_document_outside_root() {
    let dir = setup_git_repo();
    let outside = tempfile::TempDir::new().unwrap();
    let file = outside.path().join("private.md");
    fs::write(&file, "# Preserve\n").unwrap();
    std::os::unix::fs::symlink(&file, dir.path().join("link.md")).unwrap();
    let error = discard_file_changes(dir.path().to_str().unwrap(), "link.md").unwrap_err();
    assert_outside_document_folder_error(&error);
    assert_eq!(fs::read_to_string(file).unwrap(), "# Preserve\n");
    assert!(dir
        .path()
        .join("link.md")
        .symlink_metadata()
        .unwrap()
        .file_type()
        .is_symlink());
}

#[test]
fn restoring_absent_tracked_file_returns_git_error() {
    let dir = setup_git_repo();
    let scope = GitDocumentScope::resolve(dir.path()).unwrap().unwrap();
    let error = restore_tracked_file(&scope, Path::new("absent.md")).unwrap_err();
    assert!(error.contains("git checkout failed"));
    assert!(!dir.path().join("absent.md").exists());
}

fn write_and_commit_markdown(document_root: &Path, vp: &str, relative_path: &str, content: &str) {
    fs::write(document_root.join(relative_path), content).unwrap();
    git_commit(vp, "initial").unwrap();
}

fn force_quoted_git_paths(document_root: &Path) {
    git_command()
        .args(["config", "core.quotePath", "true"])
        .current_dir(document_root)
        .output()
        .unwrap();
}

fn expect_modified_file(vp: &str, relative_path: &str, status: &str) -> ModifiedFile {
    let modified = get_modified_files_with_stats(vp).unwrap();
    let file = modified
        .iter()
        .find(|file| file.relative_path == relative_path)
        .unwrap_or_else(|| panic!("{relative_path} should be reported as {status}"));

    assert_eq!(file.status, status);
    assert!(file.path.ends_with(relative_path));
    file.clone()
}

fn expect_changed_file_after(
    relative_path: &str,
    status: &str,
    change: impl FnOnce(&Path, &str),
) -> ModifiedFile {
    let dir = setup_git_repo();
    let document_root = dir.path();
    let vp = document_root.to_str().unwrap();

    change(document_root, vp);

    expect_modified_file(vp, relative_path, status)
}

#[test]
fn test_get_modified_files_returns_empty_for_gitless_folder() {
    let dir = tempfile::TempDir::new().unwrap();
    fs::write(dir.path().join("note.md"), "# Note\n").unwrap();

    assert!(get_modified_files(dir.path()).unwrap().is_empty());
    assert!(get_modified_files_with_stats(dir.path())
        .unwrap()
        .is_empty());
}

#[test]
fn test_get_modified_files_with_stats() {
    let dir = setup_git_repo();
    let document_root = dir.path();

    // Create and commit a file
    fs::write(document_root.join("note.md"), "# Note\n").unwrap();
    git_command()
        .args(["add", "note.md"])
        .current_dir(document_root)
        .output()
        .unwrap();
    git_command()
        .args(["commit", "-m", "Add note"])
        .current_dir(document_root)
        .output()
        .unwrap();

    // Modify it
    fs::write(document_root.join("note.md"), "# Note\n\nUpdated.").unwrap();
    // Add an untracked file
    fs::write(document_root.join("new.md"), "# New\n").unwrap();

    let modified = get_modified_files_with_stats(document_root.to_str().unwrap()).unwrap();

    assert!(modified.len() >= 2);
    let statuses: Vec<&str> = modified.iter().map(|f| f.status.as_str()).collect();
    assert!(statuses.contains(&"modified"));
    assert!(statuses.contains(&"untracked"));

    let modified_entry = modified
        .iter()
        .find(|file| file.relative_path == "note.md")
        .unwrap();
    assert!(modified_entry.added_lines.is_some());
    assert!(!modified_entry.binary);

    let untracked_entry = modified
        .iter()
        .find(|file| file.relative_path == "new.md")
        .unwrap();
    assert_eq!(untracked_entry.added_lines, Some(1));
    assert_eq!(untracked_entry.deleted_lines, None);
}

#[test]
fn test_get_modified_files_omits_stats_by_default() {
    let dir = setup_git_repo();
    let document_root = dir.path();

    fs::write(document_root.join("note.md"), "# Note\n").unwrap();
    git_command()
        .args(["add", "note.md"])
        .current_dir(document_root)
        .output()
        .unwrap();
    git_command()
        .args(["commit", "-m", "Add note"])
        .current_dir(document_root)
        .output()
        .unwrap();

    fs::write(document_root.join("note.md"), "# Note\n\nUpdated.").unwrap();
    fs::write(document_root.join("new.md"), "# New\n").unwrap();

    let modified = get_modified_files(document_root.to_str().unwrap()).unwrap();

    assert!(modified.len() >= 2);
    assert!(modified
        .iter()
        .all(|file| file.added_lines.is_none() && file.deleted_lines.is_none() && !file.binary));
}

#[test]
fn test_get_modified_files_untracked_in_subdirectory() {
    let dir = setup_git_repo();
    let document_root = dir.path();

    // Create initial commit so git is initialized
    fs::write(document_root.join("init.md"), "# Init\n").unwrap();
    git_command()
        .args(["add", "init.md"])
        .current_dir(document_root)
        .output()
        .unwrap();
    git_command()
        .args(["commit", "-m", "Initial"])
        .current_dir(document_root)
        .output()
        .unwrap();

    // Create a new untracked file in a subdirectory (simulates new note creation)
    fs::create_dir_all(document_root.join("note")).unwrap();
    fs::write(document_root.join("note/brand-new.md"), "# Brand New\n").unwrap();

    let modified = get_modified_files_with_stats(document_root.to_str().unwrap()).unwrap();

    assert_eq!(modified.len(), 1);
    assert_eq!(modified[0].status, "untracked");
    assert_eq!(modified[0].relative_path, "note/brand-new.md");
    assert_eq!(modified[0].added_lines, Some(1));
    assert!(
        modified[0].path.ends_with("/note/brand-new.md"),
        "Full path should end with relative path: {}",
        modified[0].path
    );
}

#[test]
fn test_get_modified_files_preserves_chinese_markdown_path() {
    let relative_path = "中文笔记.md";

    let file = expect_changed_file_after(relative_path, "modified", |document_root, vp| {
        force_quoted_git_paths(document_root);
        write_and_commit_markdown(document_root, vp, relative_path, "# 初始\n");
        fs::write(document_root.join(relative_path), "# 初始\n\n更新\n").unwrap();
    });
    assert_eq!(file.added_lines, Some(2));
}

#[test]
fn test_get_modified_files_preserves_untracked_markdown_path_with_spaces() {
    let relative_path = "test note.md";

    let file = expect_changed_file_after(relative_path, "untracked", |document_root, vp| {
        write_and_commit_markdown(document_root, vp, "init.md", "# Init\n");
        fs::write(document_root.join(relative_path), "# Test\n").unwrap();
    });
    assert_eq!(file.added_lines, Some(1));
}

#[test]
fn test_get_modified_files_preserves_modified_markdown_path_with_spaces() {
    let relative_path = "test note.md";

    let file = expect_changed_file_after(relative_path, "modified", |document_root, vp| {
        write_and_commit_markdown(document_root, vp, relative_path, "# Test\n");
        fs::write(document_root.join(relative_path), "# Test\n\nUpdated\n").unwrap();
    });
    assert_eq!(file.added_lines, Some(2));
}

#[test]
fn test_get_modified_files_preserves_renamed_markdown_path_with_spaces() {
    let relative_path = "test note.md";

    let file = expect_changed_file_after(relative_path, "renamed", |document_root, vp| {
        write_and_commit_markdown(document_root, vp, "alpha.md", "# Alpha\n");
        git_command()
            .args(["mv", "alpha.md", relative_path])
            .current_dir(document_root)
            .output()
            .unwrap();
    });
    assert_eq!(file.added_lines, Some(0));
    assert_eq!(file.deleted_lines, Some(0));
}

#[test]
fn test_commit_flow_modified_files_then_commit_clears() {
    let dir = setup_git_repo();
    let document_root = dir.path();
    let vp = document_root.to_str().unwrap();

    // Create and commit initial file
    fs::write(document_root.join("flow.md"), "# Original\n").unwrap();
    git_commit(vp, "initial").unwrap();

    // Modify the file on disk
    fs::write(document_root.join("flow.md"), "# Modified\n").unwrap();

    // get_modified_files should detect the change
    let modified = get_modified_files(vp).unwrap();
    assert!(
        modified.iter().any(|f| f.relative_path == "flow.md"),
        "Modified file should be detected after write"
    );

    // Commit the change
    let result = git_commit(vp, "update flow").unwrap();
    assert!(
        result.contains("1 file changed") || result.contains("flow.md"),
        "Commit output should reference the changed file: {result}"
    );

    // After commit, get_modified_files should return empty
    let after = get_modified_files(vp).unwrap();
    assert!(
        after.is_empty(),
        "No modified files should remain after commit, found: {after:?}"
    );
}

#[test]
fn test_discard_modified_file() {
    let dir = setup_git_repo();
    let document_root = dir.path();
    let vp = document_root.to_str().unwrap();

    write_and_commit_markdown(document_root, vp, "note.md", "# Original\n");

    // Modify the file
    fs::write(document_root.join("note.md"), "# Changed\n").unwrap();
    assert_eq!(get_modified_files(vp).unwrap().len(), 1);

    // Discard
    discard_file_changes(vp, "note.md").unwrap();

    let content = fs::read_to_string(document_root.join("note.md")).unwrap();
    assert_eq!(content, "# Original\n");
    assert!(get_modified_files(vp).unwrap().is_empty());
}

#[test]
fn test_discard_untracked_file() {
    let dir = setup_git_repo();
    let document_root = dir.path();
    let vp = document_root.to_str().unwrap();

    write_and_commit_markdown(document_root, vp, "init.md", "# Init\n");

    // Create an untracked file
    fs::write(document_root.join("new.md"), "# New\n").unwrap();
    assert!(document_root.join("new.md").exists());

    discard_file_changes(vp, "new.md").unwrap();

    assert!(!document_root.join("new.md").exists());
    assert!(get_modified_files(vp).unwrap().is_empty());
}

#[test]
fn test_discard_deleted_file() {
    let dir = setup_git_repo();
    let document_root = dir.path();
    let vp = document_root.to_str().unwrap();

    write_and_commit_markdown(document_root, vp, "note.md", "# Original\n");

    // Delete the file
    fs::remove_file(document_root.join("note.md")).unwrap();
    assert!(!document_root.join("note.md").exists());

    discard_file_changes(vp, "note.md").unwrap();

    assert!(document_root.join("note.md").exists());
    let content = fs::read_to_string(document_root.join("note.md")).unwrap();
    assert_eq!(content, "# Original\n");
}

#[test]
fn test_discard_rejects_path_outside_document_root() {
    let dir = setup_git_repo();
    let document_root = dir.path();
    let vp = document_root.to_str().unwrap();

    write_and_commit_markdown(document_root, vp, "init.md", "# Init\n");

    let result = discard_file_changes(vp, "../../../etc/passwd");
    assert!(
        result.is_err(),
        "Should reject path outside vault, got: {result:?}"
    );
    assert_outside_document_folder_error(&result.unwrap_err());
}

fn assert_outside_document_folder_error(error: &str) {
    let message = error
        .strip_prefix("ink:i18n-error:")
        .expect("localized scope error");
    let payload: serde_json::Value = serde_json::from_str(message).unwrap();
    assert_eq!(payload["key"], "git.error.fileOutsideDocumentFolder");
}
