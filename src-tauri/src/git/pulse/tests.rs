use super::*;
use crate::git::git_commit;
use crate::git::tests::setup_git_repo;
use std::fs;
use std::process::Command;
use tempfile::TempDir;

#[test]
fn malformed_commit_headers_are_ignored() {
    assert!(parse_commit_header(GitLogLine("hash|short|message"), None).is_none());
    let output = GitLogOutput("\ntruncated|header\nM\torphan.md\n");
    assert!(parse_pulse_output(output, None).is_empty());
}

#[test]
fn corrupt_repository_history_returns_errors_without_rewriting_head() {
    let dir = setup_git_repo();
    let head = dir.path().join(".git/HEAD");
    let missing_commit = "1111111111111111111111111111111111111111\n";
    fs::write(&head, missing_commit).unwrap();
    let pulse_error = get_git_activity(dir.path(), 20, 0).unwrap_err();
    let commit_error = get_last_commit_info(dir.path()).unwrap_err();
    assert!(pulse_error.starts_with("git log failed:"));
    assert!(commit_error.starts_with("git log failed:"));
    assert_eq!(fs::read_to_string(head).unwrap(), missing_commit);
}

#[test]
fn unknown_file_status_preserves_modified_activity() {
    let output = GitLogOutput("hash|short|Update|invalid-date\n\nX\tdocument.md\n");
    let commits = parse_pulse_output(output, None);
    assert_eq!(commits.len(), 1);
    assert_eq!(commits[0].date, 0);
    assert_eq!(commits[0].modified, 1);
    assert_eq!(commits[0].files[0].status, "modified");
    assert_eq!(commits[0].files[0].path, "document.md");
}

#[test]
fn incomplete_file_change_keeps_commit_without_files() {
    let mut commit =
        parse_commit_header(GitLogLine("hash|short|Update|invalid-date"), None).unwrap();
    add_file_change(&mut commit, GitLogLine("M"));
    assert!(commit.files.is_empty());
    assert_eq!(commit.modified, 0);
}

#[derive(Clone, Copy)]
enum GitHubRemote {
    OwnerRepo,
    ExampleDocuments,
}

enum NoteRepoChange {
    ConfigOnlyCommit,
    NoteUpdateCommit,
}

enum CommitUrlSource {
    Pulse,
    LastCommitInfo,
}

impl GitHubRemote {
    fn url(&self) -> &'static str {
        match self {
            GitHubRemote::OwnerRepo => "https://github.com/owner/repo.git",
            GitHubRemote::ExampleDocuments => "https://github.com/example/document-history.git",
        }
    }

    fn commit_prefix(&self) -> &'static str {
        match self {
            GitHubRemote::OwnerRepo => "https://github.com/owner/repo/commit/",
            GitHubRemote::ExampleDocuments => "https://github.com/example/document-history/commit/",
        }
    }
}

impl NoteRepoChange {
    fn apply(self, dir: &TempDir) {
        let document_root = dir.path();
        let vp = document_root_path(dir);

        match self {
            NoteRepoChange::ConfigOnlyCommit => {
                fs::write(document_root.join("config.json"), "{}").unwrap();
                git_commit(vp, "Add config").unwrap();
            }
            NoteRepoChange::NoteUpdateCommit => {
                fs::write(document_root.join("note.md"), "# Updated\n").unwrap();
                git_commit(vp, "Update note").unwrap();
            }
        }
    }
}

fn document_root_path(dir: &TempDir) -> &str {
    dir.path().to_str().unwrap()
}

fn repo_with_committed_note() -> TempDir {
    let dir = setup_git_repo();

    fs::write(dir.path().join("note.md"), "# Note\n").unwrap();
    git_commit(document_root_path(&dir), "Add note").unwrap();

    dir
}

fn add_origin_remote(document_root: &Path, remote: GitHubRemote) {
    Command::new("git")
        .args(["remote", "add", "origin", remote.url()])
        .current_dir(document_root)
        .output()
        .unwrap();
}

fn pulse_after_note_repo_change(change: NoteRepoChange) -> Vec<PulseCommit> {
    let dir = repo_with_committed_note();
    change.apply(&dir);

    get_git_activity(document_root_path(&dir), 30, 0).unwrap()
}

