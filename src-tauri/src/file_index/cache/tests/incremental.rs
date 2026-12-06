use super::*;

#[test]
fn test_warm_same_commit_cache_skips_full_git_date_lookup_when_clean() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();

    create_test_file(document_root, "note.md", "# Note\n\nFirst version.");
    git_add_commit(document_root, "init");

    let entries = scan_document_index_cached(document_root).unwrap();
    assert_eq!(entries.len(), 1);

    let _dates_guard = panic_on_git_date_lookup();
    CACHE_WRITE_COUNT.store(0, Ordering::SeqCst);
    let entries2 = scan_document_index_cached(document_root).unwrap();

    assert_eq!(entries2.len(), 1);
    assert_eq!(entries2[0].title, "Note");
    assert_eq!(CACHE_WRITE_COUNT.load(Ordering::SeqCst), 0);
}

#[test]
fn test_snapshot_returns_cached_entries_without_reconciling_deleted_files() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();

    create_test_file(document_root, "note.md", "# Note\n\nCached content.");
    git_add_commit(document_root, "init");
    scan_document_index_cached(document_root).unwrap();
    fs::remove_file(document_root.join("note.md")).unwrap();

    let snapshot = read_document_index_snapshot(document_root)
        .unwrap()
        .unwrap();

    assert_eq!(snapshot.len(), 1);
    assert_eq!(snapshot[0].title, "Note");
    assert!(scan_document_index_cached(document_root)
        .unwrap()
        .is_empty());
}

#[test]
fn test_scan_document_index_cached_incremental_different_commit() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();

    create_test_file(document_root, "first.md", "# First\n\nFirst note.");
    git_add_commit(document_root, "first");

    // Build cache
    let entries = scan_document_index_cached(document_root).unwrap();
    assert_eq!(entries.len(), 1);

    // Add a second file and commit
    create_test_file(document_root, "second.md", "# Second\n\nSecond note.");
    git_add_commit(document_root, "second");

    // Incremental update: cache has old commit, new commit adds second.md
    let entries2 = scan_document_index_cached(document_root).unwrap();
    assert_eq!(entries2.len(), 2);
    let titles: Vec<&str> = entries2.iter().map(|e| e.title.as_str()).collect();
    assert!(titles.contains(&"First"));
    assert!(titles.contains(&"Second"));
}

#[test]
fn test_update_same_commit_picks_up_modified_file() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();

    // Commit a type note without sidebar label
    create_test_file(document_root, "news.md", "---\ntype: Type\n---\n# News\n");
    git_add_commit(document_root, "init");

    // Prime the cache (same commit hash)
    let entries = scan_document_index_cached(document_root).unwrap();
    assert_eq!(entries.len(), 1);
    assert_eq!(entries[0].sidebar_label, None);

    // User edits the type note to add sidebar label (uncommitted)
    create_test_file(
        document_root,
        "news.md",
        "---\ntype: Type\nsidebar label: News\n---\n# News\n",
    );

    // Reload with same git HEAD — must pick up the modification
    let entries2 = scan_document_index_cached(document_root).unwrap();
    assert_eq!(entries2.len(), 1);
    assert_eq!(
        entries2[0].sidebar_label,
        Some("News".to_string()),
        "sidebarLabel must reflect the uncommitted edit"
    );
}

#[test]
fn test_git_uncommitted_files_preserves_chinese_markdown_path() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();
    let relative_path = "中文笔记.md";

    force_quoted_git_paths(document_root);
    create_test_file(document_root, relative_path, "# 初始\n");
    git_add_commit(document_root, "init");
    create_test_file(document_root, relative_path, "# 初始\n\n更新\n");

    let workspace = resolve_git_workspace(document_root).unwrap();
    let changed = git_uncommitted_files(&workspace);

    assert_eq!(changed, vec![relative_path.to_string()]);
}

