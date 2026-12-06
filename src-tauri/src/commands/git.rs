use crate::git::{
    GitAuthorIdentity, GitCommit, GitDocumentContext, GitProviderProbe, GitProviderStatus,
    GitPullResult, GitPushResult, GitRemoteStatus, LastCommitInfo, ModifiedFile, PulseCommit,
};

use super::expand_tilde;

type DocumentPathArg = String;
type CommitHashArg = String;
type CommitMessageArg = String;
type ConflictStrategyArg = String;
const GIT_PROVIDER_PROBE_TIMEOUT_SECONDS: u64 = 12;

#[cfg(desktop)]
async fn run_document_git_operation<T, F>(
    document_root_path: String,
    file_path: String,
    operation: F,
) -> Result<T, String>
where
    T: Send + 'static,
    F: FnOnce(&str, &str) -> Result<T, String> + Send + 'static,
{
    let document_root_path = expand_tilde(&document_root_path).into_owned();
    let file_path = expand_tilde(&file_path).into_owned();
    tokio::task::spawn_blocking(move || operation(&document_root_path, &file_path))
        .await
        .map_err(|error| format!("Task panicked: {error}"))?
}

// ── Git commands (desktop) ──────────────────────────────────────────────────

#[cfg(desktop)]
#[tauri::command]
pub async fn get_file_history(
    document_root_path: String,
    file_path: String,
) -> Result<Vec<GitCommit>, String> {
    run_document_git_operation(document_root_path, file_path, crate::git::get_file_history).await
}

#[cfg(desktop)]
#[tauri::command]
pub async fn get_modified_files(
    document_root_path: String,
    include_stats: Option<bool>,
) -> Result<Vec<ModifiedFile>, String> {
    let document_root_path = expand_tilde(&document_root_path).into_owned();
    tokio::task::spawn_blocking(move || {
        if include_stats.unwrap_or(false) {
            crate::git::get_modified_files_with_stats(&document_root_path)
        } else {
            crate::git::get_modified_files(&document_root_path)
        }
    })
    .await
    .map_err(|e| format!("Task panicked: {e}"))?
}

#[cfg(desktop)]
#[tauri::command]
pub fn get_file_diff(document_root_path: String, file_path: String) -> Result<String, String> {
    let document_root_path = expand_tilde(&document_root_path);
    let file_path = expand_tilde(&file_path);
    crate::git::get_file_diff(&document_root_path, &file_path)
}

#[cfg(desktop)]
#[tauri::command]
pub fn get_file_diff_at_commit(
    document_root_path: String,
    file_path: String,
    commit_hash: CommitHashArg,
) -> Result<String, String> {
    let document_root_path = expand_tilde(&document_root_path);
    let file_path = expand_tilde(&file_path);
    crate::git::get_file_diff_at_commit(&document_root_path, &file_path, &commit_hash)
}

#[cfg(desktop)]
#[tauri::command]
pub fn get_git_activity(
    document_root_path: String,
    limit: Option<usize>,
    skip: Option<usize>,
) -> Result<Vec<PulseCommit>, String> {
    let document_root_path = expand_tilde(&document_root_path);
    let limit = limit.unwrap_or(20);
    let skip = skip.unwrap_or(0);
    crate::git::get_git_activity(document_root_path.as_ref(), limit, skip)
}

#[cfg(desktop)]
#[tauri::command]
pub fn git_commit(document_root_path: String, message: CommitMessageArg) -> Result<String, String> {
    let document_root_path = expand_tilde(&document_root_path);
    crate::git::git_commit(&document_root_path, &message)
}

#[cfg(desktop)]
#[tauri::command]
pub fn git_author_identity(document_root_path: String) -> Result<GitAuthorIdentity, String> {
    let document_root_path = expand_tilde(&document_root_path);
    crate::git::git_author_identity(&document_root_path)
}

#[cfg(desktop)]
#[tauri::command]
pub fn get_last_commit_info(document_root_path: String) -> Result<Option<LastCommitInfo>, String> {
    let document_root_path = expand_tilde(&document_root_path);
    crate::git::get_last_commit_info(document_root_path.as_ref())
}

