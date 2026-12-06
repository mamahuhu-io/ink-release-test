use super::*;

#[test]
fn cache_serialization_uses_document_root_identity() {
    let cache = DocumentIndexCache {
        version: CACHE_VERSION,
        document_root_path: "/documents".to_string(),
        commit_hash: String::new(),
        entries: Vec::new(),
    };
    let serialized = serde_json::to_value(cache).unwrap();
    assert_eq!(serialized["version"], 16);
    assert_eq!(serialized["document_root_path"], "/documents");
    assert!(serialized.get("vault_path").is_none());
}

#[test]
fn previous_cache_contract_is_rebuilt_without_changing_documents() {
    let (_lock, _cache_dir, directory) = setup_git_document_root();
    let root = directory.path();
    let content = "# Current document\n";
    fs::write(root.join("note.md"), content).unwrap();
    let previous = serde_json::json!({
        "version": 14,
        "vault_path": root.to_string_lossy(),
        "commit_hash": "",
        "entries": [],
    });
    fs::write(cache_path(root), serde_json::to_vec(&previous).unwrap()).unwrap();

    assert!(read_document_index_snapshot(root).unwrap().is_none());
    let entries = scan_document_index_cached(root).unwrap();
    assert_eq!(entries.len(), 1);
    assert_eq!(entries[0].title, "Current document");
    let rebuilt: serde_json::Value =
        serde_json::from_slice(&fs::read(cache_path(root)).unwrap()).unwrap();
    assert_eq!(rebuilt["version"], 16);
    assert_eq!(
        rebuilt["document_root_path"],
        root.to_string_lossy().as_ref()
    );
    assert!(rebuilt.get("vault_path").is_none());
    assert_eq!(fs::read_to_string(root.join("note.md")).unwrap(), content);
}

#[test]
fn current_cache_contract_requires_document_root_field() {
    let missing_root = serde_json::json!({
        "version": 16,
        "vault_path": "/documents",
        "commit_hash": "",
        "entries": [],
    });
    assert!(serde_json::from_value::<DocumentIndexCache>(missing_root).is_err());
}

#[test]
fn test_cache_path_is_outside_document_root() {
    let _lock = ENV_LOCK.lock().unwrap();
    let cache_dir = TempDir::new().unwrap();
    set_test_cache_dir(cache_dir.path());

    let document_root = Path::new("/Users/test/MyVault");
    let path = cache_path(document_root);

    // Cache must NOT be inside the document root
    assert!(
        !path.starts_with(document_root),
        "cache path must be outside the vault, got: {}",
        path.display()
    );
    // Cache must be under the cache directory
    assert!(
        path.starts_with(cache_dir.path()),
        "cache path must be under cache dir, got: {}",
        path.display()
    );
    // Must end with .json
    assert_eq!(path.extension().unwrap(), "json");
}

#[test]
fn test_document_root_path_hash_is_deterministic() {
    let hash1 = document_root_path_hash(Path::new("/Users/test/MyVault"));
    let hash2 = document_root_path_hash(Path::new("/Users/test/MyVault"));
    assert_eq!(hash1, hash2);
}

#[test]
fn test_to_relative_path_normalizes_aliases_and_separators() {
    assert_eq!(
        to_relative_path(
            "/tmp/ink-vault/projects\\active.md",
            Path::new("/private/tmp/ink-vault")
        ),
        "projects/active.md"
    );
}

#[test]
fn test_different_document_roots_get_different_hashes() {
    let hash1 = document_root_path_hash(Path::new("/Users/test/Vault1"));
    let hash2 = document_root_path_hash(Path::new("/Users/test/Vault2"));
    assert_ne!(hash1, hash2);
}

#[test]
fn test_cache_write_no_tmp_file_left() {
    let _lock = ENV_LOCK.lock().unwrap();
    let cache_dir = TempDir::new().unwrap();
    set_test_cache_dir(cache_dir.path());

    let document_root_dir = TempDir::new().unwrap();
    let document_root = document_root_dir.path();

    let cache = DocumentIndexCache {
        version: CACHE_VERSION,
        document_root_path: document_root.to_string_lossy().to_string(),
        commit_hash: "abc123".to_string(),
        entries: vec![],
    };

    write_cache(document_root, &cache, None).unwrap();

    // Final file should exist
    let final_path = cache_path(document_root);
    assert!(final_path.exists(), "cache file must exist after write");

    // Tmp files should NOT remain beside the cache file
    let tmp_count = fs::read_dir(cache_dir.path())
        .unwrap()
        .filter_map(Result::ok)
        .filter(|entry| entry.file_name().to_string_lossy().contains(".tmp"))
        .count();
    assert_eq!(tmp_count, 0, "cache write must not leave tmp files behind");

    // Content must be valid JSON
    let data = fs::read_to_string(&final_path).unwrap();
    let loaded: DocumentIndexCache = serde_json::from_str(&data).unwrap();
    assert_eq!(loaded.commit_hash, "abc123");
}