#[test]
fn test_nested_document_root_incremental_changes_exclude_parent_files() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let repository = dir.path();
    let document_root = repository.join("docs");
    fs::create_dir(&document_root).unwrap();
    create_test_file(&document_root, "guide.md", "# Guide\n");
    create_test_file(repository, "outside.md", "# Outside\n");
    git_add_commit(repository, "initial");

    create_test_file(&document_root, "guide.md", "# Guide\n\nUpdated\n");
    create_test_file(&document_root, "new.yml", "name: new\n");
    create_test_file(repository, "outside.md", "# Outside changed\n");

    let workspace = resolve_git_workspace(&document_root).unwrap();
    let changed = git_uncommitted_files(&workspace);

    assert_eq!(changed, vec!["guide.md", "new.yml"]);
}

#[test]
fn test_update_same_commit_new_file_still_added() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();

    create_test_file(document_root, "existing.md", "# Existing\n");
    git_add_commit(document_root, "init");

    // Prime cache
    let entries = scan_document_index_cached(document_root).unwrap();
    assert_eq!(entries.len(), 1);

    // Create new untracked file
    create_test_file(document_root, "new-note.md", "# New Note\n");

    // Cache still same commit — new untracked file must appear
    let entries2 = scan_document_index_cached(document_root).unwrap();
    assert_eq!(entries2.len(), 2);
    let titles: Vec<&str> = entries2.iter().map(|e| e.title.as_str()).collect();
    assert!(titles.contains(&"Existing"));
    assert!(titles.contains(&"New Note"));
}

#[test]
fn test_update_same_commit_new_files_in_new_subdirectory() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();

    create_test_file(
        document_root,
        "existing.md",
        "---\ntitle: Existing\n---\n# Existing\n",
    );
    git_add_commit(document_root, "init");

    // Prime cache
    let entries = scan_document_index_cached(document_root).unwrap();
    assert_eq!(entries.len(), 1);

    // Create files in a new protected subdirectory (simulates asset creation)
    create_test_file(
        document_root,
        "assets/default-theme.md",
        "---\ntitle: Default Theme\nIs A: Theme\n---\n# Default Theme\n",
    );
    create_test_file(
        document_root,
        "assets/dark-theme.md",
        "---\ntitle: Dark Theme\nIs A: Theme\n---\n# Dark Theme\n",
    );

    // Cache same commit — files in new subdirectory must appear
    let entries2 = scan_document_index_cached(document_root).unwrap();
    assert_eq!(
        entries2.len(),
        3,
        "must pick up files in new untracked subdirectory"
    );
    let titles: Vec<&str> = entries2.iter().map(|e| e.title.as_str()).collect();
    assert!(titles.contains(&"Existing"));
    assert!(titles.contains(&"Default Theme"));
    assert!(titles.contains(&"Dark Theme"));
}

#[test]
fn test_update_same_commit_visible_removed_from_type_note() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();

    // Commit a type note with visible: false
    create_test_file(
        document_root,
        "topic.md",
        "---\ntype: Type\nvisible: false\n---\n# Topic\n",
    );
    git_add_commit(document_root, "init");

    // Prime the cache
    let entries = scan_document_index_cached(document_root).unwrap();
    assert_eq!(entries.len(), 1);
    assert_eq!(
        entries[0].visible,
        Some(false),
        "visible must be false initially"
    );

    // User removes visible field (uncommitted edit)
    create_test_file(document_root, "topic.md", "---\ntype: Type\n---\n# Topic\n");

    // Reload — must reflect the removal (visible defaults to None)
    let entries2 = scan_document_index_cached(document_root).unwrap();
    assert_eq!(entries2.len(), 1);
    assert_eq!(
        entries2[0].visible, None,
        "visible must be None after removing the field"
    );
}

