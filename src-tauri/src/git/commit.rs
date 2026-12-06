use super::{ensure_author_config, git_command_at, GitDocumentScope};
use std::path::Path;

struct CommitFailure {
    stdout: String,
    stderr: String,
}

/// Commit all changes with a message.
pub fn git_commit(document_root_path: &str, message: &str) -> Result<String, String> {
    let document_root = Path::new(document_root_path);
    let scope = GitDocumentScope::resolve(document_root)?.ok_or_else(|| {
        r#"ink:i18n-error:{"key":"git.error.documentFolderNotWorktree"}"#.to_string()
    })?;

    stage_document_changes(&scope)?;
    ensure_author_config(scope.repository_root())?;

    match run_commit(&scope, message, false) {
        Ok(stdout) => Ok(stdout),
        Err(failure) if is_commit_signing_failure(&failure.detail()) => {
            run_commit(&scope, message, true).map_err(|retry_failure| {
                format!(
                    "git commit signing failed; retried without signing but git commit still failed: {}",
                    retry_failure.detail()
                )
            })
        }
        Err(failure) => Err(format!("git commit failed: {}", failure.detail())),
    }
}

fn stage_document_changes(scope: &GitDocumentScope) -> Result<(), String> {
    let add = git_command_at(scope.repository_root())
        .and_then(|mut command| {
            command
                .args(["add", "-A", "--", scope.document_pathspec()])
                .output()
        })
        .map_err(|e| format!("Failed to run git add: {e}"))?;

    if !add.status.success() {
        let stderr = String::from_utf8_lossy(&add.stderr);
        return Err(format!("git add failed: {stderr}"));
    }

    Ok(())
}

fn run_commit(
    scope: &GitDocumentScope,
    message: &str,
    disable_signing: bool,
) -> Result<String, CommitFailure> {
    let mut command = git_command_at(scope.repository_root()).map_err(|e| CommitFailure {
        stdout: String::new(),
        stderr: format!("Failed to run git commit: {e}"),
    })?;
    if disable_signing {
        command.args(["-c", "commit.gpgsign=false"]);
    }

    let commit = command
        .args([
            "commit",
            "--only",
            "-m",
            message,
            "--",
            scope.document_pathspec(),
        ])
        .output()
        .map_err(|e| CommitFailure {
            stdout: String::new(),
            stderr: format!("Failed to run git commit: {e}"),
        })?;

    if commit.status.success() {
        return Ok(String::from_utf8_lossy(&commit.stdout).to_string());
    }

    Err(CommitFailure {
        stdout: String::from_utf8_lossy(&commit.stdout).to_string(),
        stderr: String::from_utf8_lossy(&commit.stderr).to_string(),
    })
}

impl CommitFailure {
    fn detail(&self) -> String {
        // git writes "nothing to commit" to stdout, not stderr.
        let detail = if self.stderr.trim().is_empty() {
            &self.stdout
        } else {
            &self.stderr
        };
        detail.trim().to_string()
    }
}

