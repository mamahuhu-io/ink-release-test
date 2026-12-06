use serde::{Deserialize, Serialize};
use std::path::Path;
use std::process::Output;

use super::command::{
    git_output, git_output_result, run_git, run_git_interactive, stderr_text, stdout_lines,
    stdout_text,
};
use super::credentials::request_remote_credentials;
use super::ensure_author_config;
use super::remote_config::{configure_origin_remote, list_configured_remotes};

const DEFAULT_REMOTE_NAME: &str = "origin";

#[derive(Clone, Copy)]
enum ConnectStatus {
    Connected,
    AlreadyConfigured,
    IncompatibleHistory,
    AuthError,
    NetworkError,
    Error,
}

fn connect_status_label(status: ConnectStatus) -> String {
    let label = match status {
        ConnectStatus::Connected => "connected",
        ConnectStatus::AlreadyConfigured => "already_configured",
        ConnectStatus::IncompatibleHistory => "incompatible_history",
        ConnectStatus::AuthError => "auth_error",
        ConnectStatus::NetworkError => "network_error",
        ConnectStatus::Error => "error",
    };
    label.to_string()
}

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq)]
pub struct GitAddRemoteResult {
    pub status: String, // "connected" | "already_configured" | "incompatible_history" | "auth_error" | "network_error" | "error"
    pub message: String,
}

struct RemoteConnection {
    branch: String,
    remote_branch: String,
}

impl RemoteConnection {
    fn new(branch: String) -> Self {
        let remote_branch = format!("{DEFAULT_REMOTE_NAME}/{branch}");
        Self {
            branch,
            remote_branch,
        }
    }

    fn pushed_history_message(&self) -> String {
        format!(
            "Remote connected. Ink pushed your local commits and is now tracking {}.",
            self.remote_branch
        )
    }

    fn tracking_message(&self) -> String {
        localized_connection_message(serde_json::json!({
            "key": "git.connect.connectedTracking",
            "values": { "remoteBranch": &self.remote_branch }
        }))
    }
}

pub fn disconnect_all_remotes(repository_path: &str) -> Result<(), String> {
    let repository = Path::new(repository_path);

    for remote in list_remotes(repository)? {
        run_git(repository, &["remote", "remove", &remote])?;
    }

    unset_upstream(repository);
    Ok(())
}

pub fn git_add_remote(
    repository_path: &str,
    remote_url: &str,
) -> Result<GitAddRemoteResult, String> {
    let repository = Path::new(repository_path);

    if let Some(result) = validate_remote_request(repository, remote_url)? {
        return Ok(result);
    }

    ensure_author_config(repository)?;

    let Some(connection) = connection_for_current_branch(repository)? else {
        return Ok(missing_branch_result());
    };

    configure_and_connect(repository_path, repository, remote_url, &connection)
}

fn validate_remote_request(
    repository: &Path,
    remote_url: &str,
) -> Result<Option<GitAddRemoteResult>, String> {
    if remote_url.trim().is_empty() {
        return Ok(Some(connect_result(
            ConnectStatus::Error,
            "Enter a repository URL before connecting a remote.",
        )));
    }

    Ok((!list_remotes(repository)?.is_empty()).then(|| {
        connect_result(
            ConnectStatus::AlreadyConfigured,
            localized_connection_message(
                serde_json::json!({ "key": "git.connect.alreadyConfigured" }),
            ),
        )
    }))
}

fn connection_for_current_branch(repository: &Path) -> Result<Option<RemoteConnection>, String> {
    Ok(match current_branch(repository)? {
        branch if branch.is_empty() => None,
        branch => Some(RemoteConnection::new(branch)),
    })
}

fn missing_branch_result() -> GitAddRemoteResult {
    connect_result(
        ConnectStatus::Error,
        localized_connection_message(serde_json::json!({ "key": "git.connect.branchUnavailable" })),
    )
}

fn configure_and_connect(
    repository_path: &str,
    repository: &Path,
    remote_url: &str,
    connection: &RemoteConnection,
) -> Result<GitAddRemoteResult, String> {
    let trimmed_url = remote_url.trim();
    configure_origin_remote(repository, trimmed_url)?;
    request_remote_credentials(repository, trimmed_url);

    let result = finish_remote_connection(repository, connection);
    if result.status != "connected" {
        let _ = disconnect_all_remotes(repository_path);
    }

    Ok(result)
}

fn finish_remote_connection(
    repository: &Path,
    connection: &RemoteConnection,
) -> GitAddRemoteResult {
    if let Err(stderr) = fetch_remote(repository) {
        return classify_connect_error(&stderr);
    }

    let remote_branches = match list_remote_branches(repository) {
        Ok(branches) => branches,
        Err(err) => return connect_result(ConnectStatus::Error, err),
    };

    if remote_branches.is_empty() {
        return push_with_tracking(repository, connection, connection.pushed_history_message());
    }

    if !remote_branches
        .iter()
        .any(|candidate| candidate == &connection.remote_branch)
    {
        return connect_result(
            ConnectStatus::IncompatibleHistory,
            localized_connection_message(serde_json::json!({
                "key": "git.connect.missingRemoteBranch",
                "values": { "branch": &connection.branch }
            })),
        );
    }

    if !histories_share_base(repository, connection) {
        return connect_result(
            ConnectStatus::IncompatibleHistory,
            localized_connection_message(
                serde_json::json!({ "key": "git.connect.unrelatedHistory" }),
            ),
        );
    }

    let (_, behind) = match ahead_behind_counts(repository, connection) {
        Ok(counts) => counts,
        Err(err) => return connect_result(ConnectStatus::Error, err),
    };

    if behind > 0 {
        return connect_result(
            ConnectStatus::IncompatibleHistory,
            localized_connection_message(serde_json::json!({
                "key": "git.connect.remoteAhead",
                "values": { "branch": &connection.branch }
            })),
        );
    }

    push_with_tracking(repository, connection, connection.tracking_message())
}

