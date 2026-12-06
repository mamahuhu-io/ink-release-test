use super::*;
fn source(text: &str) -> DraftContent {
    DraftContent {
        content: text.into(),
        ..Default::default()
    }
}
fn request(id: &str, token: &str, content: &str) -> SaveRequest {
    SaveRequest {
        id: id.into(),
        token: token.into(),
        expected: 1,
        content: content.into(),
        original: Some(content.into()),
    }
}
#[test]
fn replacement_preserves_original_and_checks_tokens_and_bound_revisions() {
    let root = tempfile::tempdir().unwrap();
    let root = root.path().canonicalize().unwrap();
    let store = DraftStore::open(&root).unwrap();
    let sessions = DraftSessions::default();
    let files = DraftFiles::default();
    let draft = sessions.create(&store, "main", source("draft")).unwrap();
    let path = root.join("existing.md");
    std::fs::write(&path, "original").unwrap();
    assert!(files
        .hint(&store, &sessions, "main", &draft.id)
        .unwrap()
        .is_none());
    assert!(!files.is_bound("main", &draft.id).unwrap());
    assert!(files
        .export(&store, &sessions, "main", &draft.id, &[])
        .is_err());
    let plan = files
        .prepare(&store, &sessions, "main", &draft.id, path.clone())
        .unwrap();
    assert!(plan.replace);
    assert!(files
        .commit(
            &store,
            &sessions,
            "main",
            request(&draft.id, "expired", "draft")
        )
        .is_err());
    assert!(files
        .finish(&store, &sessions, "main", &draft.id, &plan.token, 1)
        .is_err());
    files
        .commit(
            &store,
            &sessions,
            "main",
            request(&draft.id, &plan.token, "draft"),
        )
        .unwrap();
    assert_eq!(
        files.hint(&store, &sessions, "main", &draft.id).unwrap(),
        Some(path.to_string_lossy().into_owned())
    );
    files
        .finish(&store, &sessions, "main", &draft.id, &plan.token, 1)
        .unwrap();
    assert_bound_protection(&store, &files, &draft.id, &path);
}
fn assert_bound_protection(store: &DraftStore, files: &DraftFiles, id: &str, path: &Path) {
    let original = store
        .archive(id, |directory| {
            io::read(&directory.join("save-original.md"))
        })
        .unwrap();
    assert_eq!(original, b"original");
    assert!(files.is_bound("main", id).unwrap());
    assert!(files.write("main", id, 0, source("stale")).is_err());
    std::fs::write(path, "external edit").unwrap();
    assert!(files.write("main", id, 1, source("overwrite")).is_err());
    assert_eq!(io::read(path).unwrap(), b"external edit");
    assert!(files.close_saved(store, "main", id).unwrap());
    assert!(!files.close_saved(store, "main", id).unwrap());
    assert!(files.write("main", id, 1, source("closed")).is_err());
    assert!(files.is_bound("settings", id).is_err());
}
fn stage_owned(store: &DraftStore, sessions: &DraftSessions, id: &str) -> assets::Asset {
    sessions
        .with_lease("main", id, |lease| {
            store.transaction(lease, |directory, _| {
                let asset = assets::stage(directory, "data:image/png;base64,iVBORw0KGgo=")?;
                assets::register(directory, &asset.id, "asset://owned")?;
                Ok(asset)
            })
        })
        .unwrap()
}
#[test]
fn only_the_owning_window_can_export_assets_before_and_after_binding() {
    let root = tempfile::tempdir().unwrap();
    let root = root.path().canonicalize().unwrap();
    let store = DraftStore::open(&root).unwrap();
    let sessions = DraftSessions::default();
    let files = DraftFiles::default();
    let draft = sessions.create(&store, "main", source("draft")).unwrap();
    let asset = stage_owned(&store, &sessions, &draft.id);
    let path = root.join("saved.md");
    let urls = vec!["asset://owned".into()];
    let plan = files
        .prepare(&store, &sessions, "main", &draft.id, path.clone())
        .unwrap();
    let links = files
        .export(&store, &sessions, "main", &draft.id, &urls)
        .unwrap();
    assert_eq!(
        io::read(&root.join(&links[0].to)).unwrap(),
        io::read(Path::new(&asset.path)).unwrap()
    );
    assert!(files
        .export(&store, &sessions, "document-other", &draft.id, &urls)
        .is_err());
    files
        .commit(
            &store,
            &sessions,
            "main",
            request(&draft.id, &plan.token, "draft"),
        )
        .unwrap();
    files
        .finish(&store, &sessions, "main", &draft.id, &plan.token, 1)
        .unwrap();
    assert_eq!(
        files
            .export(&store, &sessions, "main", &draft.id, &urls)
            .unwrap()[0]
            .to,
        links[0].to
    );
    assert!(files
        .export(&store, &sessions, "document-other", &draft.id, &urls)
        .is_err());
}
#[test]
fn first_save_rejects_a_newer_backup_and_keeps_the_original_draft() {
    let root = tempfile::tempdir().unwrap();
    let store = DraftStore::open(root.path()).unwrap();
    let sessions = DraftSessions::default();
    let files = DraftFiles::default();
    let draft = sessions.create(&store, "main", source("captured")).unwrap();
    let path = root.path().canonicalize().unwrap().join("saved.md");
    let plan = files
        .prepare(&store, &sessions, "main", &draft.id, path.clone())
        .unwrap();
    assert!(!plan.replace);
    assert!(files
        .prepare(&store, &sessions, "document-other", &draft.id, path.clone())
        .is_err());
    files
        .commit(
            &store,
            &sessions,
            "main",
            SaveRequest {
                original: None,
                ..request(&draft.id, &plan.token, "captured")
            },
        )
        .unwrap();
    sessions
        .write(&store, "main", &draft.id, 1, source("newer"))
        .unwrap();
    assert!(files
        .finish(&store, &sessions, "main", &draft.id, &plan.token, 1)
        .is_err());
    assert_eq!(store.load(&draft.id).unwrap().source.content, "newer");
    files
        .commit(
            &store,
            &sessions,
            "main",
            SaveRequest {
                id: draft.id.clone(),
                token: plan.token.clone(),
                expected: 2,
                content: "newer".into(),
                original: None,
            },
        )
        .unwrap();
    assert_bound_edit(&store, &sessions, &files, &draft.id, &plan.token, &path);
}
fn assert_bound_edit(
    store: &DraftStore,
    sessions: &DraftSessions,
    files: &DraftFiles,
    id: &str,
    token: &str,
    path: &Path,
) {
    let entry = files.finish(store, sessions, "main", id, token, 2).unwrap();
    assert_eq!(entry.path, path.to_string_lossy());
    assert!(store.list().unwrap().is_empty());
    assert!(files
        .write("document-other", id, 2, source("foreign"))
        .is_err());
    files
        .write("main", id, 2, source("later file edit"))
        .unwrap();
    assert_eq!(io::read(path).unwrap(), b"later file edit");
}
#[test]
fn external_changes_after_picker_confirmation_are_preserved() {
    let root = tempfile::tempdir().unwrap();
    let store = DraftStore::open(root.path()).unwrap();
    let sessions = DraftSessions::default();
    let files = DraftFiles::default();
    let draft = sessions.create(&store, "main", source("draft")).unwrap();
    let path = root.path().canonicalize().unwrap().join("existing.md");
    std::fs::write(&path, "approved original").unwrap();
    let plan = files
        .prepare(&store, &sessions, "main", &draft.id, path.clone())
        .unwrap();
    assert!(plan.replace);
    std::fs::write(&path, "external edit").unwrap();
    assert!(files
        .commit(
            &store,
            &sessions,
            "main",
            SaveRequest {
                id: draft.id.clone(),
                token: plan.token.clone(),
                expected: 1,
                content: "draft".into(),
                original: Some("draft".into())
            }
        )
        .is_err());
    assert_eq!(io::read(&path).unwrap(), b"external edit");
    assert_eq!(store.list().unwrap().len(), 1);
}
#[test]
fn a_published_partial_save_can_resume_without_creating_a_second_file() {
    let root = tempfile::tempdir().unwrap();
    let store = DraftStore::open(root.path()).unwrap();
    let sessions = DraftSessions::default();
    let files = DraftFiles::default();
    let draft = sessions.create(&store, "main", source("draft")).unwrap();
    let path = root.path().canonicalize().unwrap().join("saved.md");
    let plan = files
        .prepare(&store, &sessions, "main", &draft.id, path.clone())
        .unwrap();
    files
        .commit(
            &store,
            &sessions,
            "main",
            SaveRequest {
                id: draft.id.clone(),
                token: plan.token.clone(),
                expected: 1,
                content: "draft".into(),
                original: Some("draft".into()),
            },
        )
        .unwrap();
    let restarted = DraftFiles::default();
    let resumed = restarted
        .prepare(&store, &sessions, "main", &draft.id, path.clone())
        .unwrap();
    assert!(!resumed.replace);
    restarted
        .commit(
            &store,
            &sessions,
            "main",
            SaveRequest {
                id: draft.id.clone(),
                token: resumed.token.clone(),
                expected: 1,
                content: "draft".into(),
                original: Some("draft".into()),
            },
        )
        .unwrap();
    restarted
        .finish(&store, &sessions, "main", &draft.id, &resumed.token, 1)
        .unwrap();
    assert_eq!(io::read(&path).unwrap(), b"draft");
}

