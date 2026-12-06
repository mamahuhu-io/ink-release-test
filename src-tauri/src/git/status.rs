use super::{git_command_at, GitDocumentScope};
use serde::Serialize;
use std::collections::HashMap;
use std::path::Path;

#[derive(Debug, Serialize, Clone)]
pub struct ModifiedFile {
    pub path: String,
    #[serde(rename = "relativePath")]
    pub relative_path: String,
    pub status: String,
    #[serde(rename = "addedLines")]
    pub added_lines: Option<usize>,
    #[serde(rename = "deletedLines")]
    pub deleted_lines: Option<usize>,
    pub binary: bool,
}

#[derive(Debug, Clone, Copy, Default)]
struct DiffStats {
    added_lines: Option<usize>,
    deleted_lines: Option<usize>,
    binary: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct StatusEntry {
    status_code: String,
    relative_path: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum FileChangeStatus {
    Modified,
    Added,
    Deleted,
    Untracked,
    Renamed,
}

impl FileChangeStatus {
    fn from_code(status_code: &str) -> Self {
        match status_code.trim() {
            "A" => Self::Added,
            "D" => Self::Deleted,
            "??" => Self::Untracked,
            "R" | "RM" => Self::Renamed,
            _ => Self::Modified,
        }
    }

    fn label(self) -> &'static str {
        match self {
            Self::Added => "added",
            Self::Deleted => "deleted",
            Self::Untracked => "untracked",
            Self::Renamed => "renamed",
            Self::Modified => "modified",
        }
    }
}

fn split_nul_fields(output: &[u8]) -> Vec<String> {
    output
        .split(|byte| *byte == 0)
        .filter(|field| !field.is_empty())
        .map(|field| String::from_utf8_lossy(field).into_owned())
        .collect()
}

fn status_has_source_path(status_code: &str) -> bool {
    status_code.contains("R") || status_code.contains("C")
}

fn parse_status_field(field: &str) -> Option<StatusEntry> {
    if field.len() < 4 {
        return None;
    }

    Some(StatusEntry {
        status_code: field[..2].to_string(),
        relative_path: field[3..].to_string(),
    })
}

fn parse_status_output(output: &[u8]) -> Vec<StatusEntry> {
    let fields = split_nul_fields(output);
    let mut entries = Vec::new();
    let mut index = 0;

    while index < fields.len() {
        let Some(entry) = parse_status_field(&fields[index]) else {
            index += 1;
            continue;
        };
        let has_source_path = status_has_source_path(&entry.status_code);
        entries.push(entry);
        index += if has_source_path { 2 } else { 1 };
    }

    entries
}

fn parse_numstat_field(field: &str) -> Option<usize> {
    field.parse().ok()
}

fn parse_numstat_header(header: &str) -> Option<(Option<String>, DiffStats)> {
    let mut parts = header.splitn(3, '\t');
    let added = parts.next()?;
    let deleted = parts.next()?;
    let path = parts.next()?;

    let added_lines = parse_numstat_field(added);
    let deleted_lines = parse_numstat_field(deleted);
    let binary = added == "-" || deleted == "-";

    Some((
        (!path.is_empty()).then(|| path.to_string()),
        DiffStats {
            added_lines,
            deleted_lines,
            binary,
        },
    ))
}

fn parse_numstat_output(output: &[u8]) -> HashMap<String, DiffStats> {
    let fields = split_nul_fields(output);
    let mut stats = HashMap::new();
    let mut index = 0;

    while index < fields.len() {
        let Some((path, diff_stats)) = parse_numstat_header(&fields[index]) else {
            index += 1;
            continue;
        };

        match path {
            Some(path) => {
                stats.insert(path, diff_stats);
                index += 1;
            }
            None if index + 2 < fields.len() => {
                stats.insert(fields[index + 2].clone(), diff_stats);
                index += 3;
            }
            None => {
                index += 1;
            }
        }
    }

    stats
}

fn repo_has_head(repository_root: &Path) -> Result<bool, String> {
    let output = git_command_at(repository_root)
        .and_then(|mut command| command.args(["rev-parse", "--verify", "HEAD"]).output())
        .map_err(|e| format!("Failed to run git rev-parse: {e}"))?;

    Ok(output.status.success())
}

fn load_diff_stats(scope: &GitDocumentScope) -> Result<HashMap<String, DiffStats>, String> {
    if !repo_has_head(scope.repository_root())? {
        return Ok(HashMap::new());
    }

    let output = git_command_at(scope.repository_root())
        .and_then(|mut command| {
            command
                .args(["diff", "--numstat", "-z", "--find-renames", "HEAD", "--"])
                .arg(scope.document_pathspec())
                .output()
        })
        .map_err(|e| format!("Failed to run git diff --numstat: {e}"))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("git diff --numstat failed: {}", stderr.trim()));
    }

    Ok(parse_numstat_output(&output.stdout))
}

