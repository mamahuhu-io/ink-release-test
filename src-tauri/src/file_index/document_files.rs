use super::frontmatter::{
    extract_fm_and_rels, resolve_document_display, resolve_document_width, resolve_is_a,
    Frontmatter,
};
use super::type_templates::TypeTemplateSource;
use crate::file_index::read_file_metadata;
use crate::file_index::{count_body_words, extract_outgoing_links, extract_snippet, extract_title};
use crate::file_index::{FileEntry, FolderNode};
use crate::filesystem::path_identity;

use gray_matter::engine::YAML;
use gray_matter::Matter;
use std::fs;
use std::path::Path;
use walkdir::WalkDir;

fn preferred_relationship_refs(
    relationships: &std::collections::HashMap<String, Vec<String>>,
    canonical_key: &str,
    legacy_key: &str,
) -> Vec<String> {
    relationships
        .get(canonical_key)
        .cloned()
        .or_else(|| relationships.get(legacy_key).cloned())
        .unwrap_or_default()
}

pub(crate) fn derive_markdown_title_from_content(content: &str, filename: &str) -> String {
    let matter = Matter::<YAML>::new();
    let parsed = matter.parse(content);
    let (frontmatter, _, _) = extract_fm_and_rels(parsed.data, content);
    extract_title(frontmatter.title.as_deref(), content, filename)
}

fn resolve_entry_dates(
    fs_modified: Option<u64>,
    fs_created: Option<u64>,
    git_dates: Option<(u64, u64)>,
) -> (Option<u64>, Option<u64>) {
    match git_dates {
        Some((git_modified, git_created)) => {
            let modified_at = Some(fs_modified.map_or(git_modified, |fs| fs.max(git_modified)));
            (modified_at, Some(git_created))
        }
        None => (fs_modified, fs_created),
    }
}

fn insert_type_relationship(
    relationships: &mut std::collections::HashMap<String, Vec<String>>,
    is_a: Option<&str>,
) {
    let Some(type_name) = is_a.filter(|name| *name != "Type") else {
        return;
    };
    let type_link = if type_name.starts_with("[[") && type_name.ends_with("]]") {
        type_name.to_string()
    } else {
        format!("[[{}]]", type_name.to_lowercase())
    };
    relationships.insert("Type".to_string(), vec![type_link]);
}

fn apply_markdown_frontmatter(entry: FileEntry, frontmatter: Frontmatter) -> FileEntry {
    FileEntry {
        aliases: frontmatter
            .aliases
            .map(|value| value.into_vec())
            .unwrap_or_default(),
        status: frontmatter.status.and_then(|value| value.into_scalar()),
        archived: frontmatter.archived.unwrap_or(false),
        icon: frontmatter.icon.and_then(|value| value.into_scalar()),
        color: frontmatter.color.and_then(|value| value.into_scalar()),
        order: frontmatter.order,
        sidebar_label: frontmatter
            .sidebar_label
            .and_then(|value| value.into_scalar()),
        sort: frontmatter.sort.and_then(|value| value.into_scalar()),
        view: frontmatter.view.and_then(|value| value.into_scalar()),
        document_width: resolve_document_width(frontmatter.document_width),
        display: resolve_document_display(frontmatter.display),
        visible: frontmatter.visible,
        organized: frontmatter.organized.unwrap_or(false),
        favorite: frontmatter.favorite.unwrap_or(false),
        favorite_index: frontmatter.favorite_index,
        list_properties_display: frontmatter.list_properties_display.unwrap_or_default(),
        ..entry
    }
}

fn filename_from_path(path: &Path) -> String {
    path.file_name()
        .map(|filename| filename.to_string_lossy().into_owned())
        .unwrap_or_default()
}

