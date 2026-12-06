mod git;
mod storage;
#[cfg(test)]
use git::run_git;
use git::{
    git_changed_files, git_head_hash, git_uncommitted_files, load_git_dates, resolve_git_workspace,
};
use storage::{load_cache, read_cache_fingerprint, remove_cache_file, write_cache};

use serde::{Deserialize, Serialize};
use std::fs;
use std::hash::{Hash, Hasher};
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use uuid::Uuid;

use crate::git::{GitDates, GitDocumentScope};
use std::collections::HashMap;
#[cfg(test)]
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};

use super::{is_md_file, parse_md_file, parse_non_md_file, scan_document_files, FileEntry};
use crate::filesystem::path_identity::{
    document_relative_path_string, normalize_path_for_identity, push_unique_relative_path,
    relative_path_key,
};

// --- document root Cache ---

/// Bump this when FileEntry fields change to force a full rescan.
/// v12: fix gray_matter YAML sanitization (unquoted colons / hash comments in list items)
/// v14: preserve scalar-array custom frontmatter properties in FileEntry
const CACHE_VERSION: u32 = 16;
const CACHE_WRITE_LOCK_STALE_SECS: u64 = 30;

#[cfg(test)]
static PANIC_ON_GIT_DATE_LOOKUP: AtomicBool = AtomicBool::new(false);
#[cfg(test)]
static GIT_WORKSPACE_RESOLUTION_COUNT: AtomicUsize = AtomicUsize::new(0);
#[cfg(test)]
static CACHE_WRITE_COUNT: AtomicUsize = AtomicUsize::new(0);

#[cfg(test)]
struct GitDateLookupPanicGuard;

#[cfg(test)]
impl Drop for GitDateLookupPanicGuard {
    fn drop(&mut self) {
        PANIC_ON_GIT_DATE_LOOKUP.store(false, Ordering::SeqCst);
    }
}

#[cfg(test)]
fn panic_on_git_date_lookup() -> GitDateLookupPanicGuard {
    PANIC_ON_GIT_DATE_LOOKUP.store(true, Ordering::SeqCst);
    GitDateLookupPanicGuard
}

#[derive(Clone, Debug, Serialize, Deserialize)]
struct DocumentIndexCache {
    #[serde(default = "default_cache_version")]
    version: u32,
    /// The document root path when the cache was written. Used to detect stale caches
    /// from a different machine or a moved document root directory.
    document_root_path: String,
    commit_hash: String,
    entries: Vec<FileEntry>,
}

#[derive(Clone, Debug, Eq, PartialEq)]
struct CacheFileFingerprint {
    byte_len: usize,
    content_hash: u64,
}

#[derive(Debug)]
struct LoadedCache {
    cache: DocumentIndexCache,
    fingerprint: CacheFileFingerprint,
}

#[derive(Debug)]
enum CacheLoadState {
    Missing,
    Loaded(LoadedCache),
    Invalid(String),
    Unreadable(String),
}

#[derive(Debug, Eq, PartialEq)]
enum CacheWriteOutcome {
    Replaced,
    SkippedConcurrentUpdate,
    SkippedActiveWriter,
}

struct CacheWriteLock {
    path: PathBuf,
}

impl Drop for CacheWriteLock {
    fn drop(&mut self) {
        if let Err(error) = fs::remove_file(&self.path) {
            if error.kind() != ErrorKind::NotFound {
                log::warn!(
                    "Failed to release cache write lock {}: {}",
                    self.path.display(),
                    error
                );
            }
        }
    }
}

fn default_cache_version() -> u32 {
    1
}

/// Compute a deterministic hex hash of the document root path for use as cache filename.
fn document_root_path_hash(document_root: &Path) -> String {
    let mut hasher = std::collections::hash_map::DefaultHasher::new();
    normalize_path_for_identity(&document_root.to_string_lossy()).hash(&mut hasher);
    format!("{:016x}", hasher.finish())
}

/// Return the cache directory. Override with `INK_CACHE_DIR` env var (for tests).
fn cache_dir() -> PathBuf {
    if let Ok(dir) = std::env::var("INK_CACHE_DIR") {
        return PathBuf::from(dir);
    }
    dirs::home_dir()
        .unwrap_or_else(|| PathBuf::from("~"))
        .join(".ink")
        .join("cache")
}

fn cache_path(document_root: &Path) -> PathBuf {
    cache_dir().join(format!("{}.json", document_root_path_hash(document_root)))
}

fn cache_lock_path(document_root: &Path) -> PathBuf {
    cache_path(document_root).with_extension("lock")
}

fn cache_temp_path(final_path: &Path) -> PathBuf {
    let file_name = final_path
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or("cache.json");
    final_path.with_file_name(format!("{file_name}.{}.tmp", Uuid::new_v4()))
}

/// Normalize an absolute path to a relative path for comparison with git output.
fn to_relative_path(abs_path: &str, document_root: &Path) -> String {
    document_relative_path_string(document_root, Path::new(abs_path))
        .unwrap_or_else(|_| normalize_path_for_identity(abs_path))
}