#[test]
fn test_deleted_file_removed_from_cache_on_rescan() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();

    create_test_file(document_root, "keep.md", "# Keep\n\nStays.");
    create_test_file(document_root, "remove.md", "# Remove\n\nGoes away.");
    git_add_commit(document_root, "init");

    // Prime cache with both files
    let entries = scan_document_index_cached(document_root).unwrap();
    assert_eq!(entries.len(), 2);

    // Delete file via filesystem (simulates Finder delete)
    fs::remove_file(document_root.join("remove.md")).unwrap();
    // Also stage the deletion so git status is clean for this file
    crate::hidden_command("git")
        .args(["add", "remove.md"])
        .current_dir(document_root)
        .output()
        .unwrap();

    // Rescan — deleted file must be pruned
    let entries2 = scan_document_index_cached(document_root).unwrap();
    assert_eq!(entries2.len(), 1, "deleted file must be pruned on rescan");
    assert_eq!(entries2[0].title, "Keep");
}

#[test]
fn test_deleted_untracked_file_removed_from_cache() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();

    create_test_file(document_root, "tracked.md", "# Tracked\n\nCommitted.");
    git_add_commit(document_root, "init");

    // Create untracked file and prime cache
    create_test_file(document_root, "temp.md", "# Temp\n\nUntracked.");
    let entries = scan_document_index_cached(document_root).unwrap();
    assert_eq!(entries.len(), 2);

    // Delete the untracked file via filesystem
    fs::remove_file(document_root.join("temp.md")).unwrap();

    // Rescan — untracked deleted file must be pruned
    let entries2 = scan_document_index_cached(document_root).unwrap();
    assert_eq!(
        entries2.len(),
        1,
        "deleted untracked file must be pruned on rescan"
    );
    assert_eq!(entries2[0].title, "Tracked");
}

#[test]
fn test_case_rename_no_duplicates() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();

    create_test_file(document_root, "Note.md", "# Note\n\nOriginal case.");
    git_add_commit(document_root, "init");

    // Prime cache
    let entries = scan_document_index_cached(document_root).unwrap();
    assert_eq!(entries.len(), 1);

    // Simulate case-only rename on case-insensitive FS: delete old, create new
    fs::remove_file(document_root.join("Note.md")).unwrap();
    create_test_file(document_root, "note.md", "# Note\n\nRenamed case.");
    git_add_commit(document_root, "rename");

    // Rescan — must not have duplicates
    let entries2 = scan_document_index_cached(document_root).unwrap();
    assert_eq!(
        entries2.len(),
        1,
        "case-only rename must not create duplicates"
    );
}

#[test]
fn test_update_same_commit_picks_up_new_yml_file() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();

    create_test_file(document_root, "note.md", "# Note\n\nContent.");
    git_add_commit(document_root, "init");

    // Prime cache
    let entries = scan_document_index_cached(document_root).unwrap();
    assert_eq!(entries.len(), 1);

    // Create a new .yml view file (untracked, like save_view does)
    create_test_file(
        document_root,
        "views/my-view.yml",
        "name: My View\nfilters: []\n",
    );

    // Same commit — new .yml file must appear in entries
    let entries2 = scan_document_index_cached(document_root).unwrap();
    assert!(
        entries2.len() >= 2,
        "new .yml file must be picked up by cache update, got {} entries",
        entries2.len()
    );
    assert!(
        entries2.iter().any(|e| e.path.contains("my-view.yml")),
        "entries must include the new .yml file"
    );
}

#[test]
fn test_incremental_different_commit_picks_up_yml_file() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();

    create_test_file(document_root, "note.md", "# Note\n\nContent.");
    git_add_commit(document_root, "init");

    // Prime cache
    let entries = scan_document_index_cached(document_root).unwrap();
    assert_eq!(entries.len(), 1);

    // Add a .yml file and commit
    create_test_file(
        document_root,
        "views/my-view.yml",
        "name: My View\nfilters: []\n",
    );
    git_add_commit(document_root, "add view");

    // Different commit — .yml file must appear in entries
    let entries2 = scan_document_index_cached(document_root).unwrap();
    assert!(
        entries2.iter().any(|e| e.path.contains("my-view.yml")),
        "committed .yml file must be picked up by incremental cache update"
    );
}
