use super::*;

#[test]
fn rename_detection_returns_no_changes_for_a_gitless_directory_or_repository_without_head() {
    let dir = TempDir::new().unwrap();
    assert!(detect_renames(dir.path()).unwrap().is_empty());
    init_git_repo_with_quoted_paths(dir.path());
    create_test_file(dir.path(), "current.md", "# Current\n");
    assert!(detect_renames(dir.path()).unwrap().is_empty());
}
