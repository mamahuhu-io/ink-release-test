use super::{
    cache_lock_path, cache_path, cache_temp_path, CacheFileFingerprint, CacheLoadState,
    CacheWriteLock, CacheWriteOutcome, DocumentIndexCache, LoadedCache,
    CACHE_WRITE_LOCK_STALE_SECS,
};
#[cfg(test)]
use super::{Ordering, CACHE_WRITE_COUNT};
use std::fs::{self, OpenOptions};
use std::hash::{Hash, Hasher};
use std::io::{ErrorKind, Write};
use std::path::Path;
use std::time::Duration;

fn cache_fingerprint(bytes: &[u8]) -> CacheFileFingerprint {
    let mut hasher = std::collections::hash_map::DefaultHasher::new();
    bytes.hash(&mut hasher);
    CacheFileFingerprint {
        byte_len: bytes.len(),
        content_hash: hasher.finish(),
    }
}

fn read_cache_bytes(path: &Path) -> Result<Option<Vec<u8>>, String> {
    match fs::read(path) {
        Ok(bytes) => Ok(Some(bytes)),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
        Err(error) => Err(format!(
            "Failed to read cache {}: {}",
            path.display(),
            error
        )),
    }
}

pub(super) fn read_cache_fingerprint(path: &Path) -> Result<Option<CacheFileFingerprint>, String> {
    Ok(read_cache_bytes(path)?.map(|bytes| cache_fingerprint(&bytes)))
}

pub(super) fn load_cache(document_root: &Path) -> CacheLoadState {
    let path = cache_path(document_root);
    let Some(bytes) = (match read_cache_bytes(&path) {
        Ok(bytes) => bytes,
        Err(error) => return CacheLoadState::Unreadable(error),
    }) else {
        return CacheLoadState::Missing;
    };

    let fingerprint = cache_fingerprint(&bytes);
    match serde_json::from_slice(&bytes) {
        Ok(cache) => CacheLoadState::Loaded(LoadedCache { cache, fingerprint }),
        Err(error) => CacheLoadState::Invalid(format!(
            "Failed to parse cache {}: {}",
            path.display(),
            error
        )),
    }
}

fn lock_is_stale(lock_path: &Path) -> bool {
    fs::metadata(lock_path)
        .ok()
        .and_then(|metadata| metadata.modified().ok())
        .and_then(|modified| modified.elapsed().ok())
        .map(|elapsed| elapsed > Duration::from_secs(CACHE_WRITE_LOCK_STALE_SECS))
        .unwrap_or(false)
}

fn ensure_cache_parent_dir(path: &Path) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|error| {
            format!(
                "Failed to create cache directory {}: {}",
                parent.display(),
                error
            )
        })?;
    }
    Ok(())
}

fn initialize_cache_write_lock(
    mut file: fs::File,
    lock_path: &Path,
) -> Result<CacheWriteLock, String> {
    let pid = std::process::id().to_string();
    if let Err(error) = file.write_all(pid.as_bytes()).and_then(|_| file.sync_all()) {
        let _ = fs::remove_file(lock_path);
        return Err(format!(
            "Failed to initialize cache write lock {}: {}",
            lock_path.display(),
            error
        ));
    }
    Ok(CacheWriteLock {
        path: lock_path.to_path_buf(),
    })
}

fn try_create_cache_write_lock(lock_path: &Path) -> Result<Option<CacheWriteLock>, String> {
    match OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(lock_path)
    {
        Ok(file) => initialize_cache_write_lock(file, lock_path).map(Some),
        Err(error) if error.kind() == ErrorKind::AlreadyExists => Ok(None),
        Err(error) => Err(format!(
            "Failed to acquire cache write lock {}: {}",
            lock_path.display(),
            error
        )),
    }
}

