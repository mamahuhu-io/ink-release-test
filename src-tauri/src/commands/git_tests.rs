use super::*;
use std::fs;
use tempfile::TempDir;

fn document_root_path(dir: &TempDir) -> String {
    dir.path().to_string_lossy().into_owned()
}

fn file_path(dir: &TempDir, name: &str) -> String {
    dir.path().join(name).to_string_lossy().into_owned()
}

fn create_initialized_document_root() -> (TempDir, String) {
    let dir = TempDir::new().unwrap();
    fs::write(dir.path().join("note.md"), "# Note\n").unwrap();
    let document_root = document_root_path(&dir);
    init_git_repo(document_root.clone()).unwrap();
    (dir, document_root)
}

#[tokio::test]
async fn desktop_git_commands_route_to_git_backend() {
    let (dir, document_root) = create_initialized_document_root();
    let note = file_path(&dir, "note.md");

    assert!(is_git_repo(document_root.clone()).await);

    fs::write(dir.path().join("note.md"), "# Updated\n").unwrap();
    let modified = get_modified_files(document_root.clone(), None)
        .await
        .unwrap();
    assert!(modified.iter().any(|file| file.relative_path == "note.md"));

    let diff = get_file_diff(document_root.clone(), note.clone()).unwrap();
    assert!(diff.contains("# Updated"));

    git_commit(document_root.clone(), "Update note".to_string()).unwrap();
    let history = get_file_history(document_root.clone(), note.clone())
        .await
        .unwrap();
    assert!(history.iter().any(|commit| commit.message == "Update note"));

    let last_commit = get_last_commit_info(document_root.clone())
        .unwrap()
        .unwrap();
    assert!(!last_commit.short_hash.is_empty());

    let commit_diff = get_file_diff_at_commit(
        document_root.clone(),
        note.clone(),
        history.first().unwrap().hash.clone(),
    )
    .unwrap();
    assert!(commit_diff.contains("# Updated"));

    let pulse = get_git_activity(document_root.clone(), Some(5), Some(0)).unwrap();
    assert!(!pulse.is_empty());

    fs::write(dir.path().join("note.md"), "# Discard me\n").unwrap();
    git_discard_file(document_root.clone(), "note.md".to_string()).unwrap();
    assert_eq!(
        fs::read_to_string(dir.path().join("note.md")).unwrap(),
        "# Updated\n"
    );

    assert!(get_conflict_files(document_root.clone())
        .unwrap()
        .is_empty());
    assert_eq!(get_conflict_mode(document_root.clone()), "none");
    assert!(git_resolve_conflict(
        document_root.clone(),
        "note.md".to_string(),
        "invalid".to_string(),
    )
    .is_err());
}

#[test]
fn init_git_repo_rejects_broad_personal_folders() {
    let dir = TempDir::new().unwrap();
    let documents = dir.path().join("Documents");
    fs::create_dir_all(&documents).unwrap();
    fs::write(documents.join("unrelated.txt"), "not a vault").unwrap();

    let err = init_git_repo(documents.to_string_lossy().into_owned())
        .expect_err("expected Documents itself to be rejected before git init");

    let payload = err
        .strip_prefix("ink:i18n-error:")
        .expect("personal-folder rejection must use localized guidance");
    assert_eq!(
        serde_json::from_str::<serde_json::Value>(payload).unwrap(),
        serde_json::json!({
            "key": "git.setup.error.broadFolder",
            "values": {
                "path": documents.display().to_string(),
                "suggestedPath": documents.join("Ink").display().to_string()
            }
        })
    );
    assert!(!documents.join(".git").exists());
}

#[tokio::test]
async fn init_git_repo_allows_named_document_root_subfolder_under_documents() {
    let dir = TempDir::new().unwrap();
    let document_root = dir.path().join("Documents").join("Ink");
    fs::create_dir_all(&document_root).unwrap();
    fs::write(document_root.join("note.md"), "# Note\n").unwrap();
    let document_root = document_root.to_string_lossy().into_owned();

    init_git_repo(document_root.clone()).unwrap();

    assert!(is_git_repo(document_root).await);
}