#[cfg(desktop)]
#[tauri::command]
pub async fn git_pull(document_root_path: String) -> Result<GitPullResult, String> {
    let document_root_path = expand_tilde(&document_root_path).into_owned();
    tokio::task::spawn_blocking(move || {
        if !crate::git::is_inside_work_tree(std::path::Path::new(&document_root_path)) {
            return Ok(GitPullResult {
                status: "no_remote".to_string(),
                message: "No remote configured".to_string(),
                updated_files: vec![],
                conflict_files: vec![],
            });
        }

        crate::git::git_pull(&document_root_path)
    })
    .await
    .map_err(|e| format!("Task panicked: {e}"))?
}

#[cfg(desktop)]
#[tauri::command]
pub fn get_conflict_files(document_root_path: String) -> Result<Vec<String>, String> {
    let document_root_path = expand_tilde(&document_root_path);
    crate::git::get_conflict_files(document_root_path.as_ref())
}

#[cfg(desktop)]
#[tauri::command]
pub fn get_conflict_mode(document_root_path: String) -> String {
    let document_root_path = expand_tilde(&document_root_path);
    crate::git::get_conflict_mode(document_root_path.as_ref())
}

#[cfg(desktop)]
#[tauri::command]
pub fn git_resolve_conflict(
    document_root_path: String,
    file: DocumentPathArg,
    strategy: ConflictStrategyArg,
) -> Result<(), String> {
    let document_root_path = expand_tilde(&document_root_path);
    crate::git::git_resolve_conflict(document_root_path.as_ref(), &file, &strategy)
}

#[cfg(desktop)]
#[tauri::command]
pub fn git_commit_conflict_resolution(document_root_path: String) -> Result<String, String> {
    let document_root_path = expand_tilde(&document_root_path);
    crate::git::git_commit_conflict_resolution(document_root_path.as_ref())
}

#[cfg(desktop)]
#[tauri::command]
pub async fn git_push(document_root_path: String) -> Result<GitPushResult, String> {
    let document_root_path = expand_tilde(&document_root_path).into_owned();
    tokio::task::spawn_blocking(move || {
        if !crate::git::is_inside_work_tree(std::path::Path::new(&document_root_path)) {
            return Ok(GitPushResult {
                status: "no_remote".to_string(),
                message: "No remote configured".to_string(),
            });
        }

        crate::git::git_push(&document_root_path)
    })
    .await
    .map_err(|e| format!("Task panicked: {e}"))?
}

#[cfg(desktop)]
#[tauri::command]
pub async fn git_remote_status(document_root_path: String) -> Result<GitRemoteStatus, String> {
    let document_root_path = expand_tilde(&document_root_path).into_owned();
    tokio::task::spawn_blocking(move || {
        if !crate::git::is_inside_work_tree(std::path::Path::new(&document_root_path)) {
            return Ok(GitRemoteStatus {
                branch: String::new(),
                has_remote: false,
                has_upstream: false,
                upstream: None,
                ahead: 0,
                behind: 0,
            });
        }

        crate::git::git_remote_status(&document_root_path)
    })
    .await
    .map_err(|e| format!("Task panicked: {e}"))?
}

#[cfg(desktop)]
#[tauri::command]
pub async fn git_file_url(
    document_root_path: String,
    file_path: String,
) -> Result<Option<String>, String> {
    run_document_git_operation(document_root_path, file_path, crate::git::git_file_url).await
}

#[cfg(desktop)]
#[tauri::command]
pub fn git_discard_file(
    document_root_path: String,
    relative_path: DocumentPathArg,
) -> Result<(), String> {
    let document_root_path = expand_tilde(&document_root_path);
    crate::git::discard_file_changes(&document_root_path, &relative_path)
}

#[cfg(desktop)]
#[tauri::command]
pub async fn is_git_repo(document_root_path: String) -> bool {
    let document_root_path = expand_tilde(&document_root_path).into_owned();
    tokio::task::spawn_blocking(move || {
        crate::git::is_inside_work_tree(std::path::Path::new(&document_root_path))
    })
    .await
    .unwrap_or(false)
}

#[cfg(desktop)]
#[tauri::command]
pub fn get_git_document_context(document_root_path: String) -> GitDocumentContext {
    let document_root_path = expand_tilde(&document_root_path);
    crate::git::get_git_document_context(std::path::Path::new(document_root_path.as_ref()))
}