fn remove_stale_cache_write_lock(lock_path: &Path) -> Result<bool, String> {
    if !lock_is_stale(lock_path) {
        return Ok(false);
    }

    log::warn!("Removing stale cache write lock {}", lock_path.display());
    match fs::remove_file(lock_path) {
        Ok(()) => Ok(true),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(true),
        Err(error) => Err(format!(
            "Failed to remove stale cache write lock {}: {}",
            lock_path.display(),
            error
        )),
    }
}

fn acquire_cache_write_lock(lock_path: &Path) -> Result<Option<CacheWriteLock>, String> {
    ensure_cache_parent_dir(lock_path)?;
    if let Some(lock) = try_create_cache_write_lock(lock_path)? {
        return Ok(Some(lock));
    }
    if !remove_stale_cache_write_lock(lock_path)? {
        return Ok(None);
    }
    try_create_cache_write_lock(lock_path)
}

pub(super) fn remove_cache_file(path: &Path, reason: &str) {
    if let Err(error) = fs::remove_file(path) {
        if error.kind() != ErrorKind::NotFound {
            log::warn!("Failed to remove {reason} {}: {}", path.display(), error);
        }
    }
}

#[cfg(unix)]
fn sync_parent_directory(path: &Path) -> Result<(), String> {
    let Some(parent) = path.parent() else {
        return Ok(());
    };
    fs::File::open(parent)
        .and_then(|dir| dir.sync_all())
        .map_err(|error| {
            format!(
                "Failed to sync cache directory {}: {}",
                parent.display(),
                error
            )
        })
}

#[cfg(not(unix))]
fn sync_parent_directory(_path: &Path) -> Result<(), String> {
    Ok(())
}

/// Replace the cache file using a temp file + rename, but only if the on-disk
/// cache still matches the version we loaded earlier.
pub(super) fn write_cache(
    document_root: &Path,
    cache: &DocumentIndexCache,
    expected_previous: Option<CacheFileFingerprint>,
) -> Result<CacheWriteOutcome, String> {
    #[cfg(test)]
    CACHE_WRITE_COUNT.fetch_add(1, Ordering::SeqCst);

    let final_path = cache_path(document_root);
    let lock_path = cache_lock_path(document_root);
    let Some(_lock) = acquire_cache_write_lock(&lock_path)? else {
        return Ok(CacheWriteOutcome::SkippedActiveWriter);
    };

    let current_fingerprint = read_cache_fingerprint(&final_path)?;
    let still_matches_loaded_state = match expected_previous.as_ref() {
        Some(expected) => current_fingerprint.as_ref() == Some(expected),
        None => current_fingerprint.is_none(),
    };
    if !still_matches_loaded_state {
        return Ok(CacheWriteOutcome::SkippedConcurrentUpdate);
    }

    replace_cache_file(cache, &final_path)
}

fn replace_cache_file(
    cache: &DocumentIndexCache,
    final_path: &Path,
) -> Result<CacheWriteOutcome, String> {
    ensure_cache_parent_dir(final_path)?;

    let data = serde_json::to_vec(cache).map_err(|error| {
        format!(
            "Failed to serialize cache {}: {}",
            final_path.display(),
            error
        )
    })?;
    let tmp_path = cache_temp_path(final_path);
    let mut tmp_file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&tmp_path)
        .map_err(|error| {
            format!(
                "Failed to create temp cache file {}: {}",
                tmp_path.display(),
                error
            )
        })?;

    if let Err(error) = tmp_file.write_all(&data).and_then(|_| tmp_file.sync_all()) {
        remove_cache_file(&tmp_path, "temp cache file");
        return Err(format!(
            "Failed to flush temp cache file {}: {}",
            tmp_path.display(),
            error
        ));
    }
    drop(tmp_file);

    if let Err(error) = fs::rename(&tmp_path, final_path) {
        remove_cache_file(&tmp_path, "temp cache file");
        return Err(format!(
            "Failed to replace cache {}: {}",
            final_path.display(),
            error
        ));
    }

    if let Err(error) = sync_parent_directory(final_path) {
        log::warn!("{error}");
    }

    Ok(CacheWriteOutcome::Replaced)
}
