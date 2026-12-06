use super::{
    push_unique_relative_path, relative_path_key, GitDates, GitDocumentScope, HashMap, Path,
};
#[cfg(test)]
use super::{Ordering, GIT_WORKSPACE_RESOLUTION_COUNT, PANIC_ON_GIT_DATE_LOOKUP};
use crate::git::get_all_file_dates_for_scope;

pub(super) fn resolve_git_workspace(document_root: &Path) -> Option<GitDocumentScope> {
    #[cfg(test)]
    GIT_WORKSPACE_RESOLUTION_COUNT.fetch_add(1, Ordering::SeqCst);

    crate::git::GitDocumentScope::resolve(document_root)
        .ok()
        .flatten()
}

pub(super) fn git_head_hash(workspace: &GitDocumentScope) -> Option<String> {
    run_git(workspace.repository_root(), &["rev-parse", "HEAD"]).map(|s| s.trim().to_string())
}

/// Run a git command in the given directory and return stdout if successful.
pub(super) fn run_git(document_root: &Path, args: &[&str]) -> Option<String> {
    let output = crate::git::git_command_at(document_root)
        .and_then(|mut command| command.args(args).output())
        .ok()?;
    if !output.status.success() {
        return None;
    }
    Some(String::from_utf8_lossy(&output.stdout).to_string())
}

pub(super) fn load_git_dates(workspace: &GitDocumentScope) -> HashMap<String, GitDates> {
    #[cfg(test)]
    if PANIC_ON_GIT_DATE_LOOKUP.load(Ordering::SeqCst) {
        panic!("warm cache hit must not load full git date history");
    }

    get_all_file_dates_for_scope(workspace)
}

/// Parse a git status porcelain line into (status_code, file_path).
fn parse_porcelain_line(line: &str) -> Option<(&str, String)> {
    if line.len() < 3 {
        return None;
    }
    Some((&line[..2], line[3..].trim().to_string()))
}

fn push_changed_path_prefer_existing(paths: &mut Vec<String>, document_root: &Path, path: &str) {
    let normalized = crate::filesystem::path_identity::normalize_relative_path(path);
    if normalized.is_empty() || crate::filesystem::path_identity::has_hidden_segment(&normalized) {
        return;
    }

    let key = relative_path_key(&normalized);
    if let Some(existing_index) = paths
        .iter()
        .position(|existing| relative_path_key(existing) == key)
    {
        let existing_path = document_root.join(&paths[existing_index]);
        let candidate_path = document_root.join(&normalized);
        if !existing_path.is_file() && candidate_path.is_file() {
            paths[existing_index] = normalized;
        }
        return;
    }

    paths.push(normalized);
}

/// Extract file paths from git diff --name-only output.
/// Includes all non-hidden files (not just .md) so the cache picks up
/// view files (.yml), binary assets, etc.
fn collect_paths_from_diff(
    document_root: &Path,
    workspace: &crate::git::GitDocumentScope,
    stdout: &str,
) -> Vec<String> {
    let mut paths = Vec::new();
    for line in stdout.lines() {
        if let Some(path) = workspace.document_relative_path(line) {
            push_changed_path_prefer_existing(&mut paths, document_root, &path);
        }
    }
    paths
}

/// Extract file paths from git status --porcelain output.
/// Includes all non-hidden files so incremental cache updates cover
/// every file type the document root scanner recognises.
fn collect_paths_from_porcelain(
    workspace: &crate::git::GitDocumentScope,
    stdout: &str,
) -> Vec<String> {
    let mut paths = Vec::new();
    for (_, path) in stdout.lines().filter_map(parse_porcelain_line) {
        if let Some(path) = workspace.document_relative_path(&path) {
            push_unique_relative_path(&mut paths, path);
        }
    }
    paths
}

pub(super) fn git_changed_files(
    document_root: &Path,
    workspace: &GitDocumentScope,
    from_hash: &str,
    to_hash: &str,
) -> Vec<String> {
    let diff_arg = format!("{from_hash}..{to_hash}");
    let mut files = run_git(
        workspace.repository_root(),
        &[
            "diff",
            &diff_arg,
            "--name-only",
            "--",
            workspace.document_pathspec(),
        ],
    )
    .map(|s| collect_paths_from_diff(document_root, workspace, &s))
    .unwrap_or_default();

    // Include uncommitted changes (modified, staged, and untracked files).
    let uncommitted = git_uncommitted_files(workspace);

    for path in uncommitted.into_iter() {
        push_unique_relative_path(&mut files, path);
    }

    files
}

pub(super) fn git_uncommitted_files(workspace: &GitDocumentScope) -> Vec<String> {
    // Modified/staged tracked files from git status --porcelain
    let mut files: Vec<String> = run_git(
        workspace.repository_root(),
        &["status", "--porcelain", "--", workspace.document_pathspec()],
    )
    .map(|s| collect_paths_from_porcelain(workspace, &s))
    .unwrap_or_default();

    // Untracked files via ls-files (lists individual files, not just directories).
    // git status --porcelain shows `?? dir/` for new directories, hiding individual
    // files inside — ls-files resolves them so the cache picks up all new files.
    let untracked = run_git(
        workspace.repository_root(),
        &[
            "ls-files",
            "--others",
            "--exclude-standard",
            "--",
            workspace.document_pathspec(),
        ],
    )
    .map(|s| {
        let mut paths = Vec::new();
        for line in s.lines() {
            if let Some(path) = workspace.document_relative_path(line) {
                push_unique_relative_path(&mut paths, path);
            }
        }
        paths
    })
    .unwrap_or_default();

    for path in untracked {
        push_unique_relative_path(&mut files, path);
    }

    files
}
