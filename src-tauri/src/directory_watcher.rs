use std::ffi::OsStr;
use std::path::{Path, PathBuf};

use serde::Serialize;

pub const DOCUMENT_FILES_CHANGED_EVENT: &str = "document-files-changed";

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct DocumentFilesChangedPayload {
    document_root_path: String,
    paths: Vec<String>,
}

fn has_ignored_component(path: &Path) -> bool {
    path.components().any(|part| {
        let component = part.as_os_str();
        component == OsStr::new(".git") || component == OsStr::new("node_modules")
    })
}

fn is_temp_file_name(name: &OsStr) -> bool {
    let Some(name) = name.to_str() else {
        return false;
    };
    is_exact_temp_file_name(name) || has_temp_file_prefix(name) || has_temp_file_suffix(name)
}

fn is_exact_temp_file_name(name: &str) -> bool {
    [".DS_Store", ".ink-rename-txn"].contains(&name)
}

fn has_temp_file_prefix(name: &str) -> bool {
    [".#", ".gitstatus."]
        .iter()
        .any(|prefix| name.starts_with(prefix))
}

fn has_temp_file_suffix(name: &str) -> bool {
    ["~", ".tmp", ".swp", ".swx", ".icloud"]
        .iter()
        .any(|suffix| name.ends_with(suffix))
}

/// Resolve the real git directory for `document_root_path`. Handles three cases:
/// - regular `.git/` directory
/// - `.git` symlink (e.g. the iCloud `.git -> .git.nosync` workaround)
/// - `.git` file containing `gitdir: <path>` (worktrees, submodules)
fn resolve_git_dir(document_root_path: &Path) -> Option<PathBuf> {
    let git_path = document_root_path.join(".git");
    if let Ok(target) = std::fs::read_link(&git_path) {
        let resolved = if target.is_absolute() {
            target
        } else {
            document_root_path.join(target)
        };
        return Some(resolved);
    }
    if git_path.is_dir() {
        return Some(git_path);
    }
    let content = std::fs::read_to_string(&git_path).ok()?;
    let rest = content.lines().next()?.strip_prefix("gitdir:")?.trim();
    let target = Path::new(rest);
    Some(if target.is_absolute() {
        target.to_path_buf()
    } else {
        document_root_path.join(target)
    })
}

fn is_watchable_path(path: &Path, git_dir: Option<&Path>) -> bool {
    if has_ignored_component(path) {
        return false;
    }
    if let Some(git_dir) = git_dir {
        if path.starts_with(git_dir) {
            return false;
        }
    }
    match path.file_name() {
        Some(name) => !is_temp_file_name(name),
        None => true,
    }
}

#[cfg(desktop)]
mod desktop {
    use std::collections::HashSet;
    use std::sync::Mutex;

    use notify::{
        recommended_watcher, Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher,
    };
    use tauri::Emitter;

    use super::{
        is_watchable_path, resolve_git_dir, DocumentFilesChangedPayload, Path, PathBuf,
        DOCUMENT_FILES_CHANGED_EVENT,
    };

    struct ActiveDirectoryWatcher {
        owners: HashSet<String>,
        path: PathBuf,
        _watcher: RecommendedWatcher,
    }

    fn register_watcher_owner(owners: &mut HashSet<String>, owner: &str) {
        owners.insert(owner.to_string());
    }

    fn unregister_watcher_owner(owners: &mut HashSet<String>, owner: &str) -> bool {
        owners.remove(owner);
        owners.is_empty()
    }

    pub struct DirectoryWatcherState {
        active: Mutex<Vec<ActiveDirectoryWatcher>>,
    }

    impl Default for DirectoryWatcherState {
        fn default() -> Self {
            Self::new()
        }
    }

    impl DirectoryWatcherState {
        pub fn new() -> Self {
            Self {
                active: Mutex::new(Vec::new()),
            }
        }
    }