fn commit_url_for(source: CommitUrlSource, remote: GitHubRemote) -> String {
    let dir = repo_with_committed_note();
    add_origin_remote(dir.path(), remote);

    match source {
        CommitUrlSource::Pulse => get_git_activity(document_root_path(&dir), 30, 0).unwrap()[0]
            .github_url
            .clone()
            .unwrap(),
        CommitUrlSource::LastCommitInfo => get_last_commit_info(document_root_path(&dir))
            .unwrap()
            .unwrap()
            .commit_url
            .unwrap(),
    }
}

#[test]
fn test_get_git_activity_with_commits() {
    let dir = repo_with_committed_note();
    let document_root = dir.path();
    let vp = document_root_path(&dir);

    fs::write(document_root.join("project.md"), "# Project\n").unwrap();
    git_commit(vp, "Add project").unwrap();

    let pulse = get_git_activity(vp, 30, 0).unwrap();

    assert_eq!(pulse.len(), 2);
    assert_eq!(pulse[0].message, "Add project");
    assert_eq!(pulse[1].message, "Add note");
    assert_eq!(pulse[0].files.len(), 1);
    assert_eq!(pulse[0].files[0].path, "project.md");
    assert_eq!(pulse[0].files[0].status, "added");
    assert_eq!(pulse[0].added, 1);
    assert_eq!(pulse[0].modified, 0);
    assert!(!pulse[0].short_hash.is_empty());
}

#[test]
fn test_get_git_activity_no_git() {
    let dir = TempDir::new().unwrap();
    let vp = dir.path().to_str().unwrap();

    let result = get_git_activity(vp, 30, 0);
    assert!(result.is_err());
    assert!(result.unwrap_err().contains("Not a git repository"));
}

#[test]
fn test_get_git_activity_empty_repo() {
    let dir = setup_git_repo();
    let vp = document_root_path(&dir);

    let pulse = get_git_activity(vp, 30, 0).unwrap();
    assert!(pulse.is_empty());
}

#[test]
fn test_get_git_activity_only_md_files() {
    let pulse = pulse_after_note_repo_change(NoteRepoChange::ConfigOnlyCommit);

    assert_eq!(pulse.len(), 1);
    assert_eq!(pulse[0].files.len(), 1);
    assert_eq!(pulse[0].files[0].path, "note.md");
}

#[test]
fn test_get_git_activity_respects_limit() {
    let dir = setup_git_repo();
    let document_root = dir.path();
    let vp = document_root_path(&dir);

    for i in 0..5 {
        fs::write(
            document_root.join(format!("note{i}.md")),
            format!("# Note {i}\n"),
        )
        .unwrap();
        git_commit(vp, &format!("Add note {i}")).unwrap();
    }

    let pulse = get_git_activity(vp, 3, 0).unwrap();
    assert_eq!(pulse.len(), 3);
}

#[test]
fn test_get_git_activity_modified_and_deleted() {
    let pulse = pulse_after_note_repo_change(NoteRepoChange::NoteUpdateCommit);

    assert_eq!(pulse[0].message, "Update note");
    assert_eq!(pulse[0].files[0].status, "modified");
    assert_eq!(pulse[0].modified, 1);
}

#[test]
fn test_get_git_activity_github_url() {
    let remote = GitHubRemote::OwnerRepo;
    let url = commit_url_for(CommitUrlSource::Pulse, remote);

    assert!(url.starts_with(remote.commit_prefix()));
}

#[test]
fn test_get_git_activity_no_github_url_without_remote() {
    let dir = repo_with_committed_note();
    let vp = document_root_path(&dir);

    let pulse = get_git_activity(vp, 30, 0).unwrap();
    assert!(pulse[0].github_url.is_none());
}

#[test]
fn test_title_from_path() {
    assert_eq!(
        title_from_path(DocumentRelativePath("note/my-project.md")),
        "my project"
    );
    assert_eq!(title_from_path(DocumentRelativePath("simple.md")), "simple");
    assert_eq!(
        title_from_path(DocumentRelativePath("deep/nested/file.md")),
        "file"
    );
}