fn to_relative_path_key(abs_path: &str, document_root: &Path) -> String {
    relative_path_key(&to_relative_path(abs_path, document_root))
}

/// Parse files from a list of relative paths, skipping any that don't exist.
/// Dispatches to the appropriate parser based on file extension.
fn parse_files_at(
    document_root: &Path,
    rel_paths: &[String],
    git_dates: &HashMap<String, GitDates>,
) -> Vec<FileEntry> {
    rel_paths
        .iter()
        .filter_map(|rel| {
            let abs = document_root.join(rel);
            if abs.is_file() {
                let dates = git_dates
                    .get(rel.as_str())
                    .map(|d| (d.modified_at, d.created_at));
                if is_md_file(&abs) {
                    parse_md_file(&abs, dates).ok()
                } else {
                    parse_non_md_file(&abs, dates).ok()
                }
            } else {
                None
            }
        })
        .collect()
}

/// Remove entries for files that no longer exist on disk and deduplicate
/// by case-folded relative path (handles case-insensitive filesystems like macOS APFS).
/// Returns `true` if any entries were removed.
fn prune_stale_entries(document_root: &Path, entries: &mut Vec<FileEntry>) -> bool {
    let before = entries.len();
    // Remove entries whose files no longer exist on disk
    entries.retain(|e| std::path::Path::new(&e.path).is_file());
    // Deduplicate by case-folded relative path
    let mut seen = std::collections::HashSet::new();
    entries.retain(|e| {
        let rel = to_relative_path_key(&e.path, document_root);
        seen.insert(rel)
    });
    entries.len() != before
}

/// Sort entries by modified_at descending and write the cache.
fn finalize_and_cache(
    document_root: &Path,
    mut entries: Vec<FileEntry>,
    hash: String,
    expected_previous: Option<CacheFileFingerprint>,
) -> Vec<FileEntry> {
    prune_stale_entries(document_root, &mut entries);
    entries.sort_by_key(|entry| std::cmp::Reverse(entry.modified_at));
    let outcome = write_cache(
        document_root,
        &DocumentIndexCache {
            version: CACHE_VERSION,
            document_root_path: document_root.to_string_lossy().to_string(),
            commit_hash: hash,
            entries: entries.clone(),
        },
        expected_previous,
    );
    match outcome {
        Ok(CacheWriteOutcome::Replaced) => {}
        Ok(CacheWriteOutcome::SkippedConcurrentUpdate) => log::info!(
            "Skipped replacing cache {} because another scan refreshed it first",
            cache_path(document_root).display()
        ),
        Ok(CacheWriteOutcome::SkippedActiveWriter) => log::info!(
            "Skipped replacing cache {} because another writer is active",
            cache_path(document_root).display()
        ),
        Err(error) => log::warn!("{error}"),
    }
    entries
}

/// Handle same-commit cache hit: re-parse any uncommitted changes (new or modified files).
/// Always prunes stale entries even when git reports no changes, so that files
/// deleted outside git (e.g., via Finder) are removed from the cache on document root open.
fn update_same_commit(
    document_root: &Path,
    workspace: &GitDocumentScope,
    loaded_cache: LoadedCache,
) -> Vec<FileEntry> {
    let LoadedCache { cache, fingerprint } = loaded_cache;
    let changed = git_uncommitted_files(workspace);
    let mut entries = cache.entries;
    if !changed.is_empty() {
        let git_dates = load_git_dates(workspace);
        let changed_set: std::collections::HashSet<String> =
            changed.iter().map(|path| relative_path_key(path)).collect();
        entries.retain(|e| !changed_set.contains(&to_relative_path_key(&e.path, document_root)));
        entries.extend(parse_files_at(document_root, &changed, &git_dates));
    }
    let pruned = prune_stale_entries(document_root, &mut entries);
    if changed.is_empty() && !pruned {
        return entries;
    }
    finalize_and_cache(document_root, entries, cache.commit_hash, Some(fingerprint))
}

/// Handle different-commit cache: incremental update via git diff.
fn update_different_commit(
    document_root: &Path,
    workspace: &GitDocumentScope,
    loaded_cache: LoadedCache,
    current_hash: String,
    git_dates: &HashMap<String, GitDates>,
) -> Vec<FileEntry> {
    let LoadedCache { cache, fingerprint } = loaded_cache;
    let changed_files =
        git_changed_files(document_root, workspace, &cache.commit_hash, &current_hash);
    let changed_set: std::collections::HashSet<String> = changed_files
        .iter()
        .map(|path| relative_path_key(path))
        .collect();

    let mut entries: Vec<FileEntry> = cache
        .entries
        .into_iter()
        .filter(|e| !changed_set.contains(&to_relative_path_key(&e.path, document_root)))
        .collect();
    entries.extend(parse_files_at(document_root, &changed_files, git_dates));

    finalize_and_cache(document_root, entries, current_hash, Some(fingerprint))
}

fn cache_requires_full_rescan(cache: &DocumentIndexCache, document_root_path: &Path) -> bool {
    let current_document_root_str =
        normalize_path_for_identity(&document_root_path.to_string_lossy());
    cache.version != CACHE_VERSION
        || (!cache.document_root_path.is_empty()
            && normalize_path_for_identity(&cache.document_root_path) != current_document_root_str)
}