/// Parse a single markdown file into a FileEntry.
///
/// If `git_dates` is provided, `created_at` comes from git history while
/// `modified_at` uses the newer of the latest git touch and the current
/// filesystem modified time. Pass `None` to use filesystem dates only
/// (appropriate for non-git document roots).
pub fn parse_md_file(path: &Path, git_dates: Option<(u64, u64)>) -> Result<FileEntry, String> {
    let content = fs::read_to_string(path)
        .map_err(|e| format!("Failed to read {}: {}", path.display(), e))?;
    let filename = filename_from_path(path);

    let matter = Matter::<YAML>::new();
    let parsed = matter.parse(&content);
    let (frontmatter, mut relationships, properties) = extract_fm_and_rels(parsed.data, &content);

    let title = derive_markdown_title_from_content(&content, &filename);
    let has_h1 = crate::file_index::extract_h1_title(&content).is_some();
    let snippet = extract_snippet(&content);
    let word_count = count_body_words(&content);
    let outgoing_links = extract_outgoing_links(&parsed.content);
    let (fs_modified, fs_created, file_size) = read_file_metadata(path)?;
    let (modified_at, created_at) = resolve_entry_dates(fs_modified, fs_created, git_dates);
    let is_a = resolve_is_a(frontmatter.is_a.clone());
    let template = TypeTemplateSource {
        explicit_template: frontmatter
            .template
            .clone()
            .map(|value| value.into_scalar().unwrap_or_default()),
        is_a: is_a.as_deref(),
        title: &title,
        body: &parsed.content,
    }
    .resolve();

    insert_type_relationship(&mut relationships, is_a.as_deref());

    let belongs_to = preferred_relationship_refs(&relationships, "belongs_to", "Belongs to");
    let related_to = preferred_relationship_refs(&relationships, "related_to", "Related to");

    let entry = FileEntry {
        path: path.to_string_lossy().to_string(),
        filename,
        title,
        is_a,
        snippet,
        relationships,
        belongs_to,
        related_to,
        modified_at,
        created_at,
        file_size,
        template,
        word_count,
        outgoing_links,
        properties,
        has_h1,
        file_kind: "markdown".to_string(),
        ..FileEntry::default()
    };
    Ok(apply_markdown_frontmatter(entry, frontmatter))
}

/// Parse a non-markdown file into a minimal FileEntry.
/// Uses filename as title, except for `.yml` files where the YAML `name` field is used.
pub(crate) fn parse_non_md_file(
    path: &Path,
    git_dates: Option<(u64, u64)>,
) -> Result<FileEntry, String> {
    let filename = path
        .file_name()
        .map(|f| f.to_string_lossy().to_string())
        .unwrap_or_default();
    let (fs_modified, fs_created, file_size) = read_file_metadata(path)?;
    let (modified_at, created_at) = resolve_entry_dates(fs_modified, fs_created, git_dates);
    let file_kind = classify_file_kind(path);
    let title = extract_yml_name(path).unwrap_or_else(|| filename.clone());

    Ok(FileEntry {
        path: path.to_string_lossy().to_string(),
        filename: filename.clone(),
        title,
        file_kind,
        modified_at,
        created_at,
        file_size,
        ..FileEntry::default()
    })
}

/// For `.yml` files, try to extract the `name` field from the YAML content.
fn extract_yml_name(path: &Path) -> Option<String> {
    let ext = path.extension()?.to_str()?;
    if ext != "yml" && ext != "yaml" {
        return None;
    }
    let content = std::fs::read_to_string(path).ok()?;
    let mapping: serde_yaml::Value = serde_yaml::from_str(&content).ok()?;
    mapping.get("name")?.as_str().map(|s| s.to_string())
}

/// Re-read a single file from disk and return a fresh FileEntry.
/// Uses filesystem dates (no git lookup) since the file was likely just saved.
pub fn read_file_entry(path: &Path) -> Result<FileEntry, String> {
    if !path.exists() {
        return Err(format!("File does not exist: {}", path.display()));
    }
    if is_md_file(path) {
        parse_md_file(path, None)
    } else {
        parse_non_md_file(path, None)
    }
}

