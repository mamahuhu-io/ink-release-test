use super::*;
use crate::git::tests::setup_git_repo;
use crate::git::{git_command, git_commit};
use std::fs;

#[test]
fn corrupt_repository_returns_history_error_and_preserves_document() {
    let dir = setup_git_repo();
    let file = dir.path().join("document.md");
    fs::write(&file, "# Preserve\n").unwrap();
    fs::write(
        dir.path().join(".git/HEAD"),
        "1111111111111111111111111111111111111111\n",
    )
    .unwrap();
    let error = get_file_history(dir.path().to_str().unwrap(), file.to_str().unwrap()).unwrap_err();
    assert!(error.starts_with("git log failed:"));
    assert_eq!(fs::read_to_string(file).unwrap(), "# Preserve\n");
}

#[test]
fn staged_document_returns_cached_diff() {
    let dir = setup_git_repo();
    let file = dir.path().join("staged.md");
    fs::write(&file, "# Before\n").unwrap();
    git_commit(dir.path().to_str().unwrap(), "Initial document").unwrap();
    fs::write(&file, "# After\n").unwrap();
    assert!(git_command()
        .args(["add", "staged.md"])
        .current_dir(dir.path())
        .output()
        .unwrap()
        .status
        .success());
    let diff = get_file_diff(dir.path().to_str().unwrap(), file.to_str().unwrap()).unwrap();
    assert!(diff.contains("-# Before"));
    assert!(diff.contains("+# After"));
}

#[test]
fn untracked_document_returns_complete_added_diff() {
    let dir = setup_git_repo();
    let file = dir.path().join("draft.md");
    fs::write(&file, "# Draft\n\nBody\n").unwrap();
    let diff = get_file_diff(dir.path().to_str().unwrap(), file.to_str().unwrap()).unwrap();
    assert_eq!(diff, "diff --git a/draft.md b/draft.md\nnew file\n--- /dev/null\n+++ b/draft.md\n@@ -0,0 +1,3 @@\n+# Draft\n+\n+Body");
}

#[test]
fn clean_document_has_empty_diff() {
    let dir = setup_git_repo();
    let file = dir.path().join("clean.md");
    fs::write(&file, "# Clean\n").unwrap();
    git_commit(dir.path().to_str().unwrap(), "Initial document").unwrap();
    assert!(
        get_file_diff(dir.path().to_str().unwrap(), file.to_str().unwrap())
            .unwrap()
            .is_empty()
    );
}

#[test]
fn empty_repository_has_no_document_history() {
    let dir = tempfile::TempDir::new().unwrap();
    assert!(git_command()
        .args(["init"])
        .current_dir(dir.path())
        .output()
        .unwrap()
        .status
        .success());
    let file = dir.path().join("draft.md");
    fs::write(&file, "# Draft\n").unwrap();
    assert!(
        get_file_history(dir.path().to_str().unwrap(), file.to_str().unwrap())
            .unwrap()
            .is_empty()
    );
}

#[test]
fn untracked_non_utf8_document_returns_read_error() {
    let dir = setup_git_repo();
    let file = dir.path().join("invalid.md");
    fs::write(&file, [0xff]).unwrap();
    let error = get_file_diff(dir.path().to_str().unwrap(), file.to_str().unwrap()).unwrap_err();
    assert!(error.contains("Failed to read file"));
    assert_eq!(fs::read(file).unwrap(), [0xff]);
}