fn localized_connection_message(payload: serde_json::Value) -> String {
    format!("ink:i18n-error:{payload}")
}

fn connect_result(status: ConnectStatus, message: impl Into<String>) -> GitAddRemoteResult {
    GitAddRemoteResult {
        status: connect_status_label(status),
        message: message.into(),
    }
}

fn current_branch(repository: &Path) -> Result<String, String> {
    let output = git_output_result(repository, &["branch", "--show-current"])?;

    if output.status.success() {
        return Ok(stdout_text(&output));
    }

    Err(command_error("git branch --show-current", &output))
}

fn list_remotes(repository: &Path) -> Result<Vec<String>, String> {
    list_configured_remotes(repository)
}

fn unset_upstream(repository: &Path) {
    let _ = git_output(repository, &["branch", "--unset-upstream"]);
}

fn fetch_remote(repository: &Path) -> Result<(), String> {
    run_git_interactive(repository, &["fetch", DEFAULT_REMOTE_NAME, "--prune"])
}

fn list_remote_branches(repository: &Path) -> Result<Vec<String>, String> {
    let output = git_output_result(
        repository,
        &[
            "for-each-ref",
            "--format=%(refname:short)",
            "refs/remotes/origin",
        ],
    )?;

    if !output.status.success() {
        return Err(command_error("git for-each-ref", &output));
    }

    Ok(stdout_lines(&output)
        .into_iter()
        .filter(|line| line != "origin/HEAD")
        .collect())
}

fn histories_share_base(repository: &Path, connection: &RemoteConnection) -> bool {
    git_output(
        repository,
        &["merge-base", "HEAD", connection.remote_branch.as_str()],
    )
    .map(|output| output.status.success())
    .unwrap_or(false)
}

fn ahead_behind_counts(
    repository: &Path,
    connection: &RemoteConnection,
) -> Result<(u32, u32), String> {
    let revision_range = format!("HEAD...{}", connection.remote_branch);
    let output = git_output_result(
        repository,
        &["rev-list", "--left-right", "--count", &revision_range],
    )?;

    if !output.status.success() {
        return Err(command_error("git rev-list", &output));
    }

    let counts = stdout_text(&output);
    let parts: Vec<&str> = counts.trim().split('\t').collect();
    let ahead = parts
        .first()
        .and_then(|value| value.parse().ok())
        .unwrap_or(0);
    let behind = parts
        .get(1)
        .and_then(|value| value.parse().ok())
        .unwrap_or(0);
    Ok((ahead, behind))
}

fn push_with_tracking(
    repository: &Path,
    connection: &RemoteConnection,
    success_message: String,
) -> GitAddRemoteResult {
    match run_git_interactive(
        repository,
        &[
            "push",
            "-u",
            DEFAULT_REMOTE_NAME,
            connection.branch.as_str(),
        ],
    ) {
        Ok(()) => connect_result(ConnectStatus::Connected, success_message),
        Err(stderr) => classify_connect_error(&stderr),
    }
}

fn classify_connect_error(stderr: &str) -> GitAddRemoteResult {
    let lower = stderr.to_lowercase();

    if is_auth_error(&lower) {
        return connect_result(
            ConnectStatus::AuthError,
            "Could not connect to that remote because git reported an authentication error. Check your credentials and try again.",
        );
    }

    if is_network_error(&lower) {
        return connect_result(
            ConnectStatus::NetworkError,
            "Could not reach that remote. Check your connection and repository URL, then try again.",
        );
    }

    connect_result(
        ConnectStatus::Error,
        format!(
            "Could not connect that remote: {}",
            concise_git_detail(stderr)
        ),
    )
}

fn command_error(command: &str, output: &Output) -> String {
    format!("{command} failed: {}", stderr_text(output))
}

fn is_auth_error(lower: &str) -> bool {
    [
        "authentication failed",
        "could not read username",
        "permission denied",
        "the requested url returned error: 403",
        "invalid credentials",
        "repository not found",
    ]
    .iter()
    .any(|needle| lower.contains(needle))
}

fn is_network_error(lower: &str) -> bool {
    [
        "could not resolve host",
        "unable to access",
        "connection refused",
        "network is unreachable",
        "timed out",
        "couldn't connect",
    ]
    .iter()
    .any(|needle| lower.contains(needle))
}

fn concise_git_detail(stderr: &str) -> String {
    stderr
        .lines()
        .map(str::trim)
        .find(|line| !line.is_empty())
        .unwrap_or("git reported an unknown error")
        .trim_start_matches("fatal:")
        .trim()
        .to_string()
}

#[cfg(test)]
#[path = "connect_tests.rs"]
mod tests;