/// Directories hidden from user-facing document root scans.
const HIDDEN_DIRS: &[&str] = &[".git", ".ink", ".DS_Store"];
/// Keep type definitions in their dedicated sidebar section instead of the generic folder tree.
const FOLDER_TREE_EXCLUDED_DIRS: &[&str] = &["type"];

fn is_hidden_dir(name: &str) -> bool {
    name.starts_with('.') || HIDDEN_DIRS.contains(&name)
}

fn is_folder_tree_hidden_dir(name: &str) -> bool {
    is_hidden_dir(name) || FOLDER_TREE_EXCLUDED_DIRS.contains(&name)
}

pub(crate) fn is_md_file(path: &Path) -> bool {
    path.is_file() && path.extension().is_some_and(|ext| ext == "md")
}

/// Extensions recognized as editable text files (opened in raw editor).
const TEXT_EXTENSIONS: &[&str] = &[
    "yml",
    "yaml",
    "json",
    "txt",
    "toml",
    "csv",
    "xml",
    "html",
    "htm",
    "css",
    "scss",
    "less",
    "ts",
    "tsx",
    "js",
    "jsx",
    "py",
    "rs",
    "sh",
    "bash",
    "zsh",
    "fish",
    "rb",
    "go",
    "java",
    "kt",
    "c",
    "cpp",
    "h",
    "hpp",
    "swift",
    "lua",
    "sql",
    "graphql",
    "env",
    "ini",
    "cfg",
    "conf",
    "properties",
    "makefile",
    "dockerfile",
    "gitignore",
    "editorconfig",
    "mdx",
    "svelte",
    "vue",
    "astro",
    "tf",
    "hcl",
    "nix",
    "zig",
    "hs",
    "ml",
    "ex",
    "exs",
    "erl",
    "clj",
    "lisp",
    "el",
    "vim",
    "r",
    "jl",
    "ps1",
    "bat",
    "cmd",
];

/// Classify a file extension into "markdown", "text", or "binary".
pub(crate) fn classify_file_kind(path: &Path) -> String {
    let ext = match path.extension() {
        Some(e) => e.to_string_lossy().to_lowercase(),
        None => {
            // Files without extension: check if name itself is a known text file
            let name = path
                .file_name()
                .map(|n| n.to_string_lossy().to_lowercase())
                .unwrap_or_default();
            return if [
                "makefile",
                "dockerfile",
                "rakefile",
                "gemfile",
                "procfile",
                "brewfile",
                ".gitignore",
                ".gitattributes",
                ".editorconfig",
                ".env",
            ]
            .contains(&name.as_str())
            {
                "text".to_string()
            } else {
                "binary".to_string()
            };
        }
    };
    if ext == "md" || ext == "markdown" {
        "markdown".to_string()
    } else if TEXT_EXTENSIONS.contains(&ext.as_str()) {
        "text".to_string()
    } else {
        "binary".to_string()
    }
}

use crate::git::GitDates;
use std::collections::HashMap;

fn lookup_git_dates(
    path: &Path,
    document_root_path: &Path,
    git_dates: &HashMap<String, GitDates>,
) -> Option<(u64, u64)> {
    let rel = path_identity::document_relative_path_string(document_root_path, path).ok()?;
    git_dates.get(&rel).map(|d| (d.modified_at, d.created_at))
}

fn try_parse_file(
    path: &Path,
    document_root_path: &Path,
    git_dates: &HashMap<String, GitDates>,
    entries: &mut Vec<FileEntry>,
) {
    let dates = lookup_git_dates(path, document_root_path, git_dates);
    let result = if is_md_file(path) {
        parse_md_file(path, dates)
    } else {
        parse_non_md_file(path, dates)
    };
    match result {
        Ok(file_entry) => entries.push(file_entry),
        Err(e) => log::warn!("Skipping file: {e}"),
    }
}

