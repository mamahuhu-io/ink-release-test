use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::Mutex;

use notify::{recommended_watcher, Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use tauri::{Emitter, Manager};

const EVENT: &str = "individual-document-files-changed";

#[derive(Default)]
pub(crate) struct IndividualDocumentWatchers(Mutex<HashMap<String, RecommendedWatcher>>);

impl IndividualDocumentWatchers {
    fn configure(
        &self,
        owner: &str,
        paths: Vec<String>,
        on_change: impl Fn(Vec<String>) + Send + 'static,
    ) -> Result<(), String> {
        let selected = authorized_paths(paths)?;
        let replacement = if selected.is_empty() {
            None
        } else {
            Some(create_watcher(selected, on_change)?)
        };
        let mut watchers = self.0.lock().map_err(|_| "DOCUMENT_WATCHER_UNAVAILABLE")?;
        watchers.remove(owner);
        if let Some(watcher) = replacement {
            watchers.insert(owner.to_string(), watcher);
        }
        Ok(())
    }

    fn release(&self, owner: &str) {
        match self.0.lock() {
            Ok(mut watchers) => {
                watchers.remove(owner);
            }
            Err(error) => log::warn!("Individual document watcher cleanup failed: {error}"),
        };
    }
}

fn authorized_paths(paths: Vec<String>) -> Result<HashSet<PathBuf>, String> {
    paths
        .into_iter()
        .map(|path| {
            crate::document_access::authorized_file(&path, true)
                .ok_or_else(|| "DOCUMENT_PATH_NOT_AUTHORIZED".to_string())
        })
        .collect()
}

fn changed_documents(event: Event, selected: &HashSet<PathBuf>) -> Vec<String> {
    if matches!(event.kind, EventKind::Access(_)) {
        return Vec::new();
    }
    event
        .paths
        .into_iter()
        .filter(|path| selected.contains(path))
        .map(|path| path.to_string_lossy().into_owned())
        .collect()
}

fn create_watcher(
    selected: HashSet<PathBuf>,
    on_change: impl Fn(Vec<String>) + Send + 'static,
) -> Result<RecommendedWatcher, String> {
    let parents: HashSet<PathBuf> = selected
        .iter()
        .filter_map(|path| path.parent().map(PathBuf::from))
        .collect();
    let mut watcher = recommended_watcher(move |result| match result {
        Ok(event) => {
            let changed = changed_documents(event, &selected);
            if !changed.is_empty() {
                on_change(changed);
            }
        }
        Err(error) => log::warn!("Individual document watcher failed: {error}"),
    })
    .map_err(|error| error.to_string())?;
    // Watching the containing directory survives atomic file replacement. Only
    // selected paths leave this callback; no directory IO permission is granted.
    for parent in parents {
        watcher
            .watch(&parent, RecursiveMode::NonRecursive)
            .map_err(|error| error.to_string())?;
    }
    Ok(watcher)
}

#[tauri::command]
pub(crate) fn watch_individual_documents(
    app: tauri::AppHandle,
    window: tauri::Window,
    state: tauri::State<'_, IndividualDocumentWatchers>,
    paths: Vec<String>,
) -> Result<(), String> {
    let owner = window.label().to_string();
    let destination = owner.clone();
    state.configure(&owner, paths, move |changed| {
        if let Err(error) = app.emit_to(&destination, EVENT, changed) {
            log::warn!("Individual document event failed: {error}");
        }
    })
}

pub(crate) fn handle_run_event(app: &tauri::AppHandle, event: &tauri::RunEvent) {
    if let tauri::RunEvent::WindowEvent {
        label,
        event: tauri::WindowEvent::Destroyed,
        ..
    } = event
    {
        let state = app.state::<IndividualDocumentWatchers>();
        state.release(label);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn requires_an_exact_file_grant_and_never_authorizes_its_parent() {
        let root = tempfile::tempdir().unwrap();
        let file = root.path().join("chosen.md");
        let sibling = root.path().join("private.md");
        std::fs::write(&file, "chosen").unwrap();
        std::fs::write(&sibling, "private").unwrap();
        assert!(authorized_paths(vec![file.to_string_lossy().into_owned()]).is_err());
        let canonical = crate::document_access::authorize_file(&file).unwrap();
        let granted = authorized_paths(vec![canonical.clone(), canonical.clone()]).unwrap();
        assert_eq!(granted.len(), 1);
        assert!(granted.contains(&PathBuf::from(canonical)));
        assert!(authorized_paths(vec![sibling.to_string_lossy().into_owned()]).is_err());
        assert!(authorized_paths(vec![root.path().to_string_lossy().into_owned()]).is_err());
    }

    #[test]
    fn emits_only_selected_paths_and_ignores_reads_and_siblings() {
        use notify::event::{AccessKind, ModifyKind};
        let selected = PathBuf::from("/outside/chosen.md");
        let paths = HashSet::from([selected.clone()]);
        let write = notify::Event::new(notify::EventKind::Modify(ModifyKind::Any))
            .add_path(selected.clone())
            .add_path(PathBuf::from("/outside/private.md"));
        assert_eq!(
            changed_documents(write, &paths),
            vec![selected.to_string_lossy().into_owned()]
        );
        let read =
            notify::Event::new(notify::EventKind::Access(AccessKind::Read)).add_path(selected);
        assert!(changed_documents(read, &paths).is_empty());
    }

    #[test]
    fn observes_atomic_replacement_without_losing_other_window_subscriptions() {
        let root = tempfile::tempdir().unwrap();
        let file = root.path().join("chosen.md");
        std::fs::write(&file, "before").unwrap();
        let path = crate::document_access::authorize_file(&file).unwrap();
        let state = IndividualDocumentWatchers::default();
        state
            .configure("closing", vec![path.clone()], |_| {})
            .unwrap();
        let (sender, receiver) = std::sync::mpsc::channel();
        state
            .configure("remaining", vec![path.clone()], move |paths| {
                let _ = sender.send(paths);
            })
            .unwrap();
        state.release("closing");
        let replacement = root.path().join("replacement.tmp");
        std::fs::write(&replacement, "after").unwrap();
        std::fs::rename(replacement, &file).unwrap();
        let changed = receiver
            .recv_timeout(std::time::Duration::from_secs(5))
            .unwrap();
        assert!(changed.contains(&path));
        assert!(changed.iter().all(|changed_path| changed_path == &path));
        state.configure("remaining", vec![], |_| {}).unwrap();
        assert!(state.0.lock().unwrap().is_empty());
    }

    #[test]
    fn failed_configuration_does_not_replace_an_existing_subscription() {
        let root = tempfile::tempdir().unwrap();
        let file = root.path().join("chosen.md");
        std::fs::write(&file, "before").unwrap();
        let path = crate::document_access::authorize_file(&file).unwrap();
        let state = IndividualDocumentWatchers::default();
        state.configure("window", vec![path], |_| {}).unwrap();
        assert!(state
            .configure("window", vec!["/ungranted/file.md".into()], |_| {})
            .is_err());
        assert_eq!(state.0.lock().unwrap().len(), 1);
        state.release("window");
        assert!(state.0.lock().unwrap().is_empty());
    }

    #[test]
    fn a_save_as_grant_observes_creation_and_subscription_replacement_releases_old_paths() {
        let root = tempfile::tempdir().unwrap();
        let first = root.path().join("first.md");
        let second = root.path().join("second.md");
        let first_path = crate::document_access::authorize_file(&first).unwrap();
        let second_path = crate::document_access::authorize_file(&second).unwrap();
        let state = IndividualDocumentWatchers::default();
        let (first_sender, first_events) = std::sync::mpsc::channel();
        state
            .configure("window", vec![first_path.clone()], move |paths| {
                let _ = first_sender.send(paths);
            })
            .unwrap();
        std::fs::write(&first, "created by Save As").unwrap();
        assert!(first_events
            .recv_timeout(std::time::Duration::from_secs(5))
            .unwrap()
            .contains(&first_path));
        let (second_sender, second_events) = std::sync::mpsc::channel();
        state
            .configure("window", vec![second_path.clone()], move |paths| {
                let _ = second_sender.send(paths);
            })
            .unwrap();
        std::fs::write(&first, "no longer subscribed").unwrap();
        std::fs::write(&second, "replacement selection").unwrap();
        let changed = second_events
            .recv_timeout(std::time::Duration::from_secs(5))
            .unwrap();
        assert!(changed.contains(&second_path));
        assert!(!changed.contains(&first_path));
        state.release("window");
    }

    #[cfg(unix)]
    #[test]
    fn retargeted_symlink_cannot_replace_a_valid_subscription_with_private_content() {
        let root = tempfile::tempdir().unwrap();
        let chosen = root.path().join("chosen.md");
        let private = root.path().join("private.md");
        let link = root.path().join("link.md");
        std::fs::write(&chosen, "chosen").unwrap();
        std::fs::write(&private, "private").unwrap();
        std::os::unix::fs::symlink(&chosen, &link).unwrap();
        crate::document_access::authorize_file(&link).unwrap();
        let requested = link.to_string_lossy().into_owned();
        let state = IndividualDocumentWatchers::default();
        state
            .configure("window", vec![requested.clone()], |_| {})
            .unwrap();
        std::fs::remove_file(&link).unwrap();
        std::os::unix::fs::symlink(&private, &link).unwrap();
        assert!(state.configure("window", vec![requested], |_| {}).is_err());
        assert_eq!(state.0.lock().unwrap().len(), 1);
        assert_eq!(std::fs::read_to_string(private).unwrap(), "private");
        state.release("window");
    }

    #[test]
    fn unavailable_subscription_state_fails_closed_and_cleanup_does_not_panic() {
        let state = IndividualDocumentWatchers::default();
        std::thread::scope(|scope| {
            let failure = scope
                .spawn(|| {
                    let _guard = state.0.lock().unwrap();
                    panic!("simulated watcher state failure");
                })
                .join();
            assert!(failure.is_err());
        });
        assert_eq!(
            state.configure("window", vec![], |_| {}).unwrap_err(),
            "DOCUMENT_WATCHER_UNAVAILABLE"
        );
        state.release("window");
    }
}