fn scan_and_cache_full(
    document_root_path: &Path,
    git_dates: &HashMap<String, GitDates>,
    current_hash: String,
    expected_previous: Option<CacheFileFingerprint>,
) -> Result<Vec<FileEntry>, String> {
    let entries = scan_document_files(document_root_path, git_dates)?;
    Ok(finalize_and_cache(
        document_root_path,
        entries,
        current_hash,
        expected_previous,
    ))
}

/// Delete the cache file for a document root, forcing a full rescan on the next
/// call to `scan_document_index_cached`. Used by the `refresh_document_index` command so that
/// explicit user-triggered reloads always read from the filesystem.
pub fn invalidate_cache(document_root_path: &Path) {
    let path = cache_path(document_root_path);
    remove_cache_file(&path, "cache file");
}

/// Read a structurally valid cache without consulting Git or touching document root files.
/// The caller must reconcile this potentially stale snapshot in the background.
pub fn read_document_index_snapshot(
    document_root_path: &Path,
) -> Result<Option<Vec<FileEntry>>, String> {
    match load_cache(document_root_path) {
        CacheLoadState::Loaded(loaded) => {
            if cache_requires_full_rescan(&loaded.cache, document_root_path) {
                return Ok(None);
            }
            Ok(Some(loaded.cache.entries))
        }
        CacheLoadState::Missing => Ok(None),
        CacheLoadState::Invalid(error) | CacheLoadState::Unreadable(error) => {
            log::warn!("{error}");
            Ok(None)
        }
    }
}

fn scan_and_cache_without_git(document_root_path: &Path) -> Result<Vec<FileEntry>, String> {
    let previous =
        read_cache_fingerprint(&cache_path(document_root_path)).unwrap_or_else(|error| {
            log::warn!("{error}");
            None
        });
    scan_and_cache_full(document_root_path, &HashMap::new(), String::new(), previous)
}

/// Scan document root with incremental caching via git.
/// Falls back to full scan if cache is missing/corrupt or git is unavailable.
pub fn scan_document_index_cached(root: &Path) -> Result<Vec<FileEntry>, String> {
    if !root.exists() || !root.is_dir() {
        return Err(format!(
            "Document root path does not exist or is not a directory: {}",
            root.display()
        ));
    }

    let Some(workspace) = resolve_git_workspace(root) else {
        return scan_and_cache_without_git(root);
    };
    let Some(current_hash) = git_head_hash(&workspace) else {
        return scan_and_cache_without_git(root);
    };

    match load_cache(root) {
        CacheLoadState::Missing => {}
        CacheLoadState::Unreadable(error) => log::warn!("{error}"),
        CacheLoadState::Invalid(error) => {
            log::warn!("{error}");
            remove_cache_file(&cache_path(root), "invalid cache file");
        }
        CacheLoadState::Loaded(loaded_cache) => {
            if cache_requires_full_rescan(&loaded_cache.cache, root)
                || loaded_cache.cache.commit_hash.is_empty()
            {
                let git_dates = load_git_dates(&workspace);
                return scan_and_cache_full(
                    root,
                    &git_dates,
                    current_hash,
                    Some(loaded_cache.fingerprint),
                );
            }
            return if loaded_cache.cache.commit_hash == current_hash {
                Ok(update_same_commit(root, &workspace, loaded_cache))
            } else {
                let git_dates = load_git_dates(&workspace);
                Ok(update_different_commit(
                    root,
                    &workspace,
                    loaded_cache,
                    current_hash,
                    &git_dates,
                ))
            };
        }
    }

    // No cache — full scan and write cache
    let git_dates = load_git_dates(&workspace);
    scan_and_cache_full(root, &git_dates, current_hash, None)
}

/// Rebuild a document root from disk while keeping the previous snapshot readable until
/// the replacement is complete. This makes explicit reloads crash-safe: an app
/// exit during the scan cannot leave the next startup without a usable cache.
pub fn refresh_document_index_cache(document_root_path: &Path) -> Result<Vec<FileEntry>, String> {
    if !document_root_path.is_dir() {
        return Err(format!(
            "Document root path does not exist or is not a directory: {}",
            document_root_path.display()
        ));
    }

    // Fingerprint the bytes directly so even an invalid cache can be replaced
    // transactionally. Parsing it first would lose the expected fingerprint
    // and make `write_cache` treat the same corrupt file as a concurrent write.
    let expected_previous = read_cache_fingerprint(&cache_path(document_root_path))?;
    let Some(workspace) = resolve_git_workspace(document_root_path) else {
        return scan_and_cache_without_git(document_root_path);
    };
    let Some(current_hash) = git_head_hash(&workspace) else {
        return scan_and_cache_without_git(document_root_path);
    };
    let git_dates = load_git_dates(&workspace);
    scan_and_cache_full(
        document_root_path,
        &git_dates,
        current_hash,
        expected_previous,
    )
}

#[cfg(test)]
mod tests;
