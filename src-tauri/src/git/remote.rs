use serde::{Deserialize, Serialize};
use std::path::Path;

use super::command::{git_output, stderr_text, stdout_text};
use super::conflict::get_conflict_files;
use super::remote_config::has_configured_remote;
use super::upstream::{missing_upstream_message, sync_target};
use super::GitDocumentScope;

const NO_REMOTE_STATUS: &str = "no_remote";
const NO_REMOTE_MESSAGE: &str = "No remote configured";

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq)]
pub struct GitPullResult {
    pub status: String, // "up_to_date" | "updated" | "conflict" | "no_remote" | "error"
    pub message: String,
    #[serde(rename = "updatedFiles")]
    pub updated_files: Vec<String>,
    #[serde(rename = "conflictFiles")]
    pub conflict_files: Vec<String>,
}

struct PullCommandOutput<'a> {
    succeeded: bool,
    stdout: &'a str,
    stderr: &'a str,
}

fn required_document_scope(document_root: &Path) -> Result<GitDocumentScope, String> {
    GitDocumentScope::resolve(document_root)?.ok_or_else(|| {
        r#"ink:i18n-error:{"key":"git.error.documentFolderNotWorktree"}"#.to_string()
    })
}

/// Check whether the Git repository has at least one remote configured.
pub fn has_remote(document_root_path: impl AsRef<Path>) -> Result<bool, String> {
    let document_root = document_root_path.as_ref();
    let Some(scope) = GitDocumentScope::resolve(document_root)? else {
        return Ok(false);
    };
    has_configured_remote(scope.repository_root())
}

/// Pull latest changes from remote. Uses --no-rebase to merge.
/// Returns a structured result with status and affected files.
pub fn git_pull(document_root_path: impl AsRef<Path>) -> Result<GitPullResult, String> {
    let task = super::sync_runtime::runtime()
        .start()
        .map_err(|error| error.to_string())?;
    let document_root = document_root_path.as_ref();
    let scope = required_document_scope(document_root)?;
    let git_root = scope.repository_root();

    if !has_configured_remote(git_root)? {
        return Ok(pull_result(NO_REMOTE_STATUS, NO_REMOTE_MESSAGE));
    }

    let target = match sync_target(git_root)? {
        Some(target) => target,
        None => {
            return missing_upstream_message(git_root)
                .map(|message| pull_result("error", &message));
        }
    };

    let output = super::sync_pull::fetch_and_merge(git_root, &target, &task)
        .map_err(|e| format!("Failed to run git pull: {e}"))?;

    Ok(pull_output_result(
        document_root,
        &scope,
        PullCommandOutput {
            succeeded: output.status.success(),
            stdout: &stdout_text(&output),
            stderr: &stderr_text(&output),
        },
    ))
}

fn pull_output_result(
    document_root: &Path,
    scope: &GitDocumentScope,
    output: PullCommandOutput<'_>,
) -> GitPullResult {
    if output.succeeded {
        if output.stdout.contains("Already up to date")
            || output.stdout.contains("Already up-to-date")
        {
            return pull_result(
                "up_to_date",
                &repository_scope_message(scope, "Already up to date"),
            );
        }
        let updated = scope_updated_files(parse_updated_files(output.stdout), scope);
        return GitPullResult {
            status: "updated".to_string(),
            message: updated_document_message(scope, updated.len()),
            updated_files: updated,
            conflict_files: vec![],
        };
    }

    let document_root_text = document_root.to_string_lossy();
    let conflicts = get_conflict_files(document_root_text.as_ref()).unwrap_or_default();
    if !conflicts.is_empty() {
        return GitPullResult {
            status: "conflict".to_string(),
            message: format!("Merge conflict in {} file(s)", conflicts.len()),
            updated_files: vec![],
            conflict_files: conflicts,
        };
    }

    let detail = if output.stderr.trim().is_empty() {
        output.stdout.trim().to_string()
    } else {
        output.stderr.trim().to_string()
    };
    pull_result("error", &detail)
}

fn pull_result(status: &str, message: &str) -> GitPullResult {
    GitPullResult {
        status: status.to_string(),
        message: message.to_string(),
        updated_files: vec![],
        conflict_files: vec![],
    }
}

/// Parse `git pull` output to extract updated file paths.
fn parse_updated_files(stdout: &str) -> Vec<String> {
    stdout
        .lines()
        .filter_map(|line| {
            let trimmed = line.trim();
            // Lines like " path/to/file.md | 5 ++-" in diffstat
            if trimmed.contains('|') {
                let path = trimmed.split('|').next()?.trim();
                if !path.is_empty() {
                    return Some(path.to_string());
                }
            }
            None
        })
        .collect()
}

fn scope_updated_files(files: Vec<String>, scope: &GitDocumentScope) -> Vec<String> {
    files
        .into_iter()
        .filter_map(|path| scope.document_relative_path(&path))
        .collect()
}

fn updated_document_message(scope: &GitDocumentScope, count: usize) -> String {
    let key = if scope.uses_parent_repository() {
        "git.pull.updatedParentRepositoryDocumentFiles"
    } else {
        "git.pull.updatedDocumentFiles"
    };
    format!(
        "ink:i18n-error:{}",
        serde_json::json!({"key": key, "values": {"count": count}})
    )
}

