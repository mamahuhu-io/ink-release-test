use super::*;
use std::fs;

fn fixture() -> (tempfile::TempDir, DraftStore) {
    let directory = tempfile::tempdir().unwrap();
    let store = DraftStore::open(directory.path()).unwrap();
    (directory, store)
}

fn content(value: &str) -> DraftContent {
    DraftContent {
        content: value.into(),
        ..Default::default()
    }
}

#[test]
fn independent_drafts_survive_reopening_without_user_files() {
    let (directory, store) = fixture();
    let (one, _) = store.create("main").unwrap();
    let (two, _) = store.create("document-other").unwrap();
    store.write(&one, 0, content("中文草稿")).unwrap();
    store.write(&two, 0, content("other")).unwrap();
    let reopened = DraftStore::open(directory.path()).unwrap();
    assert_eq!(reopened.load(one.id()).unwrap().source.content, "中文草稿");
    assert_eq!(reopened.load(two.id()).unwrap().source.content, "other");
    assert_eq!(reopened.list().unwrap().len(), 2);
    assert_eq!(fs::read_dir(directory.path()).unwrap().count(), 1);
}

#[test]
fn stale_save_cannot_replace_newer_source() {
    let (_directory, store) = fixture();
    let (lease, _) = store.create("main").unwrap();
    let saved = store.write(&lease, 0, content("newer")).unwrap();
    assert_eq!(saved.revision, 1);
    assert!(store.write(&lease, 0, content("older")).is_err());
    assert_eq!(store.load(lease.id()).unwrap().source.content, "newer");
}

#[test]
fn a_live_owner_cannot_be_replaced_and_a_dead_owner_can_be_reclaimed() {
    let (_directory, store) = fixture();
    let (old, _) = store.create("main").unwrap();
    assert!(store.claim(old.id(), "other", |_| true).is_err());
    let next = store.claim(old.id(), "other", |_| false).unwrap();
    assert!(store.write(&old, 0, content("stale writer")).is_err());
    store.write(&next, 0, content("current writer")).unwrap();
    assert_eq!(
        store.load(next.id()).unwrap().source.content,
        "current writer"
    );
}

#[test]
fn releasing_ownership_invalidates_the_old_lease() {
    let (_directory, store) = fixture();
    let (lease, _) = store.create("main").unwrap();
    store.release(&lease).unwrap();
    assert!(store.write(&lease, 0, content("late")).is_err());
    let next = store.claim(lease.id(), "other", |_| true).unwrap();
    store.write(&next, 0, content("resumed")).unwrap();
}

#[test]
fn discard_is_durable_and_rejects_late_writes_and_recovery() {
    let (directory, store) = fixture();
    let (lease, _) = store.create("main").unwrap();
    store.write(&lease, 0, content("discarded")).unwrap();
    store.discard(&lease).unwrap();
    let reopened = DraftStore::open(directory.path()).unwrap();
    assert!(reopened.list().unwrap().is_empty());
    assert!(reopened.load(lease.id()).is_err());
    assert!(reopened.write(&lease, 1, content("late")).is_err());
    assert!(reopened.claim(lease.id(), "main", |_| false).is_err());
}

#[test]
fn traversal_and_noncanonical_ids_are_rejected() {
    let (_directory, store) = fixture();
    assert!(store.load("../outside").is_err());
    assert!(store.load("/tmp/document").is_err());
    assert!(store.load("00000000-0000-0000-0000-000000000000").is_err());
    assert!(store.load("FE386AF0-F2FE-48C8-872D-44423AFE1FE1").is_err());
}

#[test]
fn damaged_and_future_state_are_visible_errors_not_empty_content() {
    let (_directory, store) = fixture();
    let (lease, _) = store.create("main").unwrap();
    let path = store.root.join(lease.id()).join("state.json");
    let original = fs::read_to_string(&path).unwrap();
    fs::write(&path, "broken").unwrap();
    assert!(store.list().is_err());
    let mut future: serde_json::Value = serde_json::from_str(&original).unwrap();
    future["version"] = 2.into();
    fs::write(&path, future.to_string()).unwrap();
    assert!(store.load(lease.id()).is_err());
    assert_eq!(fs::read_to_string(path).unwrap(), future.to_string());
}

