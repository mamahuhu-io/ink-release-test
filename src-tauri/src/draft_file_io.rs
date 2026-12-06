//! Complete-byte publication; failed or stale replacements retain the original.
use std::fs;
use std::io::{Read, Write};
use std::path::Path;

const LIMIT: u64 = 8 * 1024 * 1024;

pub(crate) fn read(path: &Path) -> Result<Vec<u8>, String> {
    safe_parent(path)?;
    let metadata = fs::symlink_metadata(path).map_err(|e| e.to_string())?;
    if !metadata.is_file() || metadata.file_type().is_symlink() {
        return Err("DRAFT_UNSAFE_FILE".into());
    }
    let mut bytes = Vec::new();
    fs::File::open(path)
        .map_err(|e| e.to_string())?
        .take(LIMIT + 1)
        .read_to_end(&mut bytes)
        .map_err(|e| e.to_string())?;
    if bytes.len() as u64 > LIMIT {
        return Err("DRAFT_SIZE_LIMIT".into());
    }
    Ok(bytes)
}

pub(crate) fn optional(path: &Path) -> Result<Option<Vec<u8>>, String> {
    match fs::symlink_metadata(path) {
        Ok(_) => read(path).map(Some),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

pub(crate) fn write_private(path: &Path, content: &[u8]) -> Result<(), String> {
    staged(path, content)?
        .persist(path)
        .map_err(|e| e.to_string())?;
    sync_parent(path)
}

#[cfg(unix)]
fn sync_parent(path: &Path) -> Result<(), String> {
    fs::File::open(path.parent().ok_or("DRAFT_INVALID_PARENT")?)
        .and_then(|parent| parent.sync_all())
        .map_err(|e| e.to_string())
}
#[cfg(not(unix))]
fn sync_parent(_path: &Path) -> Result<(), String> {
    Ok(())
}

pub(crate) fn safe_parent(path: &Path) -> Result<(), String> {
    for parent in path.parent().ok_or("DRAFT_INVALID_PARENT")?.ancestors() {
        let metadata = fs::symlink_metadata(parent).map_err(|e| e.to_string())?;
        if !metadata.is_dir() || metadata.file_type().is_symlink() {
            return Err("DRAFT_UNSAFE_DIRECTORY".into());
        }
    }
    Ok(())
}

fn staged(path: &Path, content: &[u8]) -> Result<tempfile::NamedTempFile, String> {
    if content.len() as u64 > LIMIT {
        return Err("DRAFT_SIZE_LIMIT".into());
    }
    safe_parent(path)?;
    let parent = path.parent().ok_or("DRAFT_INVALID_PARENT")?;
    let mut temporary = tempfile::NamedTempFile::new_in(parent).map_err(|e| e.to_string())?;
    temporary.write_all(content).map_err(|e| e.to_string())?;
    temporary.as_file().sync_all().map_err(|e| e.to_string())?;
    Ok(temporary)
}

pub(crate) fn publish(path: &Path, expected: Option<&[u8]>, content: &[u8]) -> Result<(), String> {
    let temporary = staged(path, content)?;
    match expected {
        None => temporary
            .persist_noclobber(path)
            .map(|_| ())
            .map_err(|e| e.to_string()),
        Some(original) => replace(path, original, temporary),
    }?;
    sync_parent(path)
}

fn writable(path: &Path) -> Result<(), String> {
    if fs::metadata(path)
        .map_err(|e| e.to_string())?
        .permissions()
        .readonly()
    {
        return Err("DRAFT_FILE_READ_ONLY".into());
    }
    Ok(())
}

fn replace(path: &Path, original: &[u8], temporary: tempfile::NamedTempFile) -> Result<(), String> {
    if read(path)? != original {
        return Err("DRAFT_FILE_CHANGED".into());
    }
    writable(path)?;
    let backup = backup_directory(path)?;
    let previous = backup.path().join("original");
    fs::rename(path, &previous).map_err(|e| e.to_string())?;
    let result = complete_replacement(path, &previous, original, temporary);
    if let Err(error) = result {
        if fs::hard_link(&previous, path).is_err() {
            return Err(format!(
                "{error}; DRAFT_ORIGINAL_RETAINED_AT:{}",
                backup.keep().display()
            ));
        }
        return Err(error);
    }
    Ok(())
}

fn backup_directory(path: &Path) -> Result<tempfile::TempDir, String> {
    tempfile::Builder::new()
        .prefix(".ink-replace-")
        .tempdir_in(path.parent().ok_or("DRAFT_INVALID_PARENT")?)
        .map_err(|e| e.to_string())
}

fn complete_replacement(
    path: &Path,
    previous: &Path,
    expected: &[u8],
    temporary: tempfile::NamedTempFile,
) -> Result<(), String> {
    if read(previous)? != expected {
        return Err("DRAFT_FILE_CHANGED".into());
    }
    temporary
        .persist_noclobber(path)
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn failed_publication_keeps_the_moved_original_and_existing_destination() {
        let root = tempfile::tempdir().unwrap();
        let root = root.path().canonicalize().unwrap();
        let target = root.join("note.md");
        let previous = root.join("original.md");
        fs::write(&previous, b"original").unwrap();
        fs::write(&target, b"external").unwrap();
        let temporary = staged(&target, b"new").unwrap();
        assert!(complete_replacement(&target, &previous, b"original", temporary).is_err());
        assert_eq!(read(&target).unwrap(), b"external");
        assert_eq!(read(&previous).unwrap(), b"original");
        let temporary = staged(&target, b"new").unwrap();
        assert!(complete_replacement(&target, &previous, b"changed", temporary).is_err());
    }
    #[cfg(unix)]
    #[test]
    fn refuses_symbolic_links_readonly_and_oversized_files() {
        let root = tempfile::tempdir().unwrap();
        let root = root.path().canonicalize().unwrap();
        let target = root.join("note.md");
        fs::write(&target, b"original").unwrap();
        let link = root.join("link.md");
        std::os::unix::fs::symlink(&target, &link).unwrap();
        assert!(read(&link).is_err());
        assert!(publish(&link, Some(b"original"), b"new").is_err());
        let mut permissions = fs::metadata(&target).unwrap().permissions();
        permissions.set_readonly(true);
        fs::set_permissions(&target, permissions).unwrap();
        assert!(publish(&target, Some(b"original"), b"new").is_err());
        assert_eq!(read(&target).unwrap(), b"original");
        let large = root.join("large.md");
        fs::File::create(&large)
            .unwrap()
            .set_len(LIMIT + 1)
            .unwrap();
        assert!(read(&large).is_err());
        assert!(publish(&root.join("new.md"), None, &vec![0; LIMIT as usize + 1]).is_err());
        assert_eq!(optional(&root.join("absent.md")).unwrap(), None);
    }
    #[test]
    fn new_documents_never_truncate_an_existing_target() {
        let root = tempfile::tempdir().unwrap();
        let path = root.path().canonicalize().unwrap().join("note.md");
        std::fs::write(&path, "original").unwrap();
        assert!(publish(&path, None, b"new").is_err());
        assert_eq!(std::fs::read(&path).unwrap(), b"original");
    }
    #[test]
    fn rejects_changes_since_confirmation() {
        let root = tempfile::tempdir().unwrap();
        let path = root.path().canonicalize().unwrap().join("note.md");
        std::fs::write(&path, "external edit").unwrap();
        assert!(publish(&path, Some(b"confirmed"), b"new").is_err());
        assert_eq!(std::fs::read(&path).unwrap(), b"external edit");
    }
    #[test]
    fn creates_and_replaces_complete_source_bytes() {
        let root = tempfile::tempdir().unwrap();
        let path = root.path().canonicalize().unwrap().join("note.md");
        publish(&path, None, b"first").unwrap();
        publish(&path, Some(b"first"), b"second").unwrap();
        assert_eq!(std::fs::read(&path).unwrap(), b"second");
    }
}