#[test]
fn scans_preserve_user_owned_legacy_cache_and_git_index() {
    let (_lock, _cache_tmp, directory) = setup_git_document_root();
    let root = directory.path();
    let user_file = root.join(".ink-cache.json");
    let original = b"user-owned data, not an application cache";
    fs::write(&user_file, original).unwrap();
    create_test_file(root, "document.md", "# Document\n");
    git_add_commit(root, "user files");
    let index_before = run_git(root, &["ls-files", "--stage"]).unwrap();

    scan_document_index_cached(root).unwrap();
    assert_eq!(fs::read(&user_file).unwrap(), original);
    assert_eq!(
        run_git(root, &["ls-files", "--stage"]).unwrap(),
        index_before
    );
    refresh_document_index_cache(root).unwrap();
    assert_eq!(fs::read(&user_file).unwrap(), original);
    assert_eq!(
        run_git(root, &["ls-files", "--stage"]).unwrap(),
        index_before
    );
    assert_eq!(
        read_document_index_snapshot(root).unwrap().unwrap()[0].title,
        "Document"
    );
}

#[test]
fn test_load_cache_marks_invalid_json() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();

    fs::write(cache_path(document_root), "{ not-json").unwrap();

    let load = load_cache(document_root);
    assert!(
        matches!(load, CacheLoadState::Invalid(_)),
        "invalid cache JSON must be distinguished from a cache miss"
    );
}

#[test]
fn test_write_cache_skips_overwriting_newer_cache() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();

    let original = DocumentIndexCache {
        version: CACHE_VERSION,
        document_root_path: document_root.to_string_lossy().to_string(),
        commit_hash: "original".to_string(),
        entries: vec![],
    };
    write_cache(document_root, &original, None).unwrap();

    let CacheLoadState::Loaded(loaded) = load_cache(document_root) else {
        panic!("expected original cache to load");
    };

    let newer = DocumentIndexCache {
        commit_hash: "newer".to_string(),
        ..original
    };
    write_cache(document_root, &newer, Some(loaded.fingerprint.clone())).unwrap();

    let stale = DocumentIndexCache {
        commit_hash: "stale".to_string(),
        ..newer
    };
    let outcome = write_cache(document_root, &stale, Some(loaded.fingerprint)).unwrap();
    assert_eq!(outcome, CacheWriteOutcome::SkippedConcurrentUpdate);

    let CacheLoadState::Loaded(final_cache) = load_cache(document_root) else {
        panic!("expected final cache to load");
    };
    assert_eq!(final_cache.cache.commit_hash, "newer");
}

#[test]
fn test_write_cache_skips_when_writer_lock_is_held() {
    let (_lock, _cache_tmp, dir) = setup_git_document_root();
    let document_root = dir.path();

    let lock_path = cache_lock_path(document_root);
    if let Some(parent) = lock_path.parent() {
        fs::create_dir_all(parent).unwrap();
    }
    fs::write(&lock_path, "busy").unwrap();

    let cache = DocumentIndexCache {
        version: CACHE_VERSION,
        document_root_path: document_root.to_string_lossy().to_string(),
        commit_hash: "busy".to_string(),
        entries: vec![],
    };
    let outcome = write_cache(document_root, &cache, None).unwrap();
    assert_eq!(outcome, CacheWriteOutcome::SkippedActiveWriter);
    assert!(
        !cache_path(document_root).exists(),
        "active writer lock must prevent a competing cache write"
    );
}

#[test]
fn legacy_cache_width_is_rebuilt_without_rewriting_source() {
    let (_lock, _cache_dir, directory) = setup_git_document_root();
    let root = directory.path();
    let content = "---\n_width: wide\n---\n# Wide document\n";
    fs::write(root.join("wide.md"), content).unwrap();
    scan_document_index_cached(root).unwrap();
    let mut previous: serde_json::Value =
        serde_json::from_slice(&fs::read(cache_path(root)).unwrap()).unwrap();
    previous["version"] = serde_json::json!(15);
    let entry = previous["entries"][0].as_object_mut().unwrap();
    let width = entry.remove("documentWidth").unwrap();
    entry.insert("noteWidth".to_string(), width);
    fs::write(cache_path(root), serde_json::to_vec(&previous).unwrap()).unwrap();

    assert!(read_document_index_snapshot(root).unwrap().is_none());
    let entries = scan_document_index_cached(root).unwrap();
    assert_eq!(entries[0].document_width.as_deref(), Some("wide"));
    assert_eq!(fs::read_to_string(root.join("wide.md")).unwrap(), content);
}