#[test]
fn failed_publish_retains_the_previous_revision() {
    let (_directory, store) = fixture();
    let (lease, _) = store.create("main").unwrap();
    store.write(&lease, 0, content("valid")).unwrap();
    let revisions = store.root.join(lease.id()).join("revisions");
    let retained = revisions.with_extension("retained");
    fs::rename(&revisions, &retained).unwrap();
    fs::write(&revisions, "not a directory").unwrap();
    assert!(store.write(&lease, 1, content("failed")).is_err());
    fs::remove_file(&revisions).unwrap();
    fs::rename(retained, revisions).unwrap();
    assert_eq!(store.load(lease.id()).unwrap().source.content, "valid");
}

#[test]
fn oversized_source_is_rejected_without_replacing_content() {
    let (_directory, store) = fixture();
    let (lease, _) = store.create("main").unwrap();
    let oversized = "x".repeat(types::MAX_SOURCE_BYTES + 1);
    assert!(store.write(&lease, 0, content(&oversized)).is_err());
    assert_eq!(store.load(lease.id()).unwrap().source.content, "");
}

#[cfg(unix)]
#[test]
fn symlinked_draft_storage_cannot_escape_the_app_directory() {
    use std::os::unix::fs::symlink;
    let directory = tempfile::tempdir().unwrap();
    let outside = tempfile::tempdir().unwrap();
    symlink(outside.path(), directory.path().join("document-drafts")).unwrap();
    assert!(DraftStore::open(directory.path()).is_err());
    assert_eq!(fs::read_dir(outside.path()).unwrap().count(), 0);
}

#[cfg(unix)]
#[test]
fn symlinked_source_is_not_read_as_draft_content() {
    use std::os::unix::fs::symlink;
    let (_directory, store) = fixture();
    let (lease, _) = store.create("main").unwrap();
    let draft = store.root.join(lease.id());
    let state: types::DraftState =
        serde_json::from_slice(&fs::read(draft.join("state.json")).unwrap()).unwrap();
    let path = draft
        .join("revisions")
        .join(state.generation)
        .join("source.md");
    let outside = tempfile::NamedTempFile::new().unwrap();
    fs::remove_file(&path).unwrap();
    symlink(outside.path(), path).unwrap();
    assert!(store.load(lease.id()).is_err());
}

#[test]
fn concurrent_stores_allow_only_one_writer_at_the_expected_revision() {
    use std::sync::{Arc, Barrier};
    let (directory, store) = fixture();
    let (lease, _) = store.create("main").unwrap();
    let lease = Arc::new(lease);
    let barrier = Arc::new(Barrier::new(2));
    let other = DraftStore::open(directory.path()).unwrap();
    let worker_lease = lease.clone();
    let worker_barrier = barrier.clone();
    let worker = std::thread::spawn(move || {
        worker_barrier.wait();
        other.write(&worker_lease, 0, content("worker"))
    });
    barrier.wait();
    let local = store.write(&lease, 0, content("local"));
    let remote = worker.join().unwrap();
    assert_ne!(local.is_ok(), remote.is_ok());
    assert_eq!(store.load(lease.id()).unwrap().revision, 1);
}

#[test]
fn orphaned_unpublished_generations_do_not_replace_the_committed_pointer() {
    let (_directory, store) = fixture();
    let (lease, _) = store.create("main").unwrap();
    store.write(&lease, 0, content("committed")).unwrap();
    let revisions = store.root.join(lease.id()).join("revisions");
    let orphan = revisions.join(uuid::Uuid::new_v4().to_string());
    fs::create_dir(&orphan).unwrap();
    fs::write(orphan.join("source.md"), "uncommitted").unwrap();
    assert_eq!(store.load(lease.id()).unwrap().source.content, "committed");
    assert_eq!(store.list().unwrap().len(), 1);
}

