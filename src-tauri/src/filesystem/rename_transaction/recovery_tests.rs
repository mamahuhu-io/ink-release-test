use super::*;

fn write_transaction(root: &Path, old: &Path, new: &Path, backup: &Path) -> PathBuf {
    let directory = transaction_dir(root);
    fs::create_dir_all(&directory).unwrap();
    let manifest = directory.join("interrupted.json");
    fs::write(
        &manifest,
        serde_json::to_vec(&RenameTransaction {
            old_path: old.to_string_lossy().into_owned(),
            new_path: new.to_string_lossy().into_owned(),
            backup_path: backup.to_string_lossy().into_owned(),
        })
        .unwrap(),
    )
    .unwrap();
    manifest
}

#[test]
fn recovery_cannot_delete_a_backup_outside_the_document_root() {
    let root = tempfile::tempdir().unwrap();
    let outside = tempfile::tempdir().unwrap();
    let private = outside.path().join("private.md");
    fs::write(&private, "private content").unwrap();
    let new = root.path().join("new.md");
    fs::write(&new, "completed").unwrap();
    let manifest = write_transaction(root.path(), &root.path().join("old.md"), &new, &private);
    assert!(recover_pending_rename_transactions(root.path()).is_err());
    assert_eq!(fs::read_to_string(&private).unwrap(), "private content");
    assert_eq!(fs::read_to_string(&new).unwrap(), "completed");
    assert!(manifest.exists());
}

#[test]
fn recovery_cannot_move_content_outside_the_document_root() {
    let root = tempfile::tempdir().unwrap();
    let outside = tempfile::tempdir().unwrap();
    let backup = transaction_dir(root.path()).join("interrupted.bak");
    let old = outside.path().join("created.md");
    let manifest = write_transaction(root.path(), &old, &root.path().join("new.md"), &backup);
    fs::write(&backup, "original content").unwrap();
    assert!(recover_pending_rename_transactions(root.path()).is_err());
    assert!(!old.exists());
    assert_eq!(fs::read_to_string(backup).unwrap(), "original content");
    assert!(manifest.exists());
}

#[test]
fn interrupted_rename_restores_missing_parent_and_cleans_only_its_journal() {
    let root = tempfile::tempdir().unwrap();
    let old = root.path().join("missing/nested/original.md");
    let new = root.path().join("new.md");
    let backup = transaction_dir(root.path()).join("interrupted.bak");
    let manifest = write_transaction(root.path(), &old, &new, &backup);
    fs::write(&backup, "original bytes").unwrap();
    let unrelated = transaction_dir(root.path()).join("unrelated.txt");
    fs::write(&unrelated, "keep").unwrap();
    recover_pending_rename_transactions(root.path()).unwrap();
    assert_eq!(fs::read_to_string(&old).unwrap(), "original bytes");
    assert_eq!(fs::read_to_string(unrelated).unwrap(), "keep");
    assert!(!new.exists());
    assert!(!backup.exists());
    assert!(!manifest.exists());
}

#[test]
fn completed_or_cancelled_rename_preserves_the_existing_document() {
    for completed in [false, true] {
        let root = tempfile::tempdir().unwrap();
        let old = root.path().join("old.md");
        let new = root.path().join("new.md");
        let backup = transaction_dir(root.path()).join("interrupted.bak");
        let manifest = write_transaction(root.path(), &old, &new, &backup);
        let existing = if completed { &new } else { &old };
        fs::write(existing, "saved content").unwrap();
        fs::write(&backup, "stale backup").unwrap();
        recover_pending_rename_transactions(root.path()).unwrap();
        assert_eq!(fs::read_to_string(existing).unwrap(), "saved content");
        assert!(!backup.exists());
        assert!(!manifest.exists());
    }
}

#[test]
fn missing_backups_and_malformed_manifests_do_not_create_documents() {
    let root = tempfile::tempdir().unwrap();
    let old = root.path().join("old.md");
    let new = root.path().join("new.md");
    let backup = transaction_dir(root.path()).join("missing.bak");
    let manifest = write_transaction(root.path(), &old, &new, &backup);
    let malformed = transaction_dir(root.path()).join("malformed.json");
    let unreadable = transaction_dir(root.path()).join("binary.json");
    fs::write(&malformed, "not JSON").unwrap();
    fs::write(&unreadable, [0xff, 0xfe]).unwrap();
    recover_pending_rename_transactions(root.path()).unwrap();
    assert!(!manifest.exists());
    assert!(!malformed.exists());
    assert!(!unreadable.exists());
    assert!(!old.exists());
    assert!(!new.exists());
}

#[test]
fn failed_destination_write_restores_original_content() {
    let root = tempfile::tempdir().unwrap();
    let old = root.path().join("old.md");
    fs::write(&old, "original").unwrap();
    let workspace = RenameWorkspace::new(root.path()).unwrap();
    for exact in [false, true] {
        let staged = workspace.stage_document_content("replacement").unwrap();
        let operation = workspace.operation(old.to_str().unwrap(), &old);
        let missing_parent = root.path().join("missing");
        let result = if exact {
            operation.rename_exact(staged, &missing_parent.join("new.md"))
        } else {
            operation.rename_with_candidates(staged, "new.md", &missing_parent)
        };
        assert!(result.is_err());
        assert_eq!(fs::read_to_string(&old).unwrap(), "original");
    }
}