#[cfg(desktop)]
#[tauri::command]
pub async fn git_provider_status() -> Result<GitProviderStatus, String> {
    tokio::time::timeout(
        std::time::Duration::from_secs(GIT_PROVIDER_PROBE_TIMEOUT_SECONDS),
        tokio::task::spawn_blocking(crate::git::git_provider_status),
    )
    .await
    .map_err(|_| "Git provider detection timed out".to_string())?
    .map_err(|e| format!("Task panicked: {e}"))
}

#[cfg(desktop)]
#[tauri::command]
pub async fn test_git_provider(
    provider: String,
    distro: Option<String>,
    document_root_path: Option<String>,
) -> Result<GitProviderProbe, String> {
    tokio::time::timeout(
        std::time::Duration::from_secs(GIT_PROVIDER_PROBE_TIMEOUT_SECONDS),
        tokio::task::spawn_blocking(move || {
            crate::git::test_git_provider(
                &provider,
                distro.as_deref(),
                document_root_path.as_deref(),
            )
        }),
    )
    .await
    .map_err(|_| "Git provider test timed out".to_string())?
    .map_err(|e| format!("Task panicked: {e}"))
}

#[cfg(desktop)]
fn validate_git_init_target(document_root_path: &str) -> Result<(), String> {
    let path = std::path::Path::new(document_root_path);
    if !path.exists() {
        return Err(format!(
            "ink:i18n-error:{}",
            serde_json::json!({ "key": "git.setup.error.missingFolder" })
        ));
    }
    if !path.is_dir() {
        return Err("Choose a folder before initializing Git".to_string());
    }

    if is_broad_personal_folder(path) && !has_ink_document_marker(path) {
        return Err(format!(
            "ink:i18n-error:{}",
            serde_json::json!({
                "key": "git.setup.error.broadFolder",
                "values": {
                    "path": path.display().to_string(),
                    "suggestedPath": path.join("Ink").display().to_string()
                }
            })
        ));
    }

    if crate::git::is_inside_work_tree(path) && !crate::git::has_direct_git_metadata(path) {
        return Err(format!(
            "ink:i18n-error:{}",
            serde_json::json!({ "key": "git.setup.error.nestedWorktree" })
        ));
    }

    Ok(())
}

#[cfg(desktop)]
fn is_broad_personal_folder(path: &std::path::Path) -> bool {
    let Some(name) = path.file_name().and_then(|name| name.to_str()) else {
        return false;
    };

    matches!(
        name.to_ascii_lowercase().as_str(),
        "desktop"
            | "documents"
            | "downloads"
            | "movies"
            | "music"
            | "pictures"
            | "public"
            | "templates"
            | "videos"
    )
}

#[cfg(desktop)]
fn has_ink_document_marker(path: &std::path::Path) -> bool {
    ["AGENTS.md", "CLAUDE.md", "type.md", "note.md"]
        .iter()
        .any(|file| path.join(file).is_file())
        || ["attachments", "type", "views"]
            .iter()
            .any(|dir| path.join(dir).is_dir())
}

#[cfg(desktop)]
#[tauri::command]
pub fn init_git_repo(document_root_path: String) -> Result<(), String> {
    let document_root_path = expand_tilde(&document_root_path);
    validate_git_init_target(&document_root_path)?;
    crate::git::init_repo(std::path::Path::new(document_root_path.as_ref()))
}

// ── Git commands (mobile stubs) ─────────────────────────────────────────────

#[cfg(mobile)]
#[tauri::command]
pub fn get_file_history(
    _document_root_path: String,
    _file_path: String,
) -> Result<Vec<GitCommit>, String> {
    Err("Git history is not available on mobile".into())
}

#[cfg(mobile)]
#[tauri::command]
pub fn get_modified_files(
    _document_root_path: String,
    _include_stats: Option<bool>,
) -> Result<Vec<ModifiedFile>, String> {
    Ok(vec![])
}

#[cfg(mobile)]
#[tauri::command]
pub fn get_file_diff(_document_root_path: String, _file_path: String) -> Result<String, String> {
    Err("Git diff is not available on mobile".into())
}

