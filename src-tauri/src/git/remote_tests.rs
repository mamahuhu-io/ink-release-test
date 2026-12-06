use super::*;
use crate::git::git_command;
use crate::git::git_commit;
use crate::git::tests::{setup_git_repo, setup_remote_pair};
use std::fs;
use tempfile::TempDir;

struct RemotePair {
    _bare: TempDir,
    clone_a: TempDir,
    clone_b: TempDir,
}

impl RemotePair {
    fn new() -> Self {
        let (_bare, clone_a, clone_b) = setup_remote_pair();

        Self {
            _bare,
            clone_a,
            clone_b,
        }
    }

    fn seeded() -> Self {
        let pair = Self::new();
        commit_default_note(pair.clone_a.path());
        git_push(pair.document_root_a()).unwrap();
        pair
    }

    fn document_root_a(&self) -> &str {
        path_text(self.clone_a.path())
    }

    fn document_root_b(&self) -> &str {
        path_text(self.clone_b.path())
    }

    fn sync_b(&self) {
        git_pull(self.document_root_b()).unwrap();
    }

    fn update_a_note(&self) {
        fs::write(self.clone_a.path().join("note.md"), "# Updated\n").unwrap();
        git_commit(self.document_root_a(), "update").unwrap();
    }

    fn push_a(&self) {
        git_push(self.document_root_a()).unwrap();
    }
}

fn path_text(path: &Path) -> &str {
    path.to_str().unwrap()
}

fn local_repo_with_note() -> TempDir {
    let dir = setup_git_repo();
    commit_default_note(dir.path());
    dir
}

fn commit_default_note(document_root_path: &Path) {
    fs::write(document_root_path.join("note.md"), "# Note\n").unwrap();
    git_commit(document_root_path.to_str().unwrap(), "initial").unwrap();
}

#[test]
fn test_has_remote_returns_false_for_local_repo() {
    let dir = setup_git_repo();
    let document_root = dir.path();
    let vp = path_text(document_root);

    assert!(!has_remote(vp).unwrap());
}

#[test]
fn test_has_remote_returns_true_when_remote_exists() {
    let dir = setup_git_repo();
    let document_root = dir.path();
    let vp = path_text(document_root);

    git_command()
        .args(["remote", "add", "origin", "https://example.com/repo.git"])
        .current_dir(document_root)
        .output()
        .unwrap();

    assert!(has_remote(vp).unwrap());
}

#[test]
fn test_has_remote_ignores_name_only_remote_without_url() {
    let dir = setup_git_repo();
    let document_root = dir.path();
    let vp = path_text(document_root);

    git_command()
        .args(["config", "remote.origin.prune", "true"])
        .current_dir(document_root)
        .output()
        .unwrap();

    let remote_names = git_command()
        .args(["remote"])
        .current_dir(document_root)
        .output()
        .unwrap();
    assert!(String::from_utf8_lossy(&remote_names.stdout).contains("origin"));
    assert!(!has_remote(vp).unwrap());
}

#[test]
fn test_git_pull_no_remote_returns_no_remote() {
    let dir = local_repo_with_note();
    let vp = path_text(dir.path());

    let result = git_pull(vp).unwrap();
    assert_eq!(result.status, "no_remote");
    assert!(result.updated_files.is_empty());
    assert!(result.conflict_files.is_empty());
}

#[test]
fn test_git_pull_up_to_date() {
    let pair = RemotePair::seeded();

    let result = git_pull(pair.document_root_a()).unwrap();
    assert_eq!(result.status, "up_to_date");
}

#[test]
fn test_git_pull_updated_files() {
    let pair = RemotePair::seeded();
    pair.sync_b();
    pair.update_a_note();
    pair.push_a();

    let result = git_pull(pair.document_root_b()).unwrap();
    assert_eq!(result.status, "updated");
    assert!(result.conflict_files.is_empty());
}

#[test]
fn test_parse_updated_files_diffstat() {
    let stdout = " Fast-forward\n note.md | 2 +-\n project/plan.md | 4 ++--\n 2 files changed\n";
    let files = parse_updated_files(stdout);
    assert_eq!(files, vec!["note.md", "project/plan.md"]);
}

#[test]
fn test_parse_updated_files_empty() {
    let stdout = "Already up to date.\n";
    let files = parse_updated_files(stdout);
    assert!(files.is_empty());
}

#[test]
fn test_classify_push_error_non_fast_forward() {
    let stderr = r#"To github.com:user/repo.git
 ! [rejected]        main -> main (non-fast-forward)
error: failed to push some refs to 'github.com:user/repo.git'
hint: Updates were rejected because the remote contains work that you do not
hint: have locally."#;
    let result = classify_push_error(stderr);
    assert_eq!(result.status, "rejected");
    assert!(result.message.contains("Pull first"));
}