#[test]
fn test_parse_pulse_output_basic() {
    let stdout = "abc123|abc123d|Add notes|2026-03-05T10:00:00+01:00\nA\tnote.md\nM\tproject.md\n";
    let commits = parse_pulse_output(GitLogOutput(stdout), None);

    assert_eq!(commits.len(), 1);
    assert_eq!(commits[0].message, "Add notes");
    assert_eq!(commits[0].files.len(), 2);
    assert_eq!(commits[0].files[0].status, "added");
    assert_eq!(commits[0].files[1].status, "modified");
    assert_eq!(commits[0].added, 1);
    assert_eq!(commits[0].modified, 1);
    assert!(commits[0].github_url.is_none());
}

#[test]
fn test_parse_pulse_output_with_github() {
    let stdout = "abc123|abc123d|Msg|2026-03-05T10:00:00+01:00\nA\tnote.md\n";
    let base = GitHubBaseUrl("https://github.com/o/r".to_string());
    let commits = parse_pulse_output(GitLogOutput(stdout), Some(&base));

    assert_eq!(
        commits[0].github_url.as_deref(),
        Some("https://github.com/o/r/commit/abc123")
    );
}

#[test]
fn test_parse_pulse_output_multiple_commits() {
    let stdout = "aaa|aaa1234|First|2026-03-05T10:00:00+01:00\nA\ta.md\n\nbbb|bbb1234|Second|2026-03-04T10:00:00+01:00\nM\tb.md\nD\tc.md\n";
    let commits = parse_pulse_output(GitLogOutput(stdout), None);

    assert_eq!(commits.len(), 2);
    assert_eq!(commits[0].message, "First");
    assert_eq!(commits[1].message, "Second");
    assert_eq!(commits[1].files.len(), 2);
    assert_eq!(commits[1].deleted, 1);
}

#[test]
fn test_get_last_commit_info_with_commit() {
    let dir = repo_with_committed_note();
    let vp = document_root_path(&dir);

    let info = get_last_commit_info(vp).unwrap();
    assert!(info.is_some());
    let info = info.unwrap();
    assert_eq!(info.short_hash.len(), 7);
    assert!(info.commit_url.is_none());
}

#[test]
fn test_get_last_commit_info_no_commits() {
    let dir = setup_git_repo();
    let vp = document_root_path(&dir);

    let info = get_last_commit_info(vp).unwrap();
    assert!(info.is_none());
}

#[test]
fn test_get_last_commit_info_with_github_remote() {
    let remote = GitHubRemote::ExampleDocuments;
    let url = commit_url_for(CommitUrlSource::LastCommitInfo, remote);

    assert!(url.starts_with(remote.commit_prefix()));
}

#[test]
fn nested_document_root_pulse_excludes_parent_changes_and_maps_paths() {
    let dir = setup_git_repo();
    let repository_root = dir.path();
    let document_root = repository_root.join("docs");
    fs::create_dir(&document_root).unwrap();
    fs::write(document_root.join("guide.md"), "# Guide\n").unwrap();
    git_command_at(repository_root)
        .unwrap()
        .args(["add", "docs/guide.md"])
        .output()
        .unwrap();
    git_command_at(repository_root)
        .unwrap()
        .args(["commit", "-m", "Add guide"])
        .output()
        .unwrap();
    fs::write(repository_root.join("outside.md"), "# Outside\n").unwrap();
    git_command_at(repository_root)
        .unwrap()
        .args(["add", "outside.md"])
        .output()
        .unwrap();
    git_command_at(repository_root)
        .unwrap()
        .args(["commit", "-m", "Outside only"])
        .output()
        .unwrap();

    let pulse = get_git_activity(&document_root, 30, 0).unwrap();
    assert_eq!(pulse.len(), 1);
    assert_eq!(pulse[0].message, "Add guide");
    assert_eq!(pulse[0].files[0].path, "guide.md");

    let info = get_last_commit_info(&document_root).unwrap().unwrap();
    assert_eq!(info.short_hash, pulse[0].short_hash);
}
