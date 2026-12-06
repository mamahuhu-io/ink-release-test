use super::RenameTransaction;
use std::fs;
use std::path::{Component, Path, PathBuf};

const INVALID_PATH: &str = "Rename recovery paths must remain inside the opened document directory";

pub(super) fn transaction_directory(root: &Path, directory: &Path) -> Result<PathBuf, String> {
    let metadata = fs::symlink_metadata(directory).map_err(|error| error.to_string())?;
    let root = root.canonicalize().map_err(|error| error.to_string())?;
    let canonical = directory
        .canonicalize()
        .map_err(|error| error.to_string())?;
    if !metadata.is_dir() || canonical != root.join(".ink-rename-txn") {
        return Err(INVALID_PATH.into());
    }
    Ok(canonical)
}

pub(super) fn is_manifest_file(path: &Path) -> Result<bool, String> {
    let metadata = fs::symlink_metadata(path).map_err(|error| error.to_string())?;
    if metadata.file_type().is_symlink() {
        return Err(INVALID_PATH.into());
    }
    Ok(metadata.is_file())
}

pub(super) fn resolve_transaction(
    root: &Path,
    directory: &Path,
    transaction: RenameTransaction,
) -> Result<RenameTransaction, String> {
    let root = root.canonicalize().map_err(|error| error.to_string())?;
    let old = canonical_destination(Path::new(&transaction.old_path))?;
    let new = canonical_destination(Path::new(&transaction.new_path))?;
    let backup = canonical_destination(Path::new(&transaction.backup_path))?;
    if !is_document_path(&root, &old)
        || !is_document_path(&root, &new)
        || !is_backup_path(directory, &backup)
    {
        return Err(INVALID_PATH.into());
    }
    Ok(RenameTransaction {
        old_path: old.to_string_lossy().into_owned(),
        new_path: new.to_string_lossy().into_owned(),
        backup_path: backup.to_string_lossy().into_owned(),
    })
}

fn is_backup_path(directory: &Path, path: &Path) -> bool {
    path.parent() == Some(directory) && path.extension().is_some_and(|extension| extension == "bak")
}

fn is_absolute_without_traversal(path: &Path) -> bool {
    path.is_absolute() && !path.components().any(|part| part == Component::ParentDir)
}

fn is_document_path(root: &Path, path: &Path) -> bool {
    path != root && path.starts_with(root)
}

fn canonical_destination(path: &Path) -> Result<PathBuf, String> {
    if !is_absolute_without_traversal(path) {
        return Err(INVALID_PATH.into());
    }
    let mut existing = path.to_path_buf();
    let mut missing = Vec::new();
    loop {
        match existing.canonicalize() {
            Ok(mut canonical) => {
                for component in missing.iter().rev() {
                    canonical.push(component);
                }
                return Ok(canonical);
            }
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
                if fs::symlink_metadata(&existing).is_ok() {
                    return Err(INVALID_PATH.into());
                }
                missing.push(existing.file_name().ok_or(INVALID_PATH)?.to_os_string());
                if !existing.pop() {
                    return Err(INVALID_PATH.into());
                }
            }
            Err(error) => return Err(error.to_string()),
        }
    }
}
