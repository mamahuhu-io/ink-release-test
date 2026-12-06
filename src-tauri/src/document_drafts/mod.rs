//! Pathless draft storage. No renderer IPC or user-folder authority is exposed here.
mod cleanup;
mod storage;
mod types;
pub use types::{DraftContent, DraftLease, DraftOwner, DraftSnapshot};

use crate::document_location_lock::LocationLock;
use std::fs;
use std::path::{Path, PathBuf};
use storage::{
    active, directory, ensure_directory, load_snapshot, load_state, publish_revision, valid_id,
    write_json,
};
use types::{DraftState, DraftStatus, FORMAT_VERSION, MAX_REVISION};

pub struct DraftStore {
    root: PathBuf,
}

impl DraftStore {
    /// app_data must be the existing native-resolved application directory, not renderer input.
    pub fn open(app_data: &Path) -> Result<Self, String> {
        directory(app_data)?;
        let app_data = fs::canonicalize(app_data).map_err(|error| error.to_string())?;
        let drafts = app_data.join("document-drafts");
        ensure_directory(&drafts)?;
        storage::supported_namespace(&drafts)?;
        let root = drafts.join("v1");
        ensure_directory(&root)?;
        Ok(Self { root })
    }

    pub fn create(&self, window: &str) -> Result<(DraftLease, DraftSnapshot), String> {
        let owner = new_owner(window)?;
        let _lock = self.lock()?;
        let id = uuid::Uuid::new_v4().to_string();
        let draft = self.root.join(&id);
        fs::create_dir(&draft).map_err(|error| error.to_string())?;
        fs::create_dir(draft.join("revisions")).map_err(|error| error.to_string())?;
        let source = DraftContent::default();
        let generation = publish_revision(&draft, &id, 0, &source)?;
        let state = DraftState {
            version: FORMAT_VERSION,
            id: id.clone(),
            revision: 0,
            generation,
            status: DraftStatus::Active,
            owner: Some(owner.clone()),
        };
        write_json(&draft.join("state.json"), &state)?;
        let snapshot = load_snapshot(&draft, &state)?;
        Ok((DraftLease { id, owner }, snapshot))
    }

    pub fn load(&self, id: &str) -> Result<DraftSnapshot, String> {
        valid_id(id)?;
        let _lock = self.lock()?;
        let draft = self.root.join(id);
        load_snapshot(&draft, &load_state(&draft, id)?)
    }

    pub fn load_owned(&self, lease: &DraftLease) -> Result<DraftSnapshot, String> {
        let _lock = self.lock()?;
        let (draft, state) = self.owned(lease)?;
        load_snapshot(&draft, &state)
    }

    pub(crate) fn transaction<T>(
        &self,
        lease: &DraftLease,
        action: impl FnOnce(&Path, DraftSnapshot) -> Result<T, String>,
    ) -> Result<T, String> {
        let _lock = self.lock()?;
        let (draft, state) = self.owned(lease)?;
        action(&draft, load_snapshot(&draft, &state)?)
    }

    pub(crate) fn archive<T>(
        &self,
        id: &str,
        action: impl FnOnce(&Path) -> Result<T, String>,
    ) -> Result<T, String> {
        valid_id(id)?;
        let _lock = self.lock()?;
        let draft = self.root.join(id);
        let state = load_state(&draft, id)?;
        if state.status != DraftStatus::Discarded {
            return Err("DRAFT_NOT_BOUND".into());
        }
        action(&draft)
    }

    pub(crate) fn archives<T>(
        &self,
        action: impl Fn(&Path) -> Result<T, String>,
    ) -> Result<Vec<T>, String> {
        let _lock = self.lock()?;
        let mut results = Vec::new();
        for entry in fs::read_dir(&self.root).map_err(|e| e.to_string())? {
            if let Some(path) = self.retired_path(entry.map_err(|e| e.to_string())?.path())? {
                results.push(action(&path)?);
            }
        }
        Ok(results)
    }
    fn retired_path(&self, path: PathBuf) -> Result<Option<PathBuf>, String> {
        let name = path
            .file_name()
            .and_then(|n| n.to_str())
            .ok_or("DRAFT_INVALID_ID")?;
        if name == "store.lock" || name.starts_with(".document-lock-") {
            return Ok(None);
        }
        valid_id(name)?;
        let state = load_state(&path, name)?;
        Ok((state.status == DraftStatus::Discarded).then_some(path))
    }
    pub(crate) fn collect_saved(
        &self,
        id: &str,
        verify: impl FnOnce(&Path) -> Result<(), String>,
    ) -> Result<(), String> {
        self.archive(id, |draft| {
            verify(draft)?;
            cleanup::collect(draft)
        })
    }

    pub(crate) fn retire_saved(
        &self,
        lease: &DraftLease,
        expected: u64,
        verify: impl FnOnce() -> Result<(), String>,
    ) -> Result<(), String> {
        let _lock = self.lock()?;
        let (draft, mut state) = self.owned(lease)?;
        if state.revision != expected {
            return Err("DRAFT_REVISION_CONFLICT".into());
        }
        verify()?;
        state.status = DraftStatus::Discarded;
        state.owner = None;
        write_json(&draft.join("state.json"), &state)
    }

    pub fn prune(&self, lease: &DraftLease) -> Result<(), String> {
        let _lock = self.lock()?;
        let (draft, state) = self.owned(lease)?;
        storage::prune_revisions(&draft, &state)
    }