#[tokio::test]
async fn is_git_repo_accepts_document_root_nested_inside_parent_worktree() {
    let parent = TempDir::new().unwrap();
    fs::write(parent.path().join("README.md"), "# Parent\n").unwrap();
    crate::git::init_repo(parent.path()).unwrap();

    let nested_document_root = parent.path().join("demo-documents");
    fs::create_dir_all(&nested_document_root).unwrap();
    fs::write(nested_document_root.join("note.md"), "# Nested\n").unwrap();

    assert!(is_git_repo(nested_document_root.to_string_lossy().into_owned()).await);
    assert!(!nested_document_root.join(".git").exists());
}

#[test]
fn init_git_repo_rejects_nested_worktree_document_root_without_direct_git_metadata() {
    let parent = TempDir::new().unwrap();
    fs::write(parent.path().join("README.md"), "# Parent\n").unwrap();
    crate::git::init_repo(parent.path()).unwrap();

    let nested_document_root = parent.path().join("demo-documents");
    fs::create_dir_all(&nested_document_root).unwrap();
    fs::write(nested_document_root.join("note.md"), "# Nested\n").unwrap();

    let err = init_git_repo(nested_document_root.to_string_lossy().into_owned())
        .expect_err("expected nested vault to reuse the parent worktree");

    let payload = err
        .strip_prefix("ink:i18n-error:")
        .expect("nested-worktree rejection must use localized guidance");
    assert_eq!(
        serde_json::from_str::<serde_json::Value>(payload).unwrap(),
        serde_json::json!({ "key": "git.setup.error.nestedWorktree" })
    );
    assert!(!nested_document_root.join(".git").exists());
}

#[tokio::test]
async fn desktop_remote_commands_report_no_remote() {
    let (_dir, document_root) = create_initialized_document_root();

    let pull = git_pull(document_root.clone()).await.unwrap();
    assert_eq!(pull.status, "no_remote");

    let push = git_push(document_root.clone()).await.unwrap();
    assert_eq!(push.status, "no_remote");

    let status = git_remote_status(document_root.clone()).await.unwrap();
    assert!(!status.has_remote);
    assert_eq!((status.ahead, status.behind), (0, 0));
}

#[tokio::test]
async fn desktop_remote_commands_report_no_remote_for_gitless_document_root() {
    let dir = TempDir::new().unwrap();
    fs::write(dir.path().join("note.md"), "# Note\n").unwrap();
    let document_root = document_root_path(&dir);

    let pull = git_pull(document_root.clone()).await.unwrap();
    assert_eq!(pull.status, "no_remote");
    assert!(pull.updated_files.is_empty());
    assert!(pull.conflict_files.is_empty());

    let push = git_push(document_root.clone()).await.unwrap();
    assert_eq!(push.status, "no_remote");

    let status = git_remote_status(document_root).await.unwrap();
    assert!(!status.has_remote);
    assert_eq!(status.branch, "");
    assert_eq!((status.ahead, status.behind), (0, 0));
}

#[test]
fn init_git_repo_reports_missing_document_folder_without_creating_it() {
    let dir = TempDir::new().unwrap();
    let missing = dir.path().join("Missing Documents");
    let err = init_git_repo(missing.to_string_lossy().into_owned())
        .expect_err("missing folder must be rejected before initialization");
    let payload = err
        .strip_prefix("ink:i18n-error:")
        .expect("missing-folder rejection must use localized guidance");
    assert_eq!(
        serde_json::from_str::<serde_json::Value>(payload).unwrap(),
        serde_json::json!({ "key": "git.setup.error.missingFolder" })
    );
    assert!(!missing.exists());
}