#[test]
fn invalid_window_and_oversized_metadata_do_not_replace_the_current_revision() {
    let (_directory, store) = fixture();
    assert!(store.create("../not-a-window").is_err());
    let (lease, _) = store.create("main").unwrap();
    let mut source = content("new");
    source.suggested_name = Some("x".repeat(65 * 1024));
    assert!(store.write(&lease, 0, source).is_err());
    assert_eq!(store.load(lease.id()).unwrap().revision, 0);
}

#[test]
fn revision_metadata_must_match_its_committed_state() {
    let (_directory, store) = fixture();
    let (lease, _) = store.create("main").unwrap();
    let draft = store.root.join(lease.id());
    let state: types::DraftState =
        serde_json::from_slice(&fs::read(draft.join("state.json")).unwrap()).unwrap();
    let path = draft
        .join("revisions")
        .join(state.generation)
        .join("metadata.json");
    let mut metadata: serde_json::Value =
        serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
    metadata["revision"] = 99.into();
    fs::write(&path, metadata.to_string()).unwrap();
    assert!(store.load(lease.id()).is_err());
}

#[test]
fn previous_generation_remains_available_after_successful_writes() {
    let (_directory, store) = fixture();
    let (lease, _) = store.create("main").unwrap();
    store.write(&lease, 0, content("one")).unwrap();
    store.write(&lease, 1, content("two")).unwrap();
    let generations = store.root.join(lease.id()).join("revisions");
    assert_eq!(fs::read_dir(generations).unwrap().count(), 3);
    assert_eq!(store.load(lease.id()).unwrap().source.content, "two");
}

#[test]
fn newer_storage_namespaces_fail_visibly_and_are_preserved() {
    let (directory, _store) = fixture();
    let future = directory.path().join("document-drafts/v2");
    fs::create_dir(&future).unwrap();
    fs::write(future.join("source.md"), "future content").unwrap();
    assert!(DraftStore::open(directory.path()).is_err());
    assert_eq!(
        fs::read_to_string(future.join("source.md")).unwrap(),
        "future content"
    );
}

#[cfg(unix)]
#[test]
fn replacing_an_ancestor_with_a_symlink_revokes_an_open_store() {
    use std::os::unix::fs::symlink;
    let directory = tempfile::tempdir().unwrap();
    let app = directory.path().join("app");
    fs::create_dir(&app).unwrap();
    let store = DraftStore::open(&app).unwrap();
    let (lease, _) = store.create("main").unwrap();
    let retained = directory.path().join("retained");
    fs::rename(&app, &retained).unwrap();
    symlink(&retained, &app).unwrap();
    assert!(store.load(lease.id()).is_err());
    assert!(store.write(&lease, 0, content("outside")).is_err());
}

#[test]
fn snapshot_timestamp_is_persisted_with_its_source_revision() {
    let (directory, store) = fixture();
    let (lease, _) = store.create("main").unwrap();
    let snapshot = store.write(&lease, 0, content("timestamped")).unwrap();
    let wire = serde_json::to_value(&snapshot).unwrap();
    assert!(wire["updatedAt"].as_u64().is_some_and(|value| value > 0));
    let reopened = DraftStore::open(directory.path()).unwrap();
    assert_eq!(
        serde_json::to_value(reopened.load(lease.id()).unwrap()).unwrap(),
        wire
    );
}

#[test]
fn maintenance_keeps_current_and_previous_sources_without_unbounded_backups() {
    let (_directory, store) = fixture();
    let (lease, _) = store.create("main").unwrap();
    for revision in 0..5 {
        store
            .write(&lease, revision, content(&format!("revision {revision}")))
            .unwrap();
    }
    store.prune(&lease).unwrap();
    assert_eq!(store.load(lease.id()).unwrap().source.content, "revision 4");
    assert_eq!(
        fs::read_dir(store.root.join(lease.id()).join("revisions"))
            .unwrap()
            .count(),
        2
    );
}