#[cfg(unix)]
#[test]
fn symlinked_transaction_directory_and_manifests_cannot_touch_external_files() {
    let root = tempfile::tempdir().unwrap();
    let outside = tempfile::tempdir().unwrap();
    let directory = transaction_dir(root.path());
    std::os::unix::fs::symlink(outside.path(), &directory).unwrap();
    assert!(recover_pending_rename_transactions(root.path()).is_err());
    fs::remove_file(&directory).unwrap();
    fs::create_dir(&directory).unwrap();
    let private = outside.path().join("private.json");
    fs::write(&private, "private content").unwrap();
    std::os::unix::fs::symlink(&private, directory.join("aliased.json")).unwrap();
    assert!(recover_pending_rename_transactions(root.path()).is_err());
    assert_eq!(fs::read_to_string(private).unwrap(), "private content");
}

#[cfg(unix)]
#[test]
fn recovery_rejects_symlinked_parents_and_relative_or_traversal_paths() {
    let root = tempfile::tempdir().unwrap();
    let outside = tempfile::tempdir().unwrap();
    std::os::unix::fs::symlink(outside.path(), root.path().join("escape")).unwrap();
    for old in [
        root.path().join("escape/private.md"),
        PathBuf::from("relative.md"),
        root.path().join("../private.md"),
    ] {
        let backup = transaction_dir(root.path()).join("interrupted.bak");
        write_transaction(root.path(), &old, &root.path().join("new.md"), &backup);
        fs::write(&backup, "original").unwrap();
        assert!(recover_pending_rename_transactions(root.path()).is_err());
        assert_eq!(fs::read_to_string(backup).unwrap(), "original");
    }
    assert!(!outside.path().join("private.md").exists());
}

#[test]
fn failed_rollback_retains_backup_until_the_original_parent_can_be_restored() {
    let root = tempfile::tempdir().unwrap();
    let parent = root.path().join("notes");
    fs::create_dir(&parent).unwrap();
    let old = parent.join("old.md");
    fs::write(&old, "original content").unwrap();
    let workspace = RenameWorkspace::new(root.path()).unwrap();
    let operation = workspace.operation(old.to_str().unwrap(), &old);
    operation.prepare(&root.path().join("new.md")).unwrap();
    fs::remove_dir(&parent).unwrap();
    fs::write(&parent, "blocking file").unwrap();
    assert!(operation
        .rollback()
        .unwrap_err()
        .contains("Failed to restore"));
    assert_eq!(
        fs::read_to_string(&operation.backup_path).unwrap(),
        "original content"
    );
    assert!(operation.manifest_path.exists());
    assert_eq!(fs::read_to_string(&parent).unwrap(), "blocking file");
    fs::remove_file(&parent).unwrap();
    operation.rollback().unwrap();
    assert_eq!(fs::read_to_string(&old).unwrap(), "original content");
    assert!(!operation.manifest_path.exists());
}

#[test]
fn missing_source_and_unavailable_staging_preserve_existing_files() {
    let root = tempfile::tempdir().unwrap();
    let directory = transaction_dir(root.path());
    fs::write(&directory, "existing file").unwrap();
    assert!(RenameWorkspace::new(root.path()).is_err());
    assert_eq!(fs::read_to_string(&directory).unwrap(), "existing file");
    fs::remove_file(&directory).unwrap();
    let workspace = RenameWorkspace::new(root.path()).unwrap();
    let old = root.path().join("removed.md");
    let operation = workspace.operation(old.to_str().unwrap(), &old);
    let staged = workspace.stage_document_content("original").unwrap();
    assert!(operation
        .rename_exact(staged, &root.path().join("new.md"))
        .is_err());
    assert!(!root.path().join("new.md").exists());
    recover_pending_rename_transactions(root.path()).unwrap();
    assert!(!directory.exists());
    assert!(workspace.stage_document_content("retry").is_err());
}

#[test]
fn invalid_destination_parent_and_backup_name_cannot_consume_the_backup() {
    let root = tempfile::tempdir().unwrap();
    let blocker = root.path().join("blocker");
    fs::write(&blocker, "unchanged").unwrap();
    for (old, backup_name) in [
        (blocker.join("old.md"), "interrupted.bak"),
        (root.path().join("old.md"), "not-a-backup.md"),
    ] {
        let backup = transaction_dir(root.path()).join(backup_name);
        write_transaction(root.path(), &old, &root.path().join("new.md"), &backup);
        fs::write(&backup, "retained backup").unwrap();
        assert!(recover_pending_rename_transactions(root.path()).is_err());
        assert_eq!(fs::read_to_string(backup).unwrap(), "retained backup");
    }
    assert_eq!(fs::read_to_string(blocker).unwrap(), "unchanged");
}

#[cfg(unix)]
#[test]
fn dangling_parent_symlink_is_not_treated_as_a_new_directory() {
    let root = tempfile::tempdir().unwrap();
    std::os::unix::fs::symlink(root.path().join("absent"), root.path().join("dangling")).unwrap();
    let old = root.path().join("dangling/old.md");
    let backup = transaction_dir(root.path()).join("interrupted.bak");
    write_transaction(root.path(), &old, &root.path().join("new.md"), &backup);
    fs::write(&backup, "original").unwrap();
    assert!(recover_pending_rename_transactions(root.path()).is_err());
    assert_eq!(fs::read_to_string(backup).unwrap(), "original");
    assert!(!root.path().join("absent").exists());
}