#[test]
fn manual_save_journals_latest_source_without_advancing_the_backup() {
    let root = tempfile::tempdir().unwrap();
    let store = DraftStore::open(root.path()).unwrap();
    let sessions = DraftSessions::default();
    let files = DraftFiles::default();
    let draft = sessions
        .create(&store, "main", source("last backup"))
        .unwrap();
    let path = root.path().canonicalize().unwrap().join("saved.md");
    let plan = files
        .prepare(&store, &sessions, "main", &draft.id, path.clone())
        .unwrap();
    files
        .commit(
            &store,
            &sessions,
            "main",
            request(&draft.id, &plan.token, "latest memory source"),
        )
        .unwrap();
    assert_eq!(store.load(&draft.id).unwrap().source.content, "last backup");
    assert_eq!(io::read(&path).unwrap(), b"latest memory source");
    sessions
        .with_lease("main", &draft.id, |lease| {
            store.transaction(lease, |directory, _| {
                assert_eq!(
                    io::read(&directory.join("save-source.md"))?,
                    b"latest memory source"
                );
                assert_eq!(read_journal(directory)?.unwrap().revision, draft.revision);
                Ok(())
            })
        })
        .unwrap();
    assert_partial_manual_save_resumes(&store, &sessions, &draft, &path);
}