/// Scan all files in the document root, including subdirectories.
/// Hidden directories (starting with `.`) are excluded.
fn scan_all_files(
    document_root_path: &Path,
    git_dates: &HashMap<String, GitDates>,
    entries: &mut Vec<FileEntry>,
) {
    let walker = WalkDir::new(document_root_path)
        .follow_links(true)
        .into_iter()
        .filter_entry(|e| {
            if e.file_type().is_dir() {
                let name = e.file_name().to_string_lossy();
                // Skip the document root root itself (depth 0) — we only filter subdirs
                if e.depth() == 0 {
                    return true;
                }
                return !is_hidden_dir(&name);
            }
            true
        });
    for entry in walker.filter_map(|e| e.ok()) {
        if entry.path().is_file() {
            // Skip hidden files (starting with '.') — e.g. .gitignore, .DS_Store
            let fname = entry.file_name().to_string_lossy();
            if fname.starts_with('.') {
                continue;
            }
            try_parse_file(entry.path(), document_root_path, git_dates, entries);
        }
    }
}

/// Scan a directory recursively for all files and return FileEntry for each.
/// Pass an empty map for `git_dates` to use filesystem dates only.
pub fn scan_document_files(
    document_root_path: &Path,
    git_dates: &HashMap<String, GitDates>,
) -> Result<Vec<FileEntry>, String> {
    if !document_root_path.exists() {
        return Err(format!(
            "Document root path does not exist: {}",
            document_root_path.display()
        ));
    }
    if !document_root_path.is_dir() {
        return Err(format!(
            "Document root path is not a directory: {}",
            document_root_path.display()
        ));
    }

    if let Err(err) = crate::filesystem::recover_pending_rename_transactions(document_root_path) {
        log::warn!(
            "Failed to recover pending rename transactions in {}: {}",
            document_root_path.display(),
            err
        );
    }

    let mut entries = Vec::new();
    scan_all_files(document_root_path, git_dates, &mut entries);

    entries.sort_by_key(|entry| std::cmp::Reverse(entry.modified_at));
    Ok(entries)
}

/// Build a tree of user-created folders under the selected document root.
pub fn scan_document_folders(document_root_path: &Path) -> Result<Vec<FolderNode>, String> {
    if !document_root_path.is_dir() {
        return Err(format!("Not a directory: {}", document_root_path.display()));
    }
    fn build_tree(dir: &Path, document_root: &Path) -> Vec<FolderNode> {
        let mut nodes: Vec<FolderNode> = Vec::new();
        let entries = match fs::read_dir(dir) {
            Ok(d) => d,
            Err(_) => return nodes,
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_dir() {
                continue;
            }
            let name = entry.file_name().to_string_lossy().to_string();
            if is_folder_tree_hidden_dir(&name) {
                continue;
            }
            let rel_path = path_identity::document_relative_path_string(document_root, &path)
                .unwrap_or_else(|_| {
                    path_identity::normalize_path_for_identity(&path.to_string_lossy())
                });
            let children = build_tree(&path, document_root);
            nodes.push(FolderNode {
                name,
                path: rel_path,
                children,
            });
        }
        nodes.sort_by_key(|node| node.name.to_lowercase());
        nodes
    }
    Ok(build_tree(document_root_path, document_root_path))
}

#[cfg(test)]
#[path = "document_files/frontmatter_regression_tests.rs"]
mod frontmatter_regression_tests;
#[cfg(test)]
#[path = "document_files/modified_dates_tests.rs"]
mod modified_dates_tests;
#[cfg(test)]
#[path = "document_files/relationship_key_tests.rs"]
mod relationship_key_tests;
#[cfg(test)]
#[path = "document_files/system_metadata_tests.rs"]
mod system_metadata_tests;
#[cfg(test)]
#[path = "document_files/mod_tests.rs"]
mod tests;