fn count_worktree_lines(document_root: &Path, relative_path: &Path) -> DiffStats {
    let full_path = document_root.join(relative_path);
    let added_lines = std::fs::read_to_string(full_path)
        .ok()
        .map(|content| content.lines().count());

    DiffStats {
        added_lines,
        deleted_lines: None,
        binary: false,
    }
}

fn resolve_diff_stats(
    document_root: &Path,
    document_relative_path: &Path,
    repo_relative_path: &str,
    status: FileChangeStatus,
    diff_stats: &HashMap<String, DiffStats>,
    include_stats: bool,
) -> DiffStats {
    if !include_stats {
        return DiffStats::default();
    }

    if status == FileChangeStatus::Untracked {
        return count_worktree_lines(document_root, document_relative_path);
    }

    diff_stats
        .get(repo_relative_path)
        .copied()
        .unwrap_or_default()
}

fn ensure_path_within_document_root(
    document_root: &Path,
    relative_path: &Path,
    abs: &Path,
) -> Result<(), String> {
    for component in relative_path.components() {
        if matches!(component, std::path::Component::ParentDir) {
            return Err(r#"ink:i18n-error:{"key":"git.error.fileOutsideDocumentFolder"}"#.into());
        }
    }

    if !abs.exists() {
        return Ok(());
    }

    let canonical_document_root = document_root.canonicalize().map_err(|e| {
        format!(
            "ink:i18n-error:{}",
            serde_json::json!({
                "key": "git.error.resolveDocumentFolder", "values": {"error": e.to_string()}
            })
        )
    })?;
    let canonical_file = abs
        .canonicalize()
        .map_err(|e| format!("Cannot resolve file path: {e}"))?;

    if canonical_file.starts_with(&canonical_document_root) {
        Ok(())
    } else {
        Err(r#"ink:i18n-error:{"key":"git.error.fileOutsideDocumentFolder"}"#.into())
    }
}

fn load_file_status(scope: &GitDocumentScope, relative_path: &Path) -> Result<String, String> {
    let repo_relative_path = scope.repository_relative_path(relative_path);
    let output = git_command_at(scope.repository_root())
        .and_then(|mut command| {
            command
                .args(["status", "--porcelain", "--"])
                .arg(repo_relative_path)
                .output()
        })
        .map_err(|e| format!("Failed to run git status: {e}"))?;

    let stdout = String::from_utf8_lossy(&output.stdout);
    Ok(stdout
        .lines()
        .find(|line| line.len() >= 4)
        .map(|line| line[..2].trim().to_string())
        .unwrap_or_default())
}

fn restore_tracked_file(scope: &GitDocumentScope, relative_path: &Path) -> Result<(), String> {
    let repo_relative_path = scope.repository_relative_path(relative_path);
    let _ = git_command_at(scope.repository_root()).and_then(|mut command| {
        command
            .args(["reset", "HEAD", "--"])
            .arg(&repo_relative_path)
            .output()
    });

    let checkout = git_command_at(scope.repository_root())
        .and_then(|mut command| {
            command
                .args(["checkout", "--"])
                .arg(&repo_relative_path)
                .output()
        })
        .map_err(|e| format!("Failed to run git checkout: {e}"))?;

    if checkout.status.success() {
        return Ok(());
    }

    let stderr = String::from_utf8_lossy(&checkout.stderr);
    Err(format!("git checkout failed: {}", stderr.trim()))
}

/// Get modified, added, and deleted files within the document root (uncommitted changes).
pub fn get_modified_files(
    document_root_path: impl AsRef<Path>,
) -> Result<Vec<ModifiedFile>, String> {
    get_modified_files_impl(document_root_path.as_ref(), false)
}

/// Get list of modified/added/deleted files with line-level diff statistics.
pub fn get_modified_files_with_stats(
    document_root_path: impl AsRef<Path>,
) -> Result<Vec<ModifiedFile>, String> {
    get_modified_files_impl(document_root_path.as_ref(), true)
}

fn get_modified_files_impl(
    document_root: &Path,
    include_stats: bool,
) -> Result<Vec<ModifiedFile>, String> {
    let Some(scope) = GitDocumentScope::resolve(document_root)? else {
        return Ok(Vec::new());
    };

    let output = git_command_at(scope.repository_root())
        .and_then(|mut command| {
            command
                .args(["status", "--porcelain=v1", "-z", "--untracked-files=all"])
                .args(["--", scope.document_pathspec()])
                .output()
        })
        .map_err(|e| format!("Failed to run git status: {e}"))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("git status failed: {}", stderr.trim()));
    }

    let diff_stats = if include_stats {
        load_diff_stats(&scope)?
    } else {
        HashMap::new()
    };
    let files = parse_status_output(&output.stdout)
        .into_iter()
        .filter_map(|entry| modified_document_file(&scope, entry, &diff_stats, include_stats))
        .collect();

    Ok(files)
}