    fn validate_document_root_path(document_root_path: PathBuf) -> Result<PathBuf, String> {
        if document_root_path.as_os_str().is_empty() {
            return Err("Directory path is required".to_string());
        }
        if !document_root_path.is_dir() {
            return Err(format!(
                "Directory path is not a directory: {}",
                document_root_path.display()
            ));
        }
        std::fs::canonicalize(document_root_path)
            .map_err(|error| format!("Could not resolve directory path: {error}"))
    }

    fn should_emit_event(event: &Event) -> bool {
        !matches!(event.kind, EventKind::Access(_))
    }

    fn changed_paths(event: Event, git_dir: Option<&Path>) -> Vec<String> {
        if !should_emit_event(&event) {
            return Vec::new();
        }
        event
            .paths
            .into_iter()
            .filter(|path| is_watchable_path(path, git_dir))
            .map(|path| path.to_string_lossy().to_string())
            .collect()
    }

    fn emit_document_changes(
        app: &tauri::AppHandle,
        document_root_path: &Path,
        git_dir: Option<&Path>,
        event: Event,
    ) {
        let paths = changed_paths(event, git_dir);
        if paths.is_empty() {
            return;
        }
        let payload = DocumentFilesChangedPayload {
            document_root_path: document_root_path.to_string_lossy().to_string(),
            paths,
        };
        if let Err(err) = app.emit(DOCUMENT_FILES_CHANGED_EVENT, payload) {
            log::warn!("Failed to emit directory watcher event: {err}");
        }
    }

    pub fn start(
        app: tauri::AppHandle,
        state: tauri::State<'_, DirectoryWatcherState>,
        owner: &str,
        path: PathBuf,
    ) -> Result<(), String> {
        let document_root_path = validate_document_root_path(path)?;
        let mut active = state
            .active
            .lock()
            .map_err(|_| "Failed to lock directory watcher state".to_string())?;
        if let Some(watcher) = active
            .iter_mut()
            .find(|watcher| watcher.path == document_root_path)
        {
            register_watcher_owner(&mut watcher.owners, owner);
            return Ok(());
        }

        let event_document_root_path = document_root_path.clone();
        let event_git_dir = resolve_git_dir(&document_root_path);
        let event_app = app.clone();
        let mut watcher = recommended_watcher(move |event| match event {
            Ok(event) => emit_document_changes(
                &event_app,
                &event_document_root_path,
                event_git_dir.as_deref(),
                event,
            ),
            Err(err) => log::warn!("Directory watcher event failed: {err}"),
        })
        .map_err(|err| format!("Failed to create directory watcher: {err}"))?;
        watcher
            .watch(&document_root_path, RecursiveMode::Recursive)
            .map_err(|err| format!("Failed to watch {}: {err}", document_root_path.display()))?;

        active.push(ActiveDirectoryWatcher {
            owners: HashSet::from([owner.to_string()]),
            path: document_root_path,
            _watcher: watcher,
        });
        Ok(())
    }

    pub fn stop(state: tauri::State<'_, DirectoryWatcherState>, owner: &str) -> Result<(), String> {
        let mut active = state
            .active
            .lock()
            .map_err(|_| "Failed to lock directory watcher state".to_string())?;
        active.retain_mut(|watcher| !unregister_watcher_owner(&mut watcher.owners, owner));
        Ok(())
    }

    #[cfg(test)]
    mod tests {
        use std::collections::HashSet;

        use notify::event::{AccessKind, CreateKind, EventAttributes};
        use notify::{Event, EventKind};

        use super::*;

        fn event(kind: EventKind, paths: &[&str]) -> Event {
            Event {
                kind,
                paths: paths.iter().map(PathBuf::from).collect(),
                attrs: EventAttributes::default(),
            }
        }

