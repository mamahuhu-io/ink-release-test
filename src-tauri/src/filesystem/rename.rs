mod operations;

pub use operations::{
    move_document_to_folder, move_document_to_root, rename_document, rename_document_filename,
};

use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs;
use std::io::Write;
use std::path::Path;
use tempfile::NamedTempFile;
use walkdir::WalkDir;

use super::filename_rules::validate_filename_stem;
use super::path_identity::document_relative_markdown_stem;
use super::rename_transaction::RenameWorkspace;
use crate::frontmatter::{update_frontmatter_content, FrontmatterValue};

/// Result of a rename operation
#[derive(Debug, Serialize, Deserialize)]
pub struct RenameResult {
    /// New absolute file path after rename
    pub new_path: String,
    /// Number of other files updated (wiki link replacements)
    pub updated_files: usize,
    /// Number of linked-note rewrites that failed and need manual attention
    pub failed_updates: usize,
}

#[derive(Clone, Copy)]
pub struct RenameDocumentRequest<'a> {
    pub document_root_path: &'a str,
    pub old_path: &'a str,
    pub new_title: &'a str,
    pub old_title_hint: Option<&'a str>,
}

#[derive(Clone, Copy)]
pub struct RenameDocumentFilenameRequest<'a> {
    pub document_root_path: &'a str,
    pub old_path: &'a str,
    pub new_filename_stem: &'a str,
}

#[derive(Clone, Copy)]
pub struct MoveDocumentToFolderRequest<'a> {
    pub document_root_path: &'a str,
    pub old_path: &'a str,
    pub destination_folder_path: &'a str,
}

#[derive(Clone, Copy)]
pub struct MoveDocumentToRootRequest<'a> {
    pub source_document_root_path: &'a str,
    pub destination_document_root_path: &'a str,
    pub old_path: &'a str,
    pub destination_path: &'a str,
    pub replacement_target: Option<&'a str>,
}

#[derive(Debug, Default)]
struct WikilinkUpdateSummary {
    updated_files: usize,
    failed_updates: usize,
}

/// Convert a title to a filename slug (lowercase, hyphens, Unicode letters/digits preserved).
pub(super) fn title_to_slug(title: &str) -> String {
    let slug = title
        .to_lowercase()
        .chars()
        .map(|c| if c.is_alphanumeric() { c } else { '-' })
        .collect::<String>()
        .split('-')
        .filter(|s| !s.is_empty())
        .collect::<Vec<&str>>()
        .join("-");
    if slug.is_empty() {
        "untitled".to_string()
    } else {
        slug
    }
}

/// Build a regex that matches wiki links referencing any of the provided targets.
fn build_wikilink_pattern(targets: &[&str]) -> Option<Regex> {
    let escaped_targets: Vec<String> = targets
        .iter()
        .filter(|target| !target.is_empty())
        .map(|target| regex::escape(target))
        .collect();
    if escaped_targets.is_empty() {
        return None;
    }
    let pattern_str = format!(r"\[\[(?:{})(\|[^\]]*?)?\]\]", escaped_targets.join("|"));
    Regex::new(&pattern_str).ok()
}

/// Check if a path is a document root markdown file eligible for wikilink replacement.
fn is_replaceable_md_file(path: &Path, exclude: &Path) -> bool {
    path.is_file() && path != exclude && path.extension().is_some_and(|ext| ext == "md")
}

/// Replace wikilink references in a single file's content. Returns updated content if changed.
fn replace_wikilinks_in_content(content: &str, re: &Regex, new_target: &str) -> Option<String> {
    if !re.is_match(content) {
        return None;
    }
    let replaced = re.replace_all(content, |caps: &regex::Captures| match caps.get(1) {
        Some(pipe) => format!("[[{}{}]]", new_target, pipe.as_str()),
        None => format!("[[{new_target}]]"),
    });
    if replaced != content {
        Some(replaced.into_owned())
    } else {
        None
    }
}

/// Collect all .md file paths in document root eligible for wikilink replacement.
fn collect_md_files(document_root_path: &Path, exclude: &Path) -> Vec<std::path::PathBuf> {
    WalkDir::new(document_root_path)
        .follow_links(true)
        .into_iter()
        .filter_map(|e| e.ok())
        .map(|e| e.into_path())
        .filter(|p| is_replaceable_md_file(p, exclude))
        .collect()
}

fn unique_wikilink_targets(targets: Vec<&str>) -> Vec<&str> {
    let mut seen = HashSet::new();
    targets
        .into_iter()
        .filter(|target| !target.is_empty())
        .filter(|target| seen.insert(*target))
        .collect()
}

fn collect_legacy_wikilink_targets<'a>(old_title: &'a str, old_path_stem: &'a str) -> Vec<&'a str> {
    let old_filename_stem = old_path_stem.rsplit('/').next().unwrap_or(old_path_stem);
    unique_wikilink_targets(vec![old_title, old_path_stem, old_filename_stem])
}

