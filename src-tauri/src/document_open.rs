//! OS document requests survive renderer startup and are acknowledged in order.
use serde::Serialize;
use std::collections::VecDeque;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{Emitter, Manager};

#[derive(Clone, Serialize)]
pub struct OpenDocumentRequest {
    id: u64,
    path: String,
}

#[derive(Default)]
pub struct DocumentOpenState(Mutex<OpenQueue>);

#[derive(Default)]
struct OpenQueue {
    next_id: u64,
    requests: VecDeque<OpenDocumentRequest>,
}

impl OpenQueue {
    fn push(&mut self, path: PathBuf) {
        let Some(path) = document_path(path) else {
            return;
        };
        if self.requests.iter().any(|request| request.path == path) {
            return;
        }
        self.next_id += 1;
        self.requests.push_back(OpenDocumentRequest {
            id: self.next_id,
            path,
        });
    }

    fn acknowledge(&mut self, id: u64) {
        if self
            .requests
            .front()
            .is_some_and(|request| request.id == id)
        {
            self.requests.pop_front();
        }
    }
}

fn document_path(path: PathBuf) -> Option<String> {
    let extension = path.extension()?.to_str()?;
    if !path.is_absolute()
        || !["md", "markdown"]
            .iter()
            .any(|value| extension.eq_ignore_ascii_case(value))
        || path.is_dir()
    {
        return None;
    }
    // Keep missing paths so the existing IO error UI can explain a failed open.
    let normalized = path.canonicalize().unwrap_or(path);
    normalized.to_str().map(str::to_owned)
}

fn argument_path(argument: &str, cwd: &Path) -> Option<PathBuf> {
    if argument.starts_with('-') {
        return None;
    }
    if let Ok(url) = tauri::Url::parse(argument) {
        if url.scheme() == "file" {
            return url.to_file_path().ok();
        }
        // A Windows drive letter is a path, not a custom URL scheme.
        if !Path::new(argument).is_absolute() {
            return None;
        }
    }
    Some(cwd.join(argument))
}

pub fn enqueue_paths(app: &tauri::AppHandle, paths: impl IntoIterator<Item = PathBuf>) {
    let state = app.state::<DocumentOpenState>();
    let mut queue = state.0.lock().unwrap_or_else(|error| error.into_inner());
    for path in paths {
        queue.push(path);
    }
    let pending = !queue.requests.is_empty();
    drop(queue);
    if pending {
        let _ = app.emit_to("main", "document-open-pending", ());
        if let Some(window) = app.get_webview_window("main") {
            #[cfg(desktop)]
            let _ = window.unminimize();
            let _ = window.show();
            let _ = window.set_focus();
        }
    }
}

fn launch_document_paths<'a>(
    arguments: &'a [String],
    cwd: &'a Path,
) -> Option<impl Iterator<Item = PathBuf> + 'a> {
    if arguments
        .iter()
        .any(|argument| argument == crate::document_root_instance::DOCUMENT_ROOT_INSTANCE_FLAG)
    {
        return None;
    }
    Some(
        arguments
            .iter()
            .skip(1)
            .filter_map(move |argument| argument_path(argument, cwd)),
    )
}

pub fn enqueue_arguments(app: &tauri::AppHandle, arguments: &[String], cwd: &Path) {
    if let Some(paths) = launch_document_paths(arguments, cwd) {
        enqueue_paths(app, paths);
    }
}

pub fn capture_startup(app: &tauri::AppHandle) {
    #[cfg(any(target_os = "windows", target_os = "linux"))]
    if let Ok(cwd) = std::env::current_dir() {
        let arguments = tauri::Env::default()
            .args_os
            .into_iter()
            .map(|argument| argument.to_string_lossy().into_owned())
            .collect::<Vec<_>>();
        enqueue_arguments(app, &arguments, &cwd);
    }
    let _ = app;
}

#[tauri::command]
pub fn next_open_document(
    window: tauri::WebviewWindow,
    state: tauri::State<'_, DocumentOpenState>,
) -> Option<OpenDocumentRequest> {
    if window.label() != "main" {
        return None;
    }
    state
        .0
        .lock()
        .unwrap_or_else(|error| error.into_inner())
        .requests
        .front()
        .cloned()
}