        #[test]
        fn validate_document_root_path_accepts_existing_directories_only() {
            let dir = tempfile::TempDir::new().unwrap();

            assert_eq!(
                validate_document_root_path(dir.path().to_path_buf()).unwrap(),
                dir.path().canonicalize().unwrap()
            );
            assert_eq!(
                validate_document_root_path(PathBuf::new()).unwrap_err(),
                "Directory path is required"
            );
            assert!(validate_document_root_path(dir.path().join("missing"))
                .unwrap_err()
                .contains("Directory path is not a directory"));
        }

        #[cfg(unix)]
        #[test]
        fn directory_aliases_resolve_to_one_watch_identity() {
            let root = tempfile::TempDir::new().unwrap();
            let target = root.path().join("documents");
            let alias = root.path().join("linked-documents");
            std::fs::create_dir(&target).unwrap();
            std::os::unix::fs::symlink(&target, &alias).unwrap();
            assert_eq!(
                validate_document_root_path(alias).unwrap(),
                std::fs::canonicalize(target).unwrap()
            );
        }

        #[test]
        fn changed_paths_ignores_access_events() {
            let paths = changed_paths(
                event(EventKind::Access(AccessKind::Read), &["notes/today.md"]),
                None,
            );

            assert!(paths.is_empty());
        }

        #[test]
        fn changed_paths_filters_unwatchable_paths() {
            let paths = changed_paths(
                event(
                    EventKind::Create(CreateKind::File),
                    &[
                        ".git/index.lock",
                        "node_modules/pkg/index.js",
                        "notes/today.md",
                    ],
                ),
                None,
            );

            assert_eq!(paths, vec!["notes/today.md"]);
        }

        #[test]
        fn changed_paths_filters_editor_temporary_files() {
            let paths = changed_paths(
                event(
                    EventKind::Create(CreateKind::File),
                    &[
                        ".DS_Store",
                        ".ink-rename-txn",
                        ".#draft.md",
                        "draft.md~",
                        "draft.tmp",
                        "draft.swp",
                        "draft.swx",
                        "notes/keep.md",
                    ],
                ),
                None,
            );

            assert_eq!(paths, vec!["notes/keep.md"]);
        }

        #[test]
        fn watcher_owners_keep_shared_watch_alive_until_the_last_window_stops() {
            let mut owners = HashSet::new();

            register_watcher_owner(&mut owners, "main");
            register_watcher_owner(&mut owners, "note-1");

            assert!(!unregister_watcher_owner(&mut owners, "note-1"));
            assert!(owners.contains("main"));
            assert!(unregister_watcher_owner(&mut owners, "main"));
            assert!(owners.is_empty());
        }
    }
}

#[cfg(not(desktop))]
mod mobile {
    use super::PathBuf;

    pub struct DirectoryWatcherState;

    impl Default for DirectoryWatcherState {
        fn default() -> Self {
            Self::new()
        }
    }

    impl DirectoryWatcherState {
        pub fn new() -> Self {
            Self
        }
    }

    pub fn start(_path: PathBuf) -> Result<(), String> {
        Ok(())
    }

    pub fn stop() -> Result<(), String> {
        Ok(())
    }
}

#[cfg(desktop)]
pub use desktop::DirectoryWatcherState;
#[cfg(not(desktop))]
pub use mobile::DirectoryWatcherState;

#[cfg(desktop)]
#[tauri::command]
pub fn start_directory_watcher(
    app: tauri::AppHandle,
    state: tauri::State<'_, DirectoryWatcherState>,
    window: tauri::Window,
    path: PathBuf,
) -> Result<(), String> {
    desktop::start(app, state, window.label(), path)
}

#[cfg(desktop)]
#[tauri::command]
pub fn stop_directory_watchers(
    state: tauri::State<'_, DirectoryWatcherState>,
    window: tauri::Window,
) -> Result<(), String> {
    desktop::stop(state, window.label())
}

#[cfg(not(desktop))]
#[tauri::command]
pub fn start_directory_watcher(_window: tauri::Window, path: PathBuf) -> Result<(), String> {
    mobile::start(path)
}