    pub fn list(&self) -> Result<Vec<DraftSnapshot>, String> {
        let _lock = self.lock()?;
        let mut snapshots = Vec::new();
        let entries = fs::read_dir(&self.root).map_err(|error| error.to_string())?;
        for entry in entries {
            if let Some(snapshot) = self.active_entry(entry)? {
                snapshots.push(snapshot);
            }
        }
        snapshots.sort_by(|left, right| left.id.cmp(&right.id));
        Ok(snapshots)
    }

    fn active_entry(
        &self,
        entry: std::io::Result<fs::DirEntry>,
    ) -> Result<Option<DraftSnapshot>, String> {
        let entry = entry.map_err(|error| error.to_string())?;
        let name = entry
            .file_name()
            .into_string()
            .map_err(|_| "DRAFT_INVALID_ID")?;
        if name == "store.lock" || name.starts_with(".document-lock-") {
            return Ok(None);
        }
        self.active_snapshot(&name)
    }

    pub fn write(
        &self,
        lease: &DraftLease,
        expected: u64,
        source: DraftContent,
    ) -> Result<DraftSnapshot, String> {
        let _lock = self.lock()?;
        let (draft, mut state) = self.owned(lease)?;
        if expected != state.revision || expected >= MAX_REVISION {
            return Err("DRAFT_REVISION_CONFLICT".into());
        }
        let revision = expected + 1;
        state.generation = publish_revision(&draft, &lease.id, revision, &source)?;
        state.revision = revision;
        write_json(&draft.join("state.json"), &state)?;
        load_snapshot(&draft, &state)
    }

    /// Native caller must verify window/process liveness; uncertainty must count as live.
    pub fn claim(
        &self,
        id: &str,
        window: &str,
        is_live: impl Fn(&DraftOwner) -> bool,
    ) -> Result<DraftLease, String> {
        valid_id(id)?;
        let owner = new_owner(window)?;
        let _lock = self.lock()?;
        let draft = self.root.join(id);
        let mut state = load_state(&draft, id)?;
        active(&state)?;
        if state.owner.as_ref().is_some_and(is_live) {
            return Err("DRAFT_OWNED".into());
        }
        state.owner = Some(owner.clone());
        write_json(&draft.join("state.json"), &state)?;
        Ok(DraftLease {
            id: id.into(),
            owner,
        })
    }

    pub fn release(&self, lease: &DraftLease) -> Result<(), String> {
        let _lock = self.lock()?;
        let (draft, mut state) = self.owned(lease)?;
        state.owner = None;
        write_json(&draft.join("state.json"), &state)
    }

    /// Commit the tombstone before any later garbage collection; never resurrect a discard.
    pub fn discard(&self, lease: &DraftLease) -> Result<(), String> {
        let _lock = self.lock()?;
        let (draft, mut state) = self.owned(lease)?;
        state.status = DraftStatus::Discarded;
        state.owner = None;
        write_json(&draft.join("state.json"), &state)
    }

    pub(crate) fn discard_revision(&self, lease: &DraftLease, expected: u64) -> Result<(), String> {
        let _lock = self.lock()?;
        let (draft, mut state) = self.owned(lease)?;
        if state.revision != expected {
            return Err("DRAFT_REVISION_CONFLICT".into());
        }
        state.status = DraftStatus::Discarded;
        state.owner = None;
        write_json(&draft.join("state.json"), &state)?;
        if let Err(error) = cleanup::collect(&draft) {
            log::warn!("Discarded draft cleanup retained data: {error}");
        }
        Ok(())
    }

    fn lock(&self) -> Result<LocationLock, String> {
        for ancestor in self.root.ancestors() {
            directory(ancestor)?;
        }
        let lock_path = self.root.join("store.lock");
        if fs::symlink_metadata(&lock_path).is_ok() {
            directory(&lock_path)?;
        }
        LocationLock::acquire(&self.root.join("store"))
    }

    fn owned(&self, lease: &DraftLease) -> Result<(PathBuf, DraftState), String> {
        valid_id(&lease.id)?;
        let draft = self.root.join(&lease.id);
        let state = load_state(&draft, &lease.id)?;
        active(&state)?;
        if state.owner.as_ref() != Some(&lease.owner) {
            return Err("DRAFT_LEASE_EXPIRED".into());
        }
        Ok((draft, state))
    }

    fn active_snapshot(&self, id: &str) -> Result<Option<DraftSnapshot>, String> {
        valid_id(id)?;
        let draft = self.root.join(id);
        let state = load_state(&draft, id)?;
        if state.status == DraftStatus::Discarded {
            return Ok(None);
        }
        load_snapshot(&draft, &state).map(Some)
    }
}

fn new_owner(window: &str) -> Result<DraftOwner, String> {
    if window.is_empty() || window.len() > 128 || !window.bytes().all(valid_window_byte) {
        return Err("DRAFT_INVALID_WINDOW".into());
    }
    Ok(DraftOwner {
        process_id: std::process::id(),
        window_label: window.into(),
        token: uuid::Uuid::new_v4().to_string(),
    })
}

fn valid_window_byte(byte: u8) -> bool {
    byte.is_ascii_alphanumeric() || byte == b'-' || byte == b'_'
}

#[cfg(test)]
mod tests;