/// Replace wiki link references across all document root markdown files.
fn update_wikilinks_in_document_root(
    document_root_path: &Path,
    old_targets: &[&str],
    new_target: &str,
    exclude_path: &Path,
) -> WikilinkUpdateSummary {
    let re = match build_wikilink_pattern(old_targets) {
        Some(r) => r,
        None => return WikilinkUpdateSummary::default(),
    };
    replace_wikilinks_in_files(
        collect_md_files(document_root_path, exclude_path),
        &re,
        new_target,
    )
}

fn replace_wikilinks_in_files(
    files: Vec<std::path::PathBuf>,
    re: &Regex,
    replacement: &str,
) -> WikilinkUpdateSummary {
    let mut summary = WikilinkUpdateSummary::default();
    for path in files.iter() {
        match rewrite_wikilinks_in_file(path, re, replacement) {
            Ok(true) => summary.updated_files += 1,
            Ok(false) => {}
            Err(_) => summary.failed_updates += 1,
        }
    }
    summary
}

fn rewrite_wikilinks_in_file(path: &Path, re: &Regex, replacement: &str) -> Result<bool, String> {
    let content = fs::read_to_string(path)
        .map_err(|e| format!("Failed to read {}: {}", path.display(), e))?;

    let Some(new_content) = replace_wikilinks_in_content(&content, re, replacement) else {
        return Ok(false);
    };

    fs::write(path, &new_content)
        .map(|_| true)
        .map_err(|e| format!("Failed to write {}: {}", path.display(), e))
}

/// Extract the value of the `title:` frontmatter field from raw content.
fn extract_fm_title_value(content: &str) -> Option<String> {
    if !content.starts_with("---\n") {
        return None;
    }
    let fm = content[4..].split("\n---").next()?;
    fm.lines()
        .map(str::trim_start)
        .find_map(extract_title_value_from_frontmatter_line)
}

fn extract_title_value_from_frontmatter_line(line: &str) -> Option<String> {
    ["title:", "\"title\":"]
        .iter()
        .find_map(|prefix| line.strip_prefix(prefix))
        .map(str::trim)
        .map(|value| value.trim_matches('"').trim_matches('\''))
        .filter(|value| !value.is_empty())
        .map(|value| value.to_string())
}

/// Update the `title:` frontmatter field in content.
/// Always writes `title` to frontmatter (creates it if absent).
/// H1 headings are body content and are NOT modified — the title source
/// of truth is frontmatter `title:` → filename, never H1.
fn update_document_title_in_content(content: &str, new_title: &str) -> String {
    let value = FrontmatterValue::String(new_title.to_string());
    match update_frontmatter_content(content, "title", Some(value)) {
        Ok(c) => c,
        Err(_) => content.to_string(),
    }
}

/// Strip document root prefix and .md suffix to get the relative path stem (e.g., "project/weekly-review").
fn to_path_stem(path: &Path, document_root: &Path) -> String {
    document_relative_markdown_stem(path, document_root)
}

pub(crate) fn recover_pending_rename_transactions(document_root: &Path) -> Result<(), String> {
    super::rename_transaction::recover_pending_rename_transactions(document_root)
}

fn persist_staged_document(staged: NamedTempFile, target_path: &Path) -> Result<(), String> {
    staged
        .persist(target_path)
        .map(|_| ())
        .map_err(|e| format!("Failed to replace {}: {}", target_path.display(), e.error))
}

fn finalize_rename(document_root: &Path, old_targets: &[&str], new_file: &Path) -> RenameResult {
    let new_path = new_file.to_string_lossy().to_string();
    let new_path_stem = to_path_stem(new_file, document_root);
    let summary =
        update_wikilinks_in_document_root(document_root, old_targets, &new_path_stem, new_file);
    RenameResult {
        new_path,
        updated_files: summary.updated_files,
        failed_updates: summary.failed_updates,
    }
}

fn create_new_document_file(path: &Path, content: &str) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create {}: {}", parent.display(), e))?;
    }

    let mut file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(path)
        .map_err(|e| {
            if e.kind() == std::io::ErrorKind::AlreadyExists {
                "A file with that name already exists".to_string()
            } else {
                format!("Failed to create {}: {}", path.display(), e)
            }
        })?;
    file.write_all(content.as_bytes())
        .map_err(|e| format!("Failed to write {}: {}", path.display(), e))?;
    file.sync_all()
        .map_err(|e| format!("Failed to sync {}: {}", path.display(), e))
}

fn remove_created_file(path: &Path) {
    let _ = fs::remove_file(path);
}

