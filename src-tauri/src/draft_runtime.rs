//! Native-only leases. Neither a renderer-selected directory nor a lease token crosses IPC.
use crate::document_drafts::{DraftContent, DraftLease, DraftOwner, DraftSnapshot, DraftStore};
use std::collections::HashMap;
use std::sync::Mutex;

#[derive(Default)]
pub struct DraftSessions(Mutex<HashMap<(String, String), DraftLease>>);

pub(crate) fn editor_window(label: &str) -> Result<(), String> {
    if label == "main" || label.starts_with("document-") {
        return Ok(());
    }
    Err("DRAFT_WINDOW_DENIED".into())
}

impl DraftSessions {
    pub fn create(
        &self,
        store: &DraftStore,
        window: &str,
        source: DraftContent,
    ) -> Result<DraftSnapshot, String> {
        editor_window(window)?;
        let mut leases = self.0.lock().map_err(|_| "DRAFT_SESSION_UNAVAILABLE")?;
        let (lease, _) = store.create(window)?;
        let snapshot = match store.write(&lease, 0, source) {
            Ok(snapshot) => snapshot,
            Err(error) => {
                store
                    .discard(&lease)
                    .map_err(|cleanup| format!("{error}; {cleanup}"))?;
                return Err(error);
            }
        };
        leases.insert((window.into(), snapshot.id.clone()), lease);
        Ok(snapshot)
    }

    pub fn claim(
        &self,
        store: &DraftStore,
        window: &str,
        id: &str,
        live: impl Fn(&DraftOwner) -> bool,
    ) -> Result<DraftSnapshot, String> {
        editor_window(window)?;
        let mut leases = self.0.lock().map_err(|_| "DRAFT_SESSION_UNAVAILABLE")?;
        let key = (window.into(), id.into());
        if let Some(lease) = leases.get(&key) {
            return store.load_owned(lease);
        } else {
            let lease = store.claim(id, window, live)?;
            leases.insert(key, lease);
        }
        store.load(id)
    }

    pub fn write(
        &self,
        store: &DraftStore,
        window: &str,
        id: &str,
        expected: u64,
        source: DraftContent,
    ) -> Result<DraftSnapshot, String> {
        editor_window(window)?;
        let leases = self.0.lock().map_err(|_| "DRAFT_SESSION_UNAVAILABLE")?;
        let lease = leases
            .get(&(window.into(), id.into()))
            .ok_or("DRAFT_LEASE_REQUIRED")?;
        store.write(lease, expected, source)
    }

    pub fn discard(
        &self,
        store: &DraftStore,
        window: &str,
        id: &str,
        expected: u64,
    ) -> Result<(), String> {
        editor_window(window)?;
        let mut leases = self.0.lock().map_err(|_| "DRAFT_SESSION_UNAVAILABLE")?;
        let key = (window.into(), id.into());
        let lease = leases.get(&key).ok_or("DRAFT_LEASE_REQUIRED")?;
        store.discard_revision(lease, expected)?;
        leases.remove(&key);
        Ok(())
    }

    pub fn close(&self, store: &DraftStore, window: &str, id: &str) -> Result<(), String> {
        editor_window(window)?;
        let mut leases = self.0.lock().map_err(|_| "DRAFT_SESSION_UNAVAILABLE")?;
        let key = (window.into(), id.into());
        let lease = leases.get(&key).ok_or("DRAFT_LEASE_REQUIRED")?;
        if store.load(id)?.source.content.trim().is_empty() {
            store.discard(lease)?;
        } else {
            store.release(lease)?;
        }
        leases.remove(&key);
        Ok(())
    }

    pub(crate) fn with_lease<T>(
        &self,
        window: &str,
        id: &str,
        action: impl FnOnce(&DraftLease) -> Result<T, String>,
    ) -> Result<T, String> {
        editor_window(window)?;
        let leases = self.0.lock().map_err(|_| "DRAFT_SESSION_UNAVAILABLE")?;
        action(
            leases
                .get(&(window.into(), id.into()))
                .ok_or("DRAFT_LEASE_REQUIRED")?,
        )
    }