#[cfg(not(desktop))]
#[tauri::command]
pub fn stop_directory_watchers(_window: tauri::Window) -> Result<(), String> {
    mobile::stop()
}

#[cfg(test)]
mod tests {
    use super::{is_watchable_path, resolve_git_dir};
    use std::path::{Path, PathBuf};

    #[test]
    fn document_file_event_uses_the_document_root_contract() {
        let payload = super::DocumentFilesChangedPayload {
            document_root_path: "/documents".to_string(),
            paths: vec!["/documents/day.md".to_string()],
        };
        assert_eq!(
            super::DOCUMENT_FILES_CHANGED_EVENT,
            "document-files-changed"
        );
        assert_eq!(
            serde_json::to_value(payload).unwrap(),
            serde_json::json!({"documentRootPath": "/documents", "paths": ["/documents/day.md"]})
        );
    }

    #[test]
    fn ignores_git_and_dependency_directory_changes() {
        assert!(!is_watchable_path(Path::new(".git/index.lock"), None));
        assert!(!is_watchable_path(
            Path::new("node_modules/package/index.js"),
            None
        ));
    }

    #[test]
    fn ignores_common_temporary_files() {
        assert!(!is_watchable_path(Path::new("note.md.tmp"), None));
        assert!(!is_watchable_path(Path::new("note.md.swp"), None));
        assert!(!is_watchable_path(Path::new("draft.md~"), None));
        assert!(!is_watchable_path(Path::new(".DS_Store"), None));
        assert!(!is_watchable_path(Path::new(".ink-rename-txn"), None));
        assert!(!is_watchable_path(Path::new(".gitstatus.KASSUJ"), None));
        assert!(!is_watchable_path(Path::new("notes/draft.md.icloud"), None));
    }

    #[test]
    fn keeps_notes_assets_and_saved_views_watchable() {
        assert!(is_watchable_path(Path::new("notes/day.md"), None));
        assert!(is_watchable_path(Path::new("attachments/image.png"), None));
        assert!(is_watchable_path(Path::new(".ink/views/work.yml"), None));
    }

    #[test]
    fn ignores_paths_inside_resolved_git_dir() {
        // .git -> .git.nosync symlink trick used for iCloud/Dropbox vaults
        let git_dir = PathBuf::from("/vault/.git.nosync");
        assert!(!is_watchable_path(
            Path::new("/vault/.git.nosync/index.lock"),
            Some(&git_dir)
        ));
        assert!(!is_watchable_path(
            Path::new("/vault/.git.nosync/refs/remotes/origin/HEAD"),
            Some(&git_dir)
        ));
        assert!(is_watchable_path(
            Path::new("/vault/notes/day.md"),
            Some(&git_dir)
        ));
    }

    #[test]
    fn resolves_real_git_dir_through_symlink() {
        let dir = tempfile::tempdir().unwrap();
        let real_git = dir.path().join(".git.nosync");
        std::fs::create_dir(&real_git).unwrap();
        std::os::unix::fs::symlink(".git.nosync", dir.path().join(".git")).unwrap();

        let resolved = resolve_git_dir(dir.path()).unwrap();
        assert_eq!(resolved, dir.path().join(".git.nosync"));
    }

    #[test]
    fn resolves_real_git_dir_for_regular_directory() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::create_dir(dir.path().join(".git")).unwrap();

        let resolved = resolve_git_dir(dir.path()).unwrap();
        assert_eq!(resolved, dir.path().join(".git"));
    }

    #[test]
    fn resolves_real_git_dir_for_worktree_pointer_file() {
        let dir = tempfile::tempdir().unwrap();
        let worktree_target = dir.path().join("main/.git/worktrees/foo");
        std::fs::create_dir_all(&worktree_target).unwrap();
        std::fs::write(
            dir.path().join(".git"),
            format!("gitdir: {}\n", worktree_target.display()),
        )
        .unwrap();

        let resolved = resolve_git_dir(dir.path()).unwrap();
        assert_eq!(resolved, worktree_target);
    }
}
