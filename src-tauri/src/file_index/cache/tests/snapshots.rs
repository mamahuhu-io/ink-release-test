use super::*;

#[test]
fn test_scan_document_index_cached_no_git() {
    let _lock = ENV_LOCK.lock().unwrap();
    let cache_dir = TempDir::new().unwrap();
    set_test_cache_dir(cache_dir.path());

    // Without git, scan_document_index_cached falls back to scan_document_files
    let dir = TempDir::new().unwrap();
    create_test_file(dir.path(), "note.md", "# Note\n\nContent here.");

    let entries = scan_document_index_cached(dir.path()).unwrap();
    assert_eq!(entries.len(), 1);
    assert_eq!(entries[0].title, "Note");
    assert_eq!(entries[0].snippet, "Content here.");
    assert!(read_document_index_snapshot(dir.path()).unwrap().is_some());
}

#[test]
fn document_folders_keep_reconciled_snapshots_without_git_history() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();
    create_test_file(document_root, "note.md", "# Original\n");
    scan_document_index_cached(document_root).unwrap();
    assert_eq!(
        read_document_index_snapshot(document_root)
            .unwrap()
            .unwrap()[0]
            .title,
        "Original"
    );
    fs::remove_dir_all(document_root.join(".git")).unwrap();
    fs::remove_file(document_root.join("note.md")).unwrap();
    create_test_file(document_root, "new.md", "# Replacement\n");
    scan_document_index_cached(document_root).unwrap();
    let snapshot = read_document_index_snapshot(document_root)
        .unwrap()
        .unwrap();
    assert_eq!(snapshot.len(), 1);
    assert_eq!(snapshot[0].title, "Replacement");
    create_test_file(document_root, "new.md", "# Refreshed\n");
    refresh_document_index_cache(document_root).unwrap();
    assert_eq!(
        read_document_index_snapshot(document_root)
            .unwrap()
            .unwrap()[0]
            .title,
        "Refreshed"
    );
}

#[test]
fn first_git_commit_rebuilds_a_document_folder_snapshot() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();
    create_test_file(document_root, "note.md", "# Original\n");
    scan_document_index_cached(document_root).unwrap();
    create_test_file(document_root, "note.md", "# Committed\n");
    git_add_commit(document_root, "first commit");
    let entries = scan_document_index_cached(document_root).unwrap();
    assert_eq!(entries[0].title, "Committed");
}

#[test]
fn test_scan_document_index_cached_with_git() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();

    create_test_file(document_root, "note.md", "# Note\n\nFirst version.");
    git_add_commit(document_root, "init");

    // First call: full scan, writes cache
    let entries = scan_document_index_cached(document_root).unwrap();
    assert_eq!(entries.len(), 1);
    assert!(cache_path(document_root).exists());

    // Cache must NOT be inside the document root
    assert!(
        !cache_path(document_root).starts_with(document_root),
        "cache must be outside the vault"
    );

    // Second call: uses cache (same HEAD)
    let entries2 = scan_document_index_cached(document_root).unwrap();
    assert_eq!(entries2.len(), 1);
    assert_eq!(entries2[0].title, "Note");
}

#[test]
fn test_snapshot_returns_none_when_cache_is_missing_or_invalid() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();

    assert!(read_document_index_snapshot(document_root)
        .unwrap()
        .is_none());

    fs::write(cache_path(document_root), "not-json").unwrap();
    assert!(read_document_index_snapshot(document_root)
        .unwrap()
        .is_none());
}

#[test]
fn test_nested_document_root_cache_resolves_git_workspace_once_per_scan() {
    let (_lock, _cache_tmp, repository) = setup_git_document_root();
    let document_root = repository.path().join("docs");
    fs::create_dir(&document_root).unwrap();
    create_test_file(&document_root, "guide.md", "# Guide\n");
    git_add_commit(repository.path(), "initial");

    scan_document_index_cached(&document_root).unwrap();

    GIT_WORKSPACE_RESOLUTION_COUNT.store(0, Ordering::SeqCst);
    scan_document_index_cached(&document_root).unwrap();
    let same_commit_resolutions = GIT_WORKSPACE_RESOLUTION_COUNT.swap(0, Ordering::SeqCst);

    create_test_file(&document_root, "guide.md", "# Guide\n\nUpdated.\n");
    git_add_commit(repository.path(), "update guide");
    scan_document_index_cached(&document_root).unwrap();
    let different_commit_resolutions = GIT_WORKSPACE_RESOLUTION_COUNT.swap(0, Ordering::SeqCst);

    assert_eq!(
        (same_commit_resolutions, different_commit_resolutions),
        (1, 1),
        "each cache scan should resolve the nested Git workspace exactly once"
    );
}

#[test]
fn test_scan_document_index_cached_invalidates_stale_document_root_path() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();

    create_test_file(document_root, "note.md", "# Note\n\nContent.");
    git_add_commit(document_root, "init");

    // Build cache normally
    let entries = scan_document_index_cached(document_root).unwrap();
    assert_eq!(entries.len(), 1);
    assert!(
        entries[0]
            .path
            .starts_with(document_root.to_string_lossy().as_ref()),
        "Entry path should start with vault path"
    );

    // Tamper with cache to simulate a clone from a different machine
    let cache_file = cache_path(document_root);
    let cache_data = fs::read_to_string(&cache_file).unwrap();
    let tampered = cache_data.replace(
        document_root.to_string_lossy().as_ref(),
        "/Users/other-machine/OtherVault",
    );
    fs::write(&cache_file, tampered).unwrap();

    // Rescanning should invalidate the stale cache and produce correct paths
    let entries2 = scan_document_index_cached(document_root).unwrap();
    assert_eq!(entries2.len(), 1);
    assert!(
        entries2[0]
            .path
            .starts_with(document_root.to_string_lossy().as_ref()),
        "After stale-cache invalidation, paths should use the current vault path, got: {}",
        entries2[0].path
    );
}

