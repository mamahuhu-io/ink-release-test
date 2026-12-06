use super::*;
use crate::git::sync_runtime::SyncRuntime;
use crate::git::{git_commit, git_pull, git_push, tests::setup_remote_pair};
use std::sync::Arc;

fn commit(root: &Path, name: &str) {
    std::fs::write(root.join(name), name).unwrap();
    git_commit(root.to_str().unwrap(), name).unwrap();
}

fn configure(root: &Path, key: &str, value: &str) {
    assert!(git_output(root, &["config", key, value])
        .unwrap()
        .status
        .success());
}

fn assert_no_private_refs(root: &Path) {
    assert!(
        stdout_text(&git_output(root, &["for-each-ref", "refs/ink/sync/"]).unwrap()).is_empty()
    );
}

#[test]
fn fast_forward_only_refuses_divergence_and_cleans_temporary_ref() {
    let (_remote, a, b) = setup_remote_pair();
    commit(a.path(), "base.md");
    git_push(a.path()).unwrap();
    git_pull(b.path()).unwrap();
    commit(a.path(), "remote.md");
    git_push(a.path()).unwrap();
    commit(b.path(), "local.md");
    configure(b.path(), "pull.ff", "only");
    let before = stdout_text(&git_output(b.path(), &["rev-parse", "HEAD"]).unwrap());
    assert_eq!(git_pull(b.path()).unwrap().status, "error");
    assert_eq!(
        stdout_text(&git_output(b.path(), &["rev-parse", "HEAD"]).unwrap()),
        before
    );
    assert!(!b.path().join("remote.md").exists());
    assert_no_private_refs(b.path());
}

#[test]
fn non_fast_forward_setting_is_preserved() {
    let (_remote, a, b) = setup_remote_pair();
    commit(a.path(), "base.md");
    git_push(a.path()).unwrap();
    git_pull(b.path()).unwrap();
    commit(a.path(), "remote.md");
    git_push(a.path()).unwrap();
    configure(b.path(), "pull.ff", "false");
    assert_eq!(git_pull(b.path()).unwrap().status, "updated");
    let parents =
        stdout_text(&git_output(b.path(), &["rev-list", "--parents", "-n", "1", "HEAD"]).unwrap());
    assert_eq!(parents.split_whitespace().count(), 3);
    assert_no_private_refs(b.path());
}

#[test]
fn cancelled_task_does_not_fetch_or_merge_after_exit_is_cancelled() {
    let (_remote, a, b) = setup_remote_pair();
    commit(a.path(), "remote.md");
    git_push(a.path()).unwrap();
    let runtime = Arc::new(SyncRuntime::default());
    let task = runtime.start().unwrap();
    runtime.begin_shutdown();
    runtime.resume();
    let target = super::super::upstream::sync_target(b.path())
        .unwrap()
        .unwrap();
    assert_eq!(
        fetch_and_merge(b.path(), &target, &task)
            .unwrap_err()
            .kind(),
        io::ErrorKind::Interrupted
    );
    assert!(!b.path().join("remote.md").exists());
    assert_no_private_refs(b.path());
}