    pub fn maintain(&self, store: &DraftStore, window: &str, id: &str) -> Result<(), String> {
        editor_window(window)?;
        let leases = self.0.lock().map_err(|_| "DRAFT_SESSION_UNAVAILABLE")?;
        store.prune(
            leases
                .get(&(window.into(), id.into()))
                .ok_or("DRAFT_LEASE_REQUIRED")?,
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(unix)]
    #[test]
    fn released_nonempty_drafts_recover_once_with_the_same_identity_and_bytes() {
        let root = tempfile::tempdir().unwrap();
        let store = DraftStore::open(root.path()).unwrap();
        let sessions = DraftSessions::default();
        let source = DraftContent {
            content: "#   Preserved\n\n![image](asset://owned)\n".into(),
            ..Default::default()
        };
        let draft = sessions.create(&store, "main", source.clone()).unwrap();
        sessions.close(&store, "main", &draft.id).unwrap();
        assert_eq!(store.list().unwrap().len(), 1);
        assert!(sessions
            .write(&store, "main", &draft.id, 1, source.clone())
            .is_err());
        let restarted = DraftSessions::default();
        let recovered = restarted
            .claim(&store, "document-restored", &draft.id, |_| false)
            .unwrap();
        assert_eq!(recovered.id, draft.id);
        assert_eq!(recovered.source, source);
        assert!(sessions.claim(&store, "main", &draft.id, |_| true).is_err());
        assert_eq!(
            restarted
                .claim(&store, "document-restored", &draft.id, |_| true)
                .unwrap()
                .source,
            source
        );
    }
    #[test]
    fn compatibility_close_of_an_empty_draft_commits_a_nonrecoverable_marker() {
        let root = tempfile::tempdir().unwrap();
        let store = DraftStore::open(root.path()).unwrap();
        let sessions = DraftSessions::default();
        let draft = sessions
            .create(&store, "main", DraftContent::default())
            .unwrap();
        sessions.close(&store, "main", &draft.id).unwrap();
        assert!(store.list().unwrap().is_empty());
        assert!(sessions.close(&store, "main", &draft.id).is_err());
        assert!(sessions
            .claim(&store, "main", &draft.id, |_| false)
            .is_err());
    }
    #[test]
    fn maintenance_preserves_current_and_previous_backups_under_the_current_lease() {
        let root = tempfile::tempdir().unwrap();
        let store = DraftStore::open(root.path()).unwrap();
        let sessions = DraftSessions::default();
        let draft = sessions
            .create(&store, "main", DraftContent::default())
            .unwrap();
        for expected in 1..4 {
            sessions
                .write(
                    &store,
                    "main",
                    &draft.id,
                    expected,
                    DraftContent {
                        content: format!("revision {}", expected + 1),
                        ..Default::default()
                    },
                )
                .unwrap();
        }
        assert!(sessions
            .maintain(&store, "document-foreign", &draft.id)
            .is_err());
        assert!(sessions.maintain(&store, "settings", &draft.id).is_err());
        sessions.maintain(&store, "main", &draft.id).unwrap();
        let recovered = sessions.claim(&store, "main", &draft.id, |_| true).unwrap();
        assert_eq!(recovered.revision, 4);
        assert_eq!(recovered.source.content, "revision 4");
        let revisions = root
            .path()
            .join("document-drafts/v1")
            .join(&draft.id)
            .join("revisions");
        assert_eq!(std::fs::read_dir(revisions).unwrap().count(), 2);
    }
    #[test]
    fn failed_discard_marker_keeps_the_lease_and_source_for_retry() {
        use std::os::unix::fs::PermissionsExt;
        let root = tempfile::tempdir().unwrap();
        let store = DraftStore::open(root.path()).unwrap();
        let sessions = DraftSessions::default();
        let draft = sessions
            .create(
                &store,
                "main",
                DraftContent {
                    content: "retained".into(),
                    ..Default::default()
                },
            )
            .unwrap();
        let directory = root.path().join("document-drafts/v1").join(&draft.id);
        let permissions = std::fs::metadata(&directory).unwrap().permissions();
        std::fs::set_permissions(&directory, std::fs::Permissions::from_mode(0o500)).unwrap();
        let result = sessions.discard(&store, "main", &draft.id, 1);
        std::fs::set_permissions(&directory, permissions).unwrap();
        assert!(result.is_err());
        assert_eq!(store.load(&draft.id).unwrap().source.content, "retained");
        sessions.discard(&store, "main", &draft.id, 1).unwrap();
        assert!(store.list().unwrap().is_empty());
    }
    #[cfg(unix)]
    #[test]
    fn cleanup_failure_never_resurrects_a_committed_discard_or_traverses_a_link() {
        let root = tempfile::tempdir().unwrap();
        let external = tempfile::tempdir().unwrap();
        let store = DraftStore::open(root.path()).unwrap();
        let sessions = DraftSessions::default();
        let draft = sessions
            .create(
                &store,
                "main",
                DraftContent {
                    content: "discard".into(),
                    ..Default::default()
                },
            )
            .unwrap();
        std::fs::write(external.path().join("user.md"), b"user bytes").unwrap();
        let directory = root.path().join("document-drafts/v1").join(&draft.id);
        std::os::unix::fs::symlink(external.path(), directory.join("attachments")).unwrap();
        sessions.discard(&store, "main", &draft.id, 1).unwrap();
        assert!(store.list().unwrap().is_empty());
        assert!(sessions
            .claim(&store, "main", &draft.id, |_| false)
            .is_err());
        assert_eq!(
            std::fs::read(external.path().join("user.md")).unwrap(),
            b"user bytes"
        );
        assert!(directory.join("state.json").exists());
    }
    #[test]
    fn explicit_discard_requires_the_current_revision_and_owner() {
        let root = tempfile::tempdir().unwrap();
        let store = DraftStore::open(root.path()).unwrap();
        let sessions = DraftSessions::default();
        let draft = sessions
            .create(
                &store,
                "main",
                DraftContent {
                    content: "keep".into(),
                    ..Default::default()
                },
            )
            .unwrap();
        assert!(sessions
            .discard(&store, "document-other", &draft.id, 1)
            .is_err());
        assert!(sessions.discard(&store, "main", &draft.id, 0).is_err());
        assert_eq!(store.load(&draft.id).unwrap().source.content, "keep");
        sessions.discard(&store, "main", &draft.id, 1).unwrap();
        assert!(store.list().unwrap().is_empty());
        assert!(store.load(&draft.id).is_err());
        assert!(sessions
            .claim(&store, "main", &draft.id, |_| false)
            .is_err());
    }
    #[test]
    fn another_window_cannot_write_or_close_a_claimed_draft() {
        let directory = tempfile::tempdir().unwrap();
        let store = DraftStore::open(directory.path()).unwrap();
        let sessions = DraftSessions::default();
        let snapshot = sessions
            .create(&store, "main", DraftContent::default())
            .unwrap();
        assert!(sessions
            .write(
                &store,
                "document-other",
                &snapshot.id,
                1,
                DraftContent::default()
            )
            .is_err());
        assert!(sessions
            .close(&store, "document-other", &snapshot.id)
            .is_err());
        assert!(sessions
            .claim(&store, "document-other", &snapshot.id, |_| true)
            .is_err());
        assert_eq!(store.load(&snapshot.id).unwrap().revision, 1);
    }

    #[test]
    fn auxiliary_windows_cannot_create_or_claim_drafts() {
        assert!(editor_window("ai-workspace").is_err());
        assert!(editor_window("").is_err());
        assert!(editor_window("main").is_ok());
    }

    #[test]
    fn a_cached_lease_does_not_report_ownership_after_another_window_reclaims_it() {
        let directory = tempfile::tempdir().unwrap();
        let store = DraftStore::open(directory.path()).unwrap();
        let sessions = DraftSessions::default();
        let snapshot = sessions
            .create(&store, "main", DraftContent::default())
            .unwrap();
        let _other = store
            .claim(&snapshot.id, "document-other", |_| false)
            .unwrap();
        assert!(sessions
            .claim(&store, "main", &snapshot.id, |_| true)
            .is_err());
    }

    #[test]
    fn failed_initial_content_does_not_leave_a_live_empty_draft() {
        let directory = tempfile::tempdir().unwrap();
        let store = DraftStore::open(directory.path()).unwrap();
        let sessions = DraftSessions::default();
        let source = DraftContent {
            content: "x".repeat(8 * 1024 * 1024 + 1),
            ..Default::default()
        };
        assert!(sessions.create(&store, "main", source).is_err());
        assert!(store.list().unwrap().is_empty());
    }
}