#[test]
fn test_invalidate_cache_deletes_cache_file() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();

    create_test_file(document_root, "note.md", "# Note\n\nContent.");
    git_add_commit(document_root, "init");

    // Build cache
    let _ = scan_document_index_cached(document_root).unwrap();
    assert!(cache_path(document_root).exists(), "cache file must exist");

    // Invalidate
    invalidate_cache(document_root);
    assert!(
        !cache_path(document_root).exists(),
        "cache file must be deleted after invalidation"
    );
}

#[test]
fn test_invalidate_then_scan_forces_full_rescan() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();

    create_test_file(
        document_root,
        "note.md",
        "---\n_archived: false\n---\n# Note\n",
    );
    git_add_commit(document_root, "init");

    // Build cache — note is not archived
    let entries = scan_document_index_cached(document_root).unwrap();
    assert_eq!(entries.len(), 1);
    assert!(!entries[0].archived, "note must not be archived initially");

    // Simulate archiving the note on disk (update frontmatter directly)
    create_test_file(
        document_root,
        "note.md",
        "---\n_archived: true\n---\n# Note\n",
    );
    // Stage the change so git sees it
    git_add_commit(document_root, "archive");

    // Without invalidation, scan_document_index_cached uses incremental update.
    // With invalidation, it must do a full rescan from disk.
    invalidate_cache(document_root);
    let entries2 = scan_document_index_cached(document_root).unwrap();
    assert_eq!(entries2.len(), 1);
    assert!(
        entries2[0].archived,
        "note must be archived after invalidate + rescan"
    );
}

#[test]
fn test_refresh_replaces_snapshot_without_invalidating_first() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();

    create_test_file(
        document_root,
        "note.md",
        "---\n_archived: false\n---\n# Note\n",
    );
    git_add_commit(document_root, "init");
    let initial = scan_document_index_cached(document_root).unwrap();
    assert!(!initial[0].archived);
    assert!(read_document_index_snapshot(document_root)
        .unwrap()
        .is_some());

    create_test_file(
        document_root,
        "note.md",
        "---\n_archived: true\n---\n# Note\n",
    );
    let refreshed = refresh_document_index_cache(document_root).unwrap();

    assert!(refreshed[0].archived);
    let snapshot = read_document_index_snapshot(document_root)
        .unwrap()
        .unwrap();
    assert!(snapshot[0].archived);
}

#[test]
fn test_refresh_replaces_invalid_snapshot() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();

    create_test_file(document_root, "note.md", "# Note\n");
    git_add_commit(document_root, "init");
    fs::write(cache_path(document_root), b"not valid json").unwrap();

    let refreshed = refresh_document_index_cache(document_root).unwrap();

    assert_eq!(refreshed.len(), 1);
    assert_eq!(
        read_document_index_snapshot(document_root)
            .unwrap()
            .unwrap()
            .len(),
        1
    );
}

/// Integration test: a note with `Archived: Yes` (string, not boolean)
/// must be recognized as archived through the full cached document root load path.
/// This catches the scenario where a stale cache stores `archived: false`
/// and the cache version bump forces a correct re-parse.
#[test]
fn test_cached_document_root_archived_yes_string() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();

    create_test_file(
        document_root,
        "archived-note.md",
        "---\nArchived: Yes\n---\n# Old Note\n",
    );
    git_add_commit(document_root, "init");

    let entries = scan_document_index_cached(document_root).unwrap();
    assert_eq!(entries.len(), 1);
    assert!(
        entries[0].archived,
        "'Archived: Yes' must be parsed as true through the cached vault path"
    );
}

/// Integration test: stale cache with old version is invalidated and
/// re-parses `Archived: Yes` correctly after cache version bump.
#[test]
fn test_stale_cache_version_forces_rescan_of_archived_yes() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();

    create_test_file(
        document_root,
        "note.md",
        "---\nArchived: Yes\n---\n# Note\n",
    );
    git_add_commit(document_root, "init");

    let workspace = resolve_git_workspace(document_root).unwrap();
    let hash = git_head_hash(&workspace).unwrap();

    // Simulate a stale cache written by old code that parsed Archived: Yes as false
    let stale_entry = {
        let mut e = parse_md_file(&document_root.join("note.md"), None).unwrap();
        e.archived = false; // simulate old parser behavior
        e
    };
    let stale_cache = DocumentIndexCache {
        version: CACHE_VERSION - 1, // old version
        document_root_path: document_root.to_string_lossy().to_string(),
        commit_hash: hash,
        entries: vec![stale_entry],
    };
    write_cache(document_root, &stale_cache, None).unwrap();

    // Load via cached path — stale version must trigger full rescan
    let entries = scan_document_index_cached(document_root).unwrap();
    assert_eq!(entries.len(), 1);
    assert!(
        entries[0].archived,
        "stale cache with old version must be invalidated, re-parsing 'Archived: Yes' as true"
    );
}
