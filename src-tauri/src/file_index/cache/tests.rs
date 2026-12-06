use super::*;
use std::io::Write;
use std::sync::Mutex;
use tempfile::TempDir;

/// Serialize all cache tests that mutate the INK_CACHE_DIR env var.
/// `std::env::set_var` is process-global, so parallel tests would race.
static ENV_LOCK: Mutex<()> = Mutex::new(());

/// Set up a temporary cache directory for test isolation.
/// Caller MUST hold `ENV_LOCK` for the duration of the test.
fn set_test_cache_dir(dir: &Path) {
    std::env::set_var("INK_CACHE_DIR", dir.to_string_lossy().as_ref());
}

fn create_test_file(dir: &Path, name: &str, content: &str) {
    let file_path = dir.join(name);
    if let Some(parent) = file_path.parent() {
        fs::create_dir_all(parent).unwrap();
    }
    let mut file = fs::File::create(file_path).unwrap();
    file.write_all(content.as_bytes()).unwrap();
}

fn init_git_repo(document_root: &Path) {
    crate::hidden_command("git")
        .args(["init"])
        .current_dir(document_root)
        .output()
        .unwrap();
    crate::hidden_command("git")
        .args(["config", "user.email", "test@test.com"])
        .current_dir(document_root)
        .output()
        .unwrap();
    crate::hidden_command("git")
        .args(["config", "user.name", "Test"])
        .current_dir(document_root)
        .output()
        .unwrap();
}

/// Common setup: acquire env lock, create temp cache dir + git-initialised document root.
/// Returns (lock_guard, cache_tmpdir, document_root_tmpdir) — keep all alive for the test.
fn setup_git_document_root() -> (std::sync::MutexGuard<'static, ()>, TempDir, TempDir) {
    let lock = ENV_LOCK.lock().unwrap();
    let cache_tmp = TempDir::new().unwrap();
    set_test_cache_dir(cache_tmp.path());
    let document_root_tmp = TempDir::new().unwrap();
    init_git_repo(document_root_tmp.path());
    (lock, cache_tmp, document_root_tmp)
}

fn git_add_commit(document_root: &Path, msg: &str) {
    crate::hidden_command("git")
        .args(["add", "."])
        .current_dir(document_root)
        .output()
        .unwrap();
    crate::hidden_command("git")
        .args(["commit", "-m", msg])
        .current_dir(document_root)
        .output()
        .unwrap();
}

fn force_quoted_git_paths(document_root: &Path) {
    crate::hidden_command("git")
        .args(["config", "core.quotePath", "true"])
        .current_dir(document_root)
        .output()
        .unwrap();
}

mod incremental;
mod snapshots;
mod storage;

#[test]
fn missing_document_root_does_not_create_an_index_cache() {
    let (lock, cache, document_root) = setup_git_document_root();
    let missing = document_root.path().join("Missing Documents");

    let result = scan_document_index_cached(&missing);
    drop(lock);
    let error = result.unwrap_err();

    assert_eq!(
        error,
        format!(
            "Document root path does not exist or is not a directory: {}",
            missing.display()
        )
    );
    assert!(!missing.exists());
    assert_eq!(fs::read_dir(cache.path()).unwrap().count(), 0);
}

#[test]
fn refreshing_a_regular_file_preserves_it_and_does_not_write_cache() {
    let (lock, cache, document_root) = setup_git_document_root();
    let file = document_root.path().join("ordinary.md");
    fs::write(&file, "# Keep this document\n").unwrap();

    let result = refresh_document_index_cache(&file);
    drop(lock);
    let error = result.unwrap_err();

    assert_eq!(
        error,
        format!(
            "Document root path does not exist or is not a directory: {}",
            file.display()
        )
    );
    assert_eq!(fs::read_to_string(file).unwrap(), "# Keep this document\n");
    assert_eq!(fs::read_dir(cache.path()).unwrap().count(), 0);
}