#[cfg(mobile)]
#[tauri::command]
pub fn get_file_diff_at_commit(
    _document_root_path: String,
    _file_path: String,
    _commit_hash: CommitHashArg,
) -> Result<String, String> {
    Err("Git diff is not available on mobile".into())
}

#[cfg(mobile)]
#[tauri::command]
pub fn get_git_activity(
    _document_root_path: String,
    _limit: Option<usize>,
    _skip: Option<usize>,
) -> Result<Vec<PulseCommit>, String> {
    Ok(vec![])
}

#[cfg(mobile)]
#[tauri::command]
pub fn git_commit(
    _document_root_path: String,
    _message: CommitMessageArg,
) -> Result<String, String> {
    Err("Git commit is not available on mobile".into())
}

#[cfg(mobile)]
#[tauri::command]
pub fn git_author_identity(_document_root_path: String) -> Result<GitAuthorIdentity, String> {
    Err("Git author identity is not available on mobile".into())
}

#[cfg(mobile)]
#[tauri::command]
pub fn get_last_commit_info(_document_root_path: String) -> Result<Option<LastCommitInfo>, String> {
    Ok(None)
}

#[cfg(mobile)]
#[tauri::command]
pub async fn git_pull(_document_root_path: String) -> Result<GitPullResult, String> {
    Err("Git pull is not available on mobile".into())
}

#[cfg(mobile)]
#[tauri::command]
pub fn get_conflict_files(_document_root_path: String) -> Result<Vec<String>, String> {
    Ok(vec![])
}

#[cfg(mobile)]
#[tauri::command]
pub fn get_conflict_mode(_document_root_path: String) -> String {
    "none".to_string()
}

#[cfg(mobile)]
#[tauri::command]
pub fn git_resolve_conflict(
    _document_root_path: String,
    _file: DocumentPathArg,
    _strategy: ConflictStrategyArg,
) -> Result<(), String> {
    Err("Git conflict resolution is not available on mobile".into())
}

#[cfg(mobile)]
#[tauri::command]
pub fn git_commit_conflict_resolution(_document_root_path: String) -> Result<String, String> {
    Err("Git conflict resolution is not available on mobile".into())
}

#[cfg(mobile)]
#[tauri::command]
pub async fn git_push(_document_root_path: String) -> Result<GitPushResult, String> {
    Err("Git push is not available on mobile".into())
}

#[cfg(mobile)]
#[tauri::command]
pub async fn git_remote_status(_document_root_path: String) -> Result<GitRemoteStatus, String> {
    Ok(GitRemoteStatus {
        branch: String::new(),
        has_remote: false,
        has_upstream: false,
        upstream: None,
        ahead: 0,
        behind: 0,
    })
}

#[cfg(mobile)]
#[tauri::command]
pub async fn git_file_url(
    _document_root_path: String,
    _file_path: String,
) -> Result<Option<String>, String> {
    Ok(None)
}

#[cfg(mobile)]
#[tauri::command]
pub fn git_discard_file(
    _document_root_path: String,
    _relative_path: DocumentPathArg,
) -> Result<(), String> {
    Err("Git discard is not available on mobile".into())
}

#[cfg(mobile)]
#[tauri::command]
pub fn is_git_repo(_document_root_path: String) -> bool {
    false
}

#[cfg(mobile)]
#[tauri::command]
pub fn get_git_document_context(document_root_path: String) -> GitDocumentContext {
    GitDocumentContext {
        document_root_path,
        repository_root: None,
        relative_pathspec: None,
        root_relation: "none".to_string(),
        resolution_failure: None,
    }
}

#[cfg(mobile)]
#[tauri::command]
pub async fn git_provider_status() -> Result<GitProviderStatus, String> {
    Ok(crate::git::git_provider_status())
}

#[cfg(mobile)]
#[tauri::command]
pub async fn test_git_provider(
    provider: String,
    distro: Option<String>,
    document_root_path: Option<String>,
) -> Result<GitProviderProbe, String> {
    Ok(crate::git::test_git_provider(
        &provider,
        distro.as_deref(),
        document_root_path.as_deref(),
    ))
}

#[cfg(mobile)]
#[tauri::command]
pub fn init_git_repo(_document_root_path: String) -> Result<(), String> {
    Err("Git init is not available on mobile".into())
}

#[cfg(test)]
#[path = "git_tests.rs"]
mod tests;