#[tauri::command]
pub fn acknowledge_open_document(
    window: tauri::WebviewWindow,
    state: tauri::State<'_, DocumentOpenState>,
    id: u64,
) {
    if window.label() != "main" {
        return;
    }
    state
        .0
        .lock()
        .unwrap_or_else(|error| error.into_inner())
        .acknowledge(id);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn preserves_requests_until_acknowledged_and_deduplicates_pending_paths() {
        let directory = tempfile::tempdir().unwrap();
        let first = directory.path().join("中文 one.md");
        let second = directory.path().join("two.markdown");
        let mut queue = OpenQueue::default();
        queue.push(first.clone());
        queue.push(first.clone());
        queue.push(second);
        assert_eq!(queue.requests.len(), 2);
        let id = queue.requests.front().unwrap().id;
        queue.acknowledge(id + 1);
        assert_eq!(queue.requests.len(), 2);
        queue.acknowledge(id);
        queue.push(first);
        assert_eq!(queue.requests.len(), 2);
        assert!(queue
            .requests
            .front()
            .unwrap()
            .path
            .ends_with("two.markdown"));
    }

    #[test]
    fn accepts_markdown_paths_and_rejects_directories_or_other_types() {
        let directory = tempfile::tempdir().unwrap();
        assert!(document_path(directory.path().join("missing.MD")).is_some());
        assert!(document_path(directory.path().join("image.png")).is_none());
        assert!(document_path(PathBuf::from("relative.md")).is_none());
        let folder = directory.path().join("folder.md");
        std::fs::create_dir(&folder).unwrap();
        assert!(document_path(folder).is_none());
    }

    #[test]
    fn document_root_instance_arguments_do_not_become_document_requests() {
        let directory = tempfile::tempdir().unwrap();
        let arguments = [
            "ink",
            "--ink-document-root-instance",
            "document-root.md",
            "--ink-document-root-color",
            "red",
        ]
        .map(String::from);
        assert!(launch_document_paths(&arguments, directory.path()).is_none());
    }

    #[test]
    fn ordinary_launch_arguments_keep_markdown_filtering_urls_and_deduplication() {
        let directory = tempfile::tempdir().unwrap();
        let unicode_path = directory.path().join("中文 # percent%.markdown");
        let arguments = vec![
            "ink".to_string(),
            "one.md".to_string(),
            tauri::Url::from_file_path(&unicode_path)
                .unwrap()
                .to_string(),
            "image.png".to_string(),
            "--help".to_string(),
            "one.md".to_string(),
        ];
        let mut queue = OpenQueue::default();
        for path in launch_document_paths(&arguments, directory.path()).unwrap() {
            queue.push(path);
        }
        assert_eq!(
            queue
                .requests
                .iter()
                .map(|request| request.path.clone())
                .collect::<Vec<_>>(),
            [directory.path().join("one.md"), unicode_path]
                .map(|path| path.to_str().unwrap().to_string())
        );
    }

    #[test]
    fn retired_instance_switch_does_not_control_document_request_isolation() {
        let directory = tempfile::tempdir().unwrap();
        let arguments = ["ink", "--ink-vault-instance", "ordinary.md"].map(String::from);
        let paths = launch_document_paths(&arguments, directory.path()).unwrap();
        assert_eq!(
            paths.collect::<Vec<_>>(),
            [directory.path().join("ordinary.md")]
        );
    }

    #[test]
    fn decodes_file_urls_and_resolves_relative_arguments() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("中文 # percent%.md");
        let url = tauri::Url::from_file_path(&path).unwrap();
        assert_eq!(argument_path(url.as_str(), directory.path()), Some(path));
        assert_eq!(
            argument_path("one.md", directory.path()),
            Some(directory.path().join("one.md"))
        );
        assert!(argument_path("ink://vault/one.md", directory.path()).is_none());
        assert!(argument_path("--help", directory.path()).is_none());
    }
}
