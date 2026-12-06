use std::fs;
use std::path::{Path, PathBuf};
use std::thread;
use std::time::Duration;

#[path = "document_location_owner.rs"]
mod owner;

pub(crate) fn process_exited(pid: u32) -> bool {
    pid > 0 && owner::process_exited(pid)
}

pub(super) struct LocationLock {
    path: PathBuf,
    owner: String,
}

fn recover_exited_owner(path: &Path) {
    let Ok(entries) = fs::read_dir(path) else {
        return;
    };
    let entries: Vec<_> = entries.collect();
    if entries.len() > 1 {
        return;
    }
    if let Some(entry) = entries.first() {
        let Ok(entry) = entry else { return };
        if !owner::exited(&entry.file_name().to_string_lossy()) {
            return;
        }
        if fs::remove_file(entry.path()).is_err() {
            return;
        }
    }
    // Empty removal cannot delete a newly published owner directory.
    let _ = fs::remove_dir(path);
}

fn publish(staged: &Path, path: &Path) -> Result<bool, String> {
    match fs::rename(staged, path) {
        Ok(()) => Ok(true),
        Err(_) if path.is_dir() => Ok(false),
        Err(error) => Err(format!("Cannot lock document locations: {error}")),
    }
}

impl LocationLock {
    pub(super) fn acquire(locations_path: &Path) -> Result<Self, String> {
        let parent = locations_path
            .parent()
            .ok_or("Document locations need a parent directory")?;
        let staged = tempfile::Builder::new()
            .prefix(".document-lock-")
            .tempdir_in(parent)
            .map_err(|error| format!("Cannot stage document location lock: {error}"))?;
        let owner = format!("owner-{}-{}", std::process::id(), uuid::Uuid::new_v4());
        fs::write(staged.path().join(&owner), "")
            .map_err(|error| format!("Cannot identify document location writer: {error}"))?;
        let mut name = locations_path.as_os_str().to_os_string();
        name.push(".lock");
        let path = PathBuf::from(name);
        for _ in 0..40 {
            if publish(staged.path(), &path)? {
                return Ok(Self { path, owner });
            }
            recover_exited_owner(&path);
            thread::sleep(Duration::from_millis(25));
        }
        Err("DOCUMENT_LOCATIONS_BUSY".into())
    }
}

impl Drop for LocationLock {
    fn drop(&mut self) {
        if let Err(error) = fs::remove_file(self.path.join(&self.owner)) {
            log::warn!("Cannot release document locations owner: {error}");
            return;
        }
        let _ = fs::remove_dir(&self.path);
    }
}