fn modified_document_file(
    scope: &GitDocumentScope,
    entry: StatusEntry,
    diff_stats: &HashMap<String, DiffStats>,
    include_stats: bool,
) -> Option<ModifiedFile> {
    let relative_path = scope.document_relative_path(&entry.relative_path)?;
    // Only include markdown files
    if !relative_path.ends_with(".md") {
        return None;
    }

    let status = FileChangeStatus::from_code(&entry.status_code);
    let full_path = scope
        .document_root()
        .join(&relative_path)
        .to_string_lossy()
        .to_string();
    let stats = resolve_diff_stats(
        scope.document_root(),
        Path::new(&relative_path),
        &entry.relative_path,
        status,
        diff_stats,
        include_stats,
    );

    Some(ModifiedFile {
        path: full_path,
        relative_path,
        status: status.label().to_string(),
        added_lines: stats.added_lines,
        deleted_lines: stats.deleted_lines,
        binary: stats.binary,
    })
}

/// Discard uncommitted changes to a single file.
///
/// - **Modified / Deleted**: `git checkout -- <file>` restores the last committed version.
/// - **Untracked / Added**: the file is removed from disk.
///
/// The `relative_path` must be relative to `document_root_path` (the same format
/// returned by [`get_modified_files`]).
pub fn discard_file_changes(document_root_path: &str, relative_path: &str) -> Result<(), String> {
    let document_root = Path::new(document_root_path);
    let scope = GitDocumentScope::resolve(document_root)?.ok_or_else(|| {
        r#"ink:i18n-error:{"key":"git.error.documentFolderNotWorktree"}"#.to_string()
    })?;
    let relative = Path::new(relative_path);
    let abs = scope.document_root().join(relative);

    ensure_path_within_document_root(scope.document_root(), relative, &abs)?;
    let status_code = load_file_status(&scope, relative)?;

    match status_code.as_str() {
        "??" => {
            std::fs::remove_file(&abs).map_err(|e| format!("Failed to delete untracked file: {e}"))
        }
        _ => restore_tracked_file(&scope, relative),
    }
}

#[cfg(test)]
mod tests;
