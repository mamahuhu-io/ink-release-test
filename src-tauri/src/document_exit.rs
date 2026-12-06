use crate::document_exit_sequence::{Coordinator, Decision, Step};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Mutex,
};
use std::time::Duration;
use tauri::{Emitter, Manager};

#[cfg(target_os = "macos")]
mod macos;

pub(crate) fn setup(app: &tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    #[cfg(target_os = "macos")]
    macos::install(app.handle())?;
    #[cfg(not(target_os = "macos"))]
    let _ = app;
    Ok(())
}

fn should_coordinate_exit(code: Option<i32>, approved: bool) -> bool {
    code != Some(tauri::RESTART_EXIT_CODE) && !approved
}

fn editor_window_labels<'a>(labels: impl IntoIterator<Item = &'a str>) -> Vec<String> {
    labels
        .into_iter()
        .filter(|label| *label == "main" || label.starts_with("document-"))
        .map(str::to_owned)
        .collect()
}

#[derive(Default)]
pub struct DocumentExitState {
    request: Mutex<Coordinator>,
    approved: AtomicBool,
}

pub fn handle_exit(app: &tauri::AppHandle, event: &tauri::RunEvent) {
    if let tauri::RunEvent::WindowEvent {
        label,
        event: tauri::WindowEvent::Destroyed,
        ..
    } = event
    {
        if let Err(error) = collect_closed_window(app, label) {
            log::warn!("Closed window recovery retained: {error}");
        }
        return;
    }
    let tauri::RunEvent::ExitRequested { api, code, .. } = event else {
        return;
    };
    let state = app.state::<DocumentExitState>();
    if !should_coordinate_exit(*code, state.approved.load(Ordering::Acquire)) {
        return;
    }
    api.prevent_exit();
    let Ok(mut pending) = state.request.lock() else {
        return;
    };
    let Some((id, first)) = pending.begin(editor_labels(app)) else {
        return;
    };
    drop(pending);
    crate::git::sync_runtime::runtime().begin_shutdown();
    if let Err(error) = app.emit("document-exit-started", id) {
        cancel_exit(app, id);
        log::warn!("{error}");
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        if let Err(error) = dispatch_step(&app, id, first).await {
            cancel_exit(&app, id);
            log::warn!("{error}");
        }
    });
}
fn collect_closed_window(app: &tauri::AppHandle, label: &str) -> Result<(), String> {
    if crate::draft_runtime::editor_window(label).is_err() {
        return Ok(());
    }
    let Some(files) = app.try_state::<crate::draft_files::DraftFiles>() else {
        return Ok(());
    };
    if files.bound_ids(label)?.is_empty() {
        return Ok(());
    }
    let directory = app.path().app_data_dir().map_err(|e| e.to_string())?;
    files.close_window(
        &crate::document_drafts::DraftStore::open(&directory)?,
        label,
    )
}
fn editor_labels(app: &tauri::AppHandle) -> Vec<String> {
    editor_window_labels(app.webview_windows().keys().map(String::as_str))
}
fn cancel_exit(app: &tauri::AppHandle, id: u64) {
    let state = app.state::<DocumentExitState>();
    let Ok(mut pending) = state.request.lock() else {
        return;
    };
    if pending.cancel(id) {
        drop(pending);
        crate::git::sync_runtime::runtime().resume();
        let _ = app.emit("document-exit-cancelled", id);
    }
}
async fn drain_git(app: &tauri::AppHandle, id: u64) -> Result<(), String> {
    let idle = tauri::async_runtime::spawn_blocking(|| {
        crate::git::sync_runtime::runtime().wait_idle(Duration::from_secs(10))
    })
    .await
    .unwrap_or(false);
    if !idle {
        cancel_exit(app, id);
        return Err("git-sync-exit-pending".into());
    }
    Ok(())
}
fn request_is_current(app: &tauri::AppHandle, id: u64) -> bool {
    app.state::<DocumentExitState>()
        .request
        .lock()
        .is_ok_and(|request| request.current(id))
}
async fn dispatch_step(app: &tauri::AppHandle, id: u64, step: Step) -> Result<(), String> {
    if matches!(step, Step::Commit(_) | Step::Done) {
        drain_git(app, id).await?;
    }
    if !request_is_current(app, id) {
        return Ok(());
    }
    match step {
        Step::Prepare(label) => prompt_window(app, &label, "document-save-before-exit", id),
        Step::Commit(label) => prompt_window(app, &label, "document-commit-before-exit", id),
        Step::Done => finish_exit(app, id),
        Step::Ignored => Ok(()),
    }
}
fn prompt_window(app: &tauri::AppHandle, label: &str, event: &str, id: u64) -> Result<(), String> {
    let window = app
        .get_webview_window(label)
        .ok_or("DOCUMENT_EXIT_WINDOW_MISSING")?;
    window.set_focus().map_err(|e| e.to_string())?;
    app.emit_to(label, event, id).map_err(|e| e.to_string())
}
fn finish_exit(app: &tauri::AppHandle, id: u64) -> Result<(), String> {
    let state = app.state::<DocumentExitState>();
    let mut pending = state.request.lock().map_err(|e| e.to_string())?;
    match pending.finish(id, &editor_labels(app)) {
        Ok(false) => return Ok(()),
        Err(error) => {
            drop(pending);
            cancel_exit(app, id);
            return Err(error);
        }
        Ok(true) => (),
    }
    state.approved.store(true, Ordering::Release);
    drop(pending);
    app.exit(0);
    Ok(())
}
async fn acknowledge(
    window: tauri::WebviewWindow,
    saved: bool,
    request_id: u64,
    committing: bool,
) -> Result<(), String> {
    let app = window.app_handle();
    let decision = app
        .state::<DocumentExitState>()
        .request
        .lock()
        .map_err(|e| e.to_string())?
        .acknowledge(request_id, window.label(), committing, saved);
    let step = match decision {
        Decision::Ignore => return Ok(()),
        Decision::Cancel => {
            cancel_exit(app, request_id);
            return Ok(());
        }
        Decision::Advance(step) => step,
    };
    if let Err(error) = dispatch_step(app, request_id, step).await {
        cancel_exit(app, request_id);
        return Err(error);
    }
    Ok(())
}
#[tauri::command]
pub async fn document_exit_ready(
    window: tauri::WebviewWindow,
    saved: bool,
    request_id: u64,
) -> Result<(), String> {
    acknowledge(window, saved, request_id, false).await
}
#[tauri::command]
pub async fn document_exit_committed(
    window: tauri::WebviewWindow,
    saved: bool,
    request_id: u64,
) -> Result<(), String> {
    acknowledge(window, saved, request_id, true).await
}

#[cfg(test)]
mod tests {
    #[test]
    fn native_quit_with_zero_exit_code_still_requires_cleanup() {
        assert!(super::should_coordinate_exit(Some(0), false));
        assert!(super::should_coordinate_exit(None, false));
        assert!(!super::should_coordinate_exit(Some(0), true));
    }

    #[test]
    fn selects_current_main_and_detached_document_labels_only() {
        assert_eq!(
            super::editor_window_labels([
                "main",
                "document-1",
                "ai-workspace",
                "document-2",
                "note-1"
            ]),
            ["main", "document-1", "document-2"]
        );
    }
}