fn assert_partial_manual_save_resumes(
    store: &DraftStore,
    sessions: &DraftSessions,
    draft: &DraftSnapshot,
    path: &Path,
) {
    let resumed = DraftFiles::default();
    let plan = resumed
        .prepare(store, sessions, "main", &draft.id, path.to_path_buf())
        .unwrap();
    assert!(!plan.replace);
    resumed
        .commit(
            store,
            sessions,
            "main",
            request(&draft.id, &plan.token, "latest memory source"),
        )
        .unwrap();
    resumed
        .finish(
            store,
            sessions,
            "main",
            &draft.id,
            &plan.token,
            draft.revision,
        )
        .unwrap();
    assert!(store.list().unwrap().is_empty());
    resumed
        .write(
            "main",
            &draft.id,
            draft.revision,
            source("later bound edit"),
        )
        .unwrap();
    assert_eq!(io::read(path).unwrap(), b"later bound edit");
}

#[test]
fn manual_save_cannot_publish_or_retire_when_its_recovery_journal_fails() {
    let root = tempfile::tempdir().unwrap();
    let store = DraftStore::open(root.path()).unwrap();
    let sessions = DraftSessions::default();
    let files = DraftFiles::default();
    let draft = sessions
        .create(&store, "main", source("last backup"))
        .unwrap();
    let path = root.path().canonicalize().unwrap().join("saved.md");
    let plan = files
        .prepare(&store, &sessions, "main", &draft.id, path.clone())
        .unwrap();
    sessions
        .with_lease("main", &draft.id, |lease| {
            store.transaction(lease, |directory, _| {
                std::fs::create_dir(directory.join("save-source.md"))
                    .map_err(|error| error.to_string())
            })
        })
        .unwrap();
    assert!(files
        .commit(
            &store,
            &sessions,
            "main",
            request(&draft.id, &plan.token, "latest memory source")
        )
        .is_err());
    assert!(!path.exists());
    assert!(files
        .finish(
            &store,
            &sessions,
            "main",
            &draft.id,
            &plan.token,
            draft.revision
        )
        .is_err());
    assert_eq!(store.list().unwrap()[0].source.content, "last backup");
}

#[path = "draft_files_recovery_tests.rs"]
mod recovery;

#[test]
fn manual_save_accepts_original_source_for_interrupted_recovery() {
    let root = tempfile::tempdir().unwrap();
    let store = DraftStore::open(root.path()).unwrap();
    let sessions = DraftSessions::default();
    let files = DraftFiles::default();
    let draft = sessions
        .create(&store, "main", source("old backup"))
        .unwrap();
    let path = root.path().canonicalize().unwrap().join("saved.md");
    let plan = files
        .prepare(&store, &sessions, "main", &draft.id, path.clone())
        .unwrap();
    let value = serde_json::json!({
        "id": draft.id, "token": plan.token, "expected": draft.revision,
        "content": "![p](attachments/p.png)", "original": "![p](asset://owned)"
    });
    files
        .commit(
            &store,
            &sessions,
            "main",
            serde_json::from_value(value).unwrap(),
        )
        .unwrap();
    let restarted = DraftSessions::default();
    restarted
        .claim(&store, "main", &draft.id, |_| false)
        .unwrap();
    let recovered = restore_pending_source(&store, &restarted, "main", &draft.id).unwrap();
    assert_eq!(recovered.revision, draft.revision);
    assert_eq!(recovered.source.content, "![p](asset://owned)");
    assert_eq!(io::read(&path).unwrap(), b"![p](attachments/p.png)");
    assert!(restore_pending_source(&store, &restarted, "document-other", &draft.id).is_err());
    assert_new_backup_supersedes_save_journal(&store, &restarted, &draft);
}

fn assert_new_backup_supersedes_save_journal(
    store: &DraftStore,
    restarted: &DraftSessions,
    draft: &DraftSnapshot,
) {
    restarted
        .write(
            store,
            "main",
            &draft.id,
            draft.revision,
            source("newer backup"),
        )
        .unwrap();
    assert_eq!(
        restore_pending_source(store, restarted, "main", &draft.id)
            .unwrap()
            .source
            .content,
        "newer backup"
    );
}