fn normalize_filename_stem(new_filename_stem: &str) -> Result<String, String> {
    let trimmed = new_filename_stem.trim();
    let stem = trimmed.strip_suffix(".md").unwrap_or(trimmed).trim();
    if stem.is_empty() {
        return Err("New filename cannot be empty".to_string());
    }
    validate_filename_stem(stem)?;
    Ok(stem.to_string())
}

struct LoadedDocument {
    content: String,
    filename: String,
    title: String,
}

fn unchanged_result(path: &Path) -> RenameResult {
    RenameResult {
        new_path: path.to_string_lossy().to_string(),
        updated_files: 0,
        failed_updates: 0,
    }
}

fn validate_new_title(new_title: &str) -> Result<&str, String> {
    let trimmed = new_title.trim();
    if trimmed.is_empty() {
        return Err("New title cannot be empty".to_string());
    }
    Ok(trimmed)
}

fn ensure_existing_document(old_file: &Path) -> Result<(), String> {
    if old_file.exists() {
        return Ok(());
    }
    Err(format!("File does not exist: {}", old_file.display()))
}

fn load_document_for_title_rename(
    old_file: &Path,
    old_title_hint: Option<&str>,
) -> Result<LoadedDocument, String> {
    let content = fs::read_to_string(old_file)
        .map_err(|e| format!("Failed to read {}: {}", old_file.display(), e))?;
    let filename = old_file
        .file_name()
        .map(|f| f.to_string_lossy().to_string())
        .unwrap_or_default();
    let fm_title = extract_fm_title_value(&content);
    let extracted_title =
        crate::file_index::extract_title(fm_title.as_deref(), &content, &filename);

    Ok(LoadedDocument {
        content,
        filename,
        title: old_title_hint.unwrap_or(&extracted_title).to_string(),
    })
}

fn persist_title_only_update(
    workspace: &RenameWorkspace,
    old_file: &Path,
    updated_content: &str,
) -> Result<RenameResult, String> {
    persist_staged_document(workspace.stage_document_content(updated_content)?, old_file)?;
    Ok(unchanged_result(old_file))
}

/// A detected rename: old path → new path (both relative to document root root).
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DetectedRename {
    pub old_path: String,
    pub new_path: String,
}

fn read_rename_diff(
    workspace: &crate::git::GitDocumentScope,
) -> Result<std::process::Output, String> {
    crate::git::git_command_at(workspace.repository_root())
        .and_then(|mut command| {
            command
                .args([
                    "diff",
                    "HEAD",
                    "--name-status",
                    "--diff-filter=R",
                    "-M",
                    "--",
                    workspace.document_pathspec(),
                ])
                .output()
        })
        .map_err(|e| format!("Failed to run git diff: {e}"))
}

impl DetectedRename {
    fn from_diff_line(workspace: &crate::git::GitDocumentScope, line: &str) -> Option<Self> {
        let parts: Vec<&str> = line.split('\t').collect();
        if parts.len() >= 3 && parts[0].starts_with("R") {
            let old = workspace.document_relative_path(parts[1])?;
            let new = workspace.document_relative_path(parts[2])?;
            if old.ends_with(".md") && new.ends_with(".md") {
                return Some(Self {
                    old_path: old,
                    new_path: new,
                });
            }
        }
        None
    }
}

/// Detect renamed files by comparing working tree against HEAD using git diff.
pub fn detect_renames(document_root: &Path) -> Result<Vec<DetectedRename>, String> {
    let workspace = match crate::git::GitDocumentScope::resolve(document_root)? {
        Some(workspace) => workspace,
        None => return Ok(Vec::new()),
    };
    let output = read_rename_diff(&workspace)?;

    if !output.status.success() {
        return Ok(vec![]); // No HEAD yet or other git issue — no renames
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let renames: Vec<DetectedRename> = stdout
        .lines()
        .filter_map(|line| DetectedRename::from_diff_line(&workspace, line))
        .collect();

    Ok(renames)
}

/// Update wikilinks across the document root for a list of detected renames.
/// Returns the total number of files updated.
pub fn update_wikilinks_for_renames(
    document_root: &Path,
    renames: &[DetectedRename],
) -> Result<usize, String> {
    let mut total_updated = 0;

    for rename in renames {
        let old_file = document_root.join(&rename.old_path);
        let new_file = document_root.join(&rename.new_path);
        let old_stem = to_path_stem(&old_file, document_root);
        let new_stem = to_path_stem(&new_file, document_root);
        let old_filename_stem = old_stem.split('/').next_back().unwrap_or(&old_stem);
        // Build title from filename stem (kebab-case → Title Case)
        let old_title = crate::file_index::slug_to_title(old_filename_stem);
        let old_targets = collect_legacy_wikilink_targets(&old_title, &old_stem);
        let summary =
            update_wikilinks_in_document_root(document_root, &old_targets, &new_stem, &new_file);
        total_updated += summary.updated_files;
    }

    Ok(total_updated)
}

#[cfg(test)]
mod tests;