fn repository_scope_message(scope: &GitDocumentScope, message: &str) -> String {
    if scope.uses_parent_repository() {
        return format!("Parent repository: {message}");
    }
    message.to_string()
}

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq)]
pub struct GitPushResult {
    pub status: String, // "ok" | "rejected" | "auth_error" | "network_error" | "no_remote" | "error"
    pub message: String,
}

#[derive(Clone, Copy)]
enum PushStatus {
    Rejected,
    AuthError,
    NetworkError,
    NoRemote,
    Error,
}

impl PushStatus {
    fn as_str(self) -> &'static str {
        match self {
            Self::Rejected => "rejected",
            Self::AuthError => "auth_error",
            Self::NetworkError => "network_error",
            Self::NoRemote => "no_remote",
            Self::Error => "error",
        }
    }
}

/// Classify a git push stderr message into a user-friendly status and message.
pub fn classify_push_error(stderr: impl AsRef<str>) -> GitPushResult {
    let stderr = stderr.as_ref();
    let lower = stderr.to_lowercase();

    if is_rejected_push_error(&lower) {
        return push_error(
            PushStatus::Rejected,
            "Push rejected: remote has new commits. Pull first, then push.",
        );
    }

    if is_auth_push_error(&lower) {
        return push_error(
            PushStatus::AuthError,
            "Push failed: authentication error. Check your credentials.",
        );
    }

    if is_network_push_error(&lower) {
        return push_error(
            PushStatus::NetworkError,
            "Push failed: network error. Check your connection and try again.",
        );
    }

    if is_no_remote_push_error(&lower) {
        return push_error(PushStatus::NoRemote, "No remote configured");
    }

    push_error(
        PushStatus::Error,
        format!("Push failed: {}", push_error_detail(stderr)),
    )
}

fn push_error(status: PushStatus, message: impl Into<String>) -> GitPushResult {
    GitPushResult {
        status: status.as_str().to_string(),
        message: message.into(),
    }
}

fn contains_any(haystack: &str, needles: &[&str]) -> bool {
    needles.iter().any(|needle| haystack.contains(needle))
}

fn is_rejected_push_error(lower: impl AsRef<str>) -> bool {
    let lower = lower.as_ref();
    if contains_any(lower, &["non-fast-forward", "[rejected]", "fetch first"]) {
        return true;
    }
    if !lower.contains("failed to push some refs") {
        return false;
    }
    contains_any(lower, &["updates were rejected", "non-fast-forward"])
}

fn is_auth_push_error(lower: impl AsRef<str>) -> bool {
    contains_any(
        lower.as_ref(),
        &[
            "authentication failed",
            "could not read username",
            "permission denied",
            "403",
            "invalid credentials",
        ],
    )
}

fn is_network_push_error(lower: impl AsRef<str>) -> bool {
    contains_any(
        lower.as_ref(),
        &[
            "could not resolve host",
            "unable to access",
            "connection refused",
            "network is unreachable",
            "timed out",
        ],
    )
}

fn is_no_remote_push_error(lower: impl AsRef<str>) -> bool {
    contains_any(
        lower.as_ref(),
        &[
            "no configured push destination",
            "does not appear to be a git repository",
            "no such remote",
            "no upstream branch",
        ],
    )
}

fn push_error_detail(stderr: &str) -> String {
    let hint_line = stderr
        .lines()
        .find(|line| line.trim_start().starts_with("hint:"))
        .map(|line| {
            line.trim_start()
                .strip_prefix("hint:")
                .unwrap_or(line)
                .trim()
        })
        .unwrap_or("")
        .to_string();

    if hint_line.is_empty() {
        stderr.trim().to_string()
    } else {
        hint_line
    }
}

/// Push to remote.
pub fn git_push(document_root_path: impl AsRef<Path>) -> Result<GitPushResult, String> {
    let document_root = document_root_path.as_ref();
    let scope = required_document_scope(document_root)?;
    let git_root = scope.repository_root();

    if !has_configured_remote(git_root)? {
        return Ok(GitPushResult {
            status: NO_REMOTE_STATUS.to_string(),
            message: NO_REMOTE_MESSAGE.to_string(),
        });
    }

    let target = match sync_target(git_root)? {
        Some(target) => target,
        None => {
            return missing_upstream_message(git_root).map(|message| GitPushResult {
                status: "error".to_string(),
                message,
            });
        }
    };

    let push_refspec = format!("HEAD:refs/heads/{}", target.branch);
    let output = git_output(git_root, &["push", &target.remote, &push_refspec])
        .map_err(|e| format!("Failed to run git push: {e}"))?;

    if !output.status.success() {
        let stderr = stderr_text(&output);
        return Ok(classify_push_error(&stderr));
    }

    Ok(GitPushResult {
        status: "ok".to_string(),
        message: repository_scope_message(&scope, "Pushed to remote"),
    })
}

#[cfg(test)]
#[path = "remote_tests.rs"]
mod tests;