fn is_commit_signing_failure(detail: &str) -> bool {
    let lower = detail.to_ascii_lowercase();
    lower.contains("cannot run gpg")
        || lower.contains("gpg failed to sign")
        || lower.contains("failed to sign the data")
        || lower.contains("gpg.ssh")
        || (lower.contains("failed to write commit object")
            && (lower.contains("sign") || lower.contains("gpg")))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::git::git_command;
    use crate::git::tests::{setup_git_repo, GitConfigEnvGuard};
    use std::fs;
    use std::path::Path;

    fn unset_local_author_config(document_root: &Path) {
        for key in ["user.name", "user.email"] {
            let status = git_command()
                .args(["config", "--local", "--unset-all", key])
                .current_dir(document_root)
                .status()
                .unwrap();
            assert!(status.success(), "failed to unset {key}");
        }
    }

    fn local_config_value(document_root: &Path, key: &str) -> Option<String> {
        let output = git_command()
            .args(["config", "--local", key])
            .current_dir(document_root)
            .output()
            .unwrap();
        output
            .status
            .success()
            .then(|| String::from_utf8_lossy(&output.stdout).trim().to_string())
    }

    #[test]
    fn test_git_commit() {
        let dir = setup_git_repo();
        let document_root = dir.path();

        fs::write(document_root.join("commit-test.md"), "# Test\n").unwrap();

        let result = git_commit(document_root.to_str().unwrap(), "Test commit");
        assert!(result.is_ok());

        // Verify the commit exists
        let log = git_command()
            .args(["log", "--oneline", "-1"])
            .current_dir(document_root)
            .output()
            .unwrap();
        let log_str = String::from_utf8_lossy(&log.stdout);
        assert!(log_str.contains("Test commit"));
    }

    #[test]
    fn test_git_commit_sets_missing_local_author_identity() {
        let _env = GitConfigEnvGuard::isolated();

        let dir = setup_git_repo();
        let document_root = dir.path();
        unset_local_author_config(document_root);

        fs::write(
            document_root.join("identity-fallback.md"),
            "# Identity fallback\n",
        )
        .unwrap();

        let result = git_commit(
            document_root.to_str().unwrap(),
            "Commit without local identity",
        );
        assert!(
            result.is_ok(),
            "commit should set local fallback identity: {result:?}"
        );

        assert_eq!(
            local_config_value(document_root, "user.name").as_deref(),
            Some("Ink")
        );
        assert_eq!(
            local_config_value(document_root, "user.email").as_deref(),
            Some("ink@ink.default")
        );

        let author = git_command()
            .args(["log", "-1", "--format=%an <%ae>"])
            .current_dir(document_root)
            .output()
            .unwrap();
        assert_eq!(
            String::from_utf8_lossy(&author.stdout).trim(),
            "Ink <ink@ink.default>"
        );
    }

    #[test]
    fn test_git_commit_respects_global_author_identity() {
        let _env =
            GitConfigEnvGuard::with_global_identity(Some(("Global User", "global@test.com")));

        let dir = setup_git_repo();
        let document_root = dir.path();
        unset_local_author_config(document_root);

        fs::write(
            document_root.join("global-identity.md"),
            "# Global identity\n",
        )
        .unwrap();

        let result = git_commit(
            document_root.to_str().unwrap(),
            "Commit with global identity",
        );
        assert!(
            result.is_ok(),
            "commit should use the global identity: {result:?}"
        );

        // The global identity resolves, so no local override is written.
        assert_eq!(local_config_value(document_root, "user.name"), None);
        assert_eq!(local_config_value(document_root, "user.email"), None);

        let author = git_command()
            .args(["log", "-1", "--format=%an <%ae>"])
            .current_dir(document_root)
            .output()
            .unwrap();
        assert_eq!(
            String::from_utf8_lossy(&author.stdout).trim(),
            "Global User <global@test.com>"
        );
    }

    #[test]
    fn test_commit_nothing_to_commit_returns_error() {
        let _env = GitConfigEnvGuard::isolated();
        let dir = setup_git_repo();
        let document_root = dir.path();
        let vp = document_root.to_str().unwrap();

        // Create and commit, so working tree is clean
        fs::write(document_root.join("clean.md"), "# Clean\n").unwrap();
        git_commit(vp, "initial").unwrap();

        // Committing again with no changes should fail
        let result = git_commit(vp, "nothing here");
        assert!(result.is_err(), "Commit should fail when nothing to commit");
        assert!(
            result.unwrap_err().contains("nothing to commit"),
            "Error should mention 'nothing to commit'"
        );
    }

    #[test]
    fn nested_document_root_commit_preserves_outside_repository_changes() {
        let _env = GitConfigEnvGuard::isolated();
        let dir = setup_git_repo();
        let repository = dir.path();
        let document_root = repository.join("docs");
        fs::create_dir(&document_root).unwrap();
        fs::create_dir(repository.join("src")).unwrap();
        fs::write(document_root.join("guide.md"), "# Guide\n").unwrap();
        fs::write(repository.join("src/staged.txt"), "original\n").unwrap();
        fs::write(repository.join("src/unstaged.txt"), "original\n").unwrap();
        git_command()
            .args(["add", "-A"])
            .current_dir(repository)
            .output()
            .unwrap();
        git_command()
            .args(["commit", "-m", "initial"])
            .current_dir(repository)
            .output()
            .unwrap();

        fs::write(document_root.join("guide.md"), "# Guide\n\nUpdated.\n").unwrap();
        fs::write(repository.join("src/staged.txt"), "staged outside\n").unwrap();
        git_command()
            .args(["add", "src/staged.txt"])
            .current_dir(repository)
            .output()
            .unwrap();
        fs::write(repository.join("src/unstaged.txt"), "unstaged outside\n").unwrap();

        git_commit(document_root.to_str().unwrap(), "update nested vault").unwrap();

        let committed = git_command()
            .args(["show", "--pretty=format:", "--name-only", "HEAD"])
            .current_dir(repository)
            .output()
            .unwrap();
        assert_eq!(
            String::from_utf8_lossy(&committed.stdout).trim(),
            "docs/guide.md"
        );

        let status = git_command()
            .args(["status", "--porcelain=v1"])
            .current_dir(repository)
            .output()
            .unwrap();
        let status = String::from_utf8_lossy(&status.stdout);
        assert!(status.contains("M  src/staged.txt"), "{status}");
        assert!(status.contains(" M src/unstaged.txt"), "{status}");
        assert!(!status.contains("docs/guide.md"), "{status}");
    }

    #[test]
    fn test_git_commit_retries_without_signing_when_gpg_is_missing() {
        let dir = setup_git_repo();
        let document_root = dir.path();
        let vp = document_root.to_str().unwrap();

        git_command()
            .args(["config", "commit.gpgsign", "true"])
            .current_dir(document_root)
            .output()
            .unwrap();
        git_command()
            .args(["config", "gpg.program", "/missing/ink-test-gpg"])
            .current_dir(document_root)
            .output()
            .unwrap();
        fs::write(document_root.join("signed-config.md"), "# Signed config\n").unwrap();

        let result = git_commit(vp, "Commit with broken signing config");
        assert!(
            result.is_ok(),
            "commit should retry unsigned when signing helper is missing: {result:?}"
        );

        let log = git_command()
            .args(["log", "--oneline", "-1"])
            .current_dir(document_root)
            .output()
            .unwrap();
        assert!(String::from_utf8_lossy(&log.stdout).contains("Commit with broken signing config"));

        let config = git_command()
            .args(["config", "commit.gpgsign"])
            .current_dir(document_root)
            .output()
            .unwrap();
        assert_eq!(String::from_utf8_lossy(&config.stdout).trim(), "true");
    }

    #[test]
    fn test_commit_signing_failure_detection_is_specific() {
        assert!(is_commit_signing_failure(
            "error: cannot run gpg: No such file or directory\nfatal: failed to write commit object"
        ));
        assert!(!is_commit_signing_failure(
            "On branch main\nnothing to commit, working tree clean"
        ));
    }
}
