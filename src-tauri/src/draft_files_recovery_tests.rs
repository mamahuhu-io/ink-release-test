use super::*;

struct SavedAsset {
    _root: tempfile::TempDir,
    store: DraftStore,
    files: DraftFiles,
    id: String,
    path: PathBuf,
    link: String,
}
fn saved_asset() -> SavedAsset {
    let root = tempfile::tempdir().unwrap();
    let directory = root.path().canonicalize().unwrap();
    let store = DraftStore::open(&directory).unwrap();
    let sessions = DraftSessions::default();
    let files = DraftFiles::default();
    let draft = sessions
        .create(&store, "main", source("![p](asset://owned)"))
        .unwrap();
    stage_owned(&store, &sessions, &draft.id);
    let path = directory.join("saved.md");
    let plan = files
        .prepare(&store, &sessions, "main", &draft.id, path.clone())
        .unwrap();
    let links = files
        .export(
            &store,
            &sessions,
            "main",
            &draft.id,
            &["asset://owned".into()],
        )
        .unwrap();
    let content = format!("![p]({})", links[0].to);
    files
        .commit(
            &store,
            &sessions,
            "main",
            request(&draft.id, &plan.token, &content),
        )
        .unwrap();
    files
        .finish(&store, &sessions, "main", &draft.id, &plan.token, 1)
        .unwrap();
    SavedAsset {
        _root: root,
        store,
        files,
        id: draft.id,
        path,
        link: links[0].to.clone(),
    }
}
#[test]
fn verified_saved_close_collects_private_data_but_keeps_the_marker_and_user_assets() {
    let saved = saved_asset();
    let asset = saved.path.parent().unwrap().join(&saved.link);
    let bytes = io::read(&asset).unwrap();
    assert!(saved
        .files
        .close_saved(&saved.store, "main", &saved.id)
        .unwrap());
    let remaining = saved
        .store
        .archive(&saved.id, |draft| {
            Ok(std::fs::read_dir(draft).unwrap().count())
        })
        .unwrap();
    assert_eq!(remaining, 1);
    assert_eq!(io::read(&asset).unwrap(), bytes);
    assert!(saved.path.exists());
    assert!(!saved.files.is_bound("main", &saved.id).unwrap());
}
#[test]
fn modified_exported_assets_keep_private_recovery_bytes() {
    let saved = saved_asset();
    let asset = saved.path.parent().unwrap().join(&saved.link);
    std::fs::write(&asset, b"external image edit").unwrap();
    saved
        .files
        .close_saved(&saved.store, "main", &saved.id)
        .unwrap();
    assert!(saved
        .store
        .archive(&saved.id, |draft| Ok(draft.join("attachments").is_dir()))
        .unwrap());
    assert_eq!(io::read(&asset).unwrap(), b"external image edit");
}
#[test]
fn pending_bound_assets_recover_as_portable_copies_without_writing_the_original() {
    let saved = saved_asset();
    let original = io::read(&saved.path).unwrap();
    let destination = saved.path.parent().unwrap().join("recovered.md");
    let links = recover_assets(
        &saved.store,
        &saved.path,
        &destination,
        &["asset://owned".into(), "asset://foreign".into()],
    )
    .unwrap();
    assert_eq!(links.len(), 1);
    assert!(saved.path.parent().unwrap().join(&links[0].to).exists());
    assert!(!destination.exists());
    assert_eq!(io::read(&saved.path).unwrap(), original);
    assert!(recover_assets(
        &saved.store,
        &destination,
        &destination,
        &["asset://owned".into()]
    )
    .unwrap()
    .is_empty());
    saved
        .files
        .close_saved(&saved.store, "main", &saved.id)
        .unwrap();
    assert!(saved
        .store
        .archive(&saved.id, |draft| Ok(draft.join("attachments").is_dir()))
        .unwrap());
}

#[test]
fn destroyed_window_collection_only_releases_that_windows_verified_buffers() {
    let saved = saved_asset();
    assert_eq!(
        saved.files.bound_ids("main").unwrap(),
        vec![saved.id.clone()]
    );
    saved
        .files
        .close_window(&saved.store, "document-other")
        .unwrap();
    assert!(saved.files.is_bound("main", &saved.id).unwrap());
    assert!(saved.files.bound_ids("settings").is_err());
    saved.files.close_window(&saved.store, "main").unwrap();
    assert!(saved.files.bound_ids("main").unwrap().is_empty());
    assert!(saved.path.exists());
}
#[test]
fn unresolved_private_urls_and_external_file_changes_retain_recovery_data() {
    let saved = saved_asset();
    saved
        .files
        .write("main", &saved.id, 1, source("![pending](asset://owned)"))
        .unwrap();
    saved.files.close_window(&saved.store, "main").unwrap();
    assert!(saved
        .store
        .archive(&saved.id, |draft| Ok(draft.join("attachments").exists()))
        .unwrap());
    let changed = saved_asset();
    std::fs::write(&changed.path, b"external source").unwrap();
    changed.files.close_window(&changed.store, "main").unwrap();
    assert_eq!(io::read(&changed.path).unwrap(), b"external source");
    assert!(changed
        .store
        .archive(&changed.id, |draft| Ok(draft.join("attachments").exists()))
        .unwrap());
}
#[test]
fn recovery_enumeration_does_not_claim_or_export_an_active_draft() {
    let saved = saved_asset();
    let sessions = DraftSessions::default();
    let active = sessions
        .create(&saved.store, "document-active", source("still owned"))
        .unwrap();
    let destination = saved.path.parent().unwrap().join("copy.md");
    assert_eq!(
        recover_assets(
            &saved.store,
            &saved.path,
            &destination,
            &["asset://owned".into()]
        )
        .unwrap()
        .len(),
        1
    );
    assert_eq!(
        saved.store.load(&active.id).unwrap().source.content,
        "still owned"
    );
    assert_eq!(saved.store.list().unwrap().len(), 1);
}
