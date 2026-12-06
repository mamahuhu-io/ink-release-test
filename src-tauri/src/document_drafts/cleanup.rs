//! Collection is limited to private, tombstoned draft data; the marker is retained.
use super::storage::directory;
use std::{fs, path::Path};

pub(super) fn collect(draft: &Path) -> Result<(), String> {
    directory(draft)?;
    for entry in fs::read_dir(draft).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let name = entry.file_name();
        if name == "state.json" {
            continue;
        }
        remove_owned(&entry.path())?;
    }
    Ok(())
}
fn remove_owned(path: &Path) -> Result<(), String> {
    let metadata = fs::symlink_metadata(path).map_err(|e| e.to_string())?;
    if metadata.file_type().is_symlink() {
        return Err("DRAFT_UNSAFE_FILE".into());
    }
    if metadata.is_file() {
        return fs::remove_file(path).map_err(|e| e.to_string());
    }
    directory(path)?;
    remove_children(path)?;
    fs::remove_dir(path).map_err(|e| e.to_string())
}
fn remove_children(path: &Path) -> Result<(), String> {
    for entry in fs::read_dir(path).map_err(|e| e.to_string())? {
        remove_owned(&entry.map_err(|e| e.to_string())?.path())?;
    }
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn keeps_the_durable_marker_while_collecting_only_private_files() {
        let root = tempfile::tempdir().unwrap();
        let root = root.path().canonicalize().unwrap();
        fs::write(root.join("state.json"), b"discarded").unwrap();
        fs::create_dir(root.join("attachments")).unwrap();
        fs::write(root.join("attachments/p.png"), b"image").unwrap();
        collect(&root).unwrap();
        assert_eq!(fs::read(root.join("state.json")).unwrap(), b"discarded");
        assert_eq!(fs::read_dir(&root).unwrap().count(), 1);
    }
    #[cfg(unix)]
    #[test]
    fn symlink_targets_are_never_traversed_or_deleted() {
        let root = tempfile::tempdir().unwrap();
        let external = tempfile::tempdir().unwrap();
        fs::write(external.path().join("user.md"), b"user").unwrap();
        std::os::unix::fs::symlink(external.path(), root.path().join("attachments")).unwrap();
        assert!(collect(&root.path().canonicalize().unwrap()).is_err());
        assert_eq!(fs::read(external.path().join("user.md")).unwrap(), b"user");
    }
}