#[test]
fn test_classify_push_error_fetch_first() {
    let stderr = "error: failed to push some refs\nhint: Updates were rejected because the tip of your current branch is behind\nhint: its remote counterpart. Integrate the remote changes (e.g.\nhint: 'git pull ...') before pushing again.\nhint: See the 'Note about fast-forwards' in 'git push --help' for details.\n ! [rejected]        main -> main (fetch first)\n";
    let result = classify_push_error(stderr);
    assert_eq!(result.status, "rejected");
}

#[test]
fn test_classify_push_error_auth_failure() {
    let stderr = "remote: Permission denied to user/repo.git\nfatal: unable to access 'https://github.com/user/repo.git/': The requested URL returned error: 403";
    let result = classify_push_error(stderr);
    assert_eq!(result.status, "auth_error");
    assert!(result.message.contains("authentication"));
}

#[test]
fn test_classify_push_error_network() {
    let stderr = "fatal: unable to access 'https://github.com/user/repo.git/': Could not resolve host: github.com";
    let result = classify_push_error(stderr);
    assert_eq!(result.status, "network_error");
    assert!(result.message.contains("network"));
}

#[test]
fn test_classify_push_error_no_remote() {
    let stderr = "fatal: No configured push destination.";
    let result = classify_push_error(stderr);
    assert_eq!(result.status, "no_remote");
    assert!(result.message.contains("No remote"));
}

#[test]
fn test_classify_push_error_unknown() {
    let stderr = "error: something unexpected happened\nhint: Try again later";
    let result = classify_push_error(stderr);
    assert_eq!(result.status, "error");
    assert!(result.message.contains("Try again later"));
}

#[test]
fn test_classify_push_error_unknown_no_hint() {
    let stderr = "error: something totally weird";
    let result = classify_push_error(stderr);
    assert_eq!(result.status, "error");
    assert!(result.message.contains("something totally weird"));
}

#[test]
fn test_git_push_result_serialization() {
    let result = GitPushResult {
        status: "rejected".to_string(),
        message: "Push rejected".to_string(),
    };
    let json = serde_json::to_string(&result).unwrap();
    assert!(json.contains("\"rejected\""));
    let parsed: GitPushResult = serde_json::from_str(&json).unwrap();
    assert_eq!(parsed.status, "rejected");
}

#[test]
fn test_git_push_success_returns_ok() {
    let pair = RemotePair::new();

    commit_default_note(pair.clone_a.path());
    let result = git_push(pair.document_root_a()).unwrap();
    assert_eq!(result.status, "ok");
}

#[test]
fn test_git_push_no_remote_returns_no_remote() {
    let dir = local_repo_with_note();
    let vp = path_text(dir.path());

    let result = git_push(vp).unwrap();
    assert_eq!(result.status, "no_remote");
}

#[test]
fn test_git_push_rejected_returns_rejected() {
    let pair = RemotePair::new();
    let vp_a = pair.document_root_a();
    let vp_b = pair.document_root_b();

    // Both clones commit and push — second push should be rejected
    fs::write(pair.clone_a.path().join("note.md"), "# A\n").unwrap();
    git_commit(vp_a, "from A").unwrap();
    git_push(vp_a).unwrap();

    git_pull(vp_b).unwrap();
    fs::write(pair.clone_b.path().join("note.md"), "# B\n").unwrap();
    git_commit(vp_b, "from B").unwrap();
    git_push(vp_b).unwrap();

    // Now A has a new commit but hasn't pulled B's changes
    fs::write(pair.clone_a.path().join("other.md"), "# Other\n").unwrap();
    git_commit(vp_a, "from A again").unwrap();
    let result = git_push(vp_a).unwrap();
    assert_eq!(result.status, "rejected");
    assert!(result.message.contains("Pull first"));
}

#[test]
fn test_git_pull_result_serialization() {
    let result = GitPullResult {
        status: "updated".to_string(),
        message: "2 file(s) updated".to_string(),
        updated_files: vec!["note.md".to_string()],
        conflict_files: vec![],
    };
    let json = serde_json::to_string(&result).unwrap();
    assert!(json.contains("\"updatedFiles\""));
    assert!(json.contains("\"conflictFiles\""));

    let parsed: GitPullResult = serde_json::from_str(&json).unwrap();
    assert_eq!(parsed.status, "updated");
    assert_eq!(parsed.updated_files.len(), 1);
}
