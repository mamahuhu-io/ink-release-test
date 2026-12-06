use crate::document_drafts::{DraftContent, DraftOwner, DraftSnapshot, DraftStore};
use crate::draft_runtime::{editor_window, DraftSessions};
use tauri::{Manager, State, WebviewWindow};

fn store(window: &WebviewWindow) -> Result<DraftStore, String> {
    editor_window(window.label())?;
    let directory = window
        .app_handle()
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?;
    std::fs::create_dir_all(&directory).map_err(|error| error.to_string())?;
    DraftStore::open(&directory)
}

fn live(window: &WebviewWindow, owner: &DraftOwner) -> bool {
    if owner.process_id == std::process::id() {
        return window
            .app_handle()
            .get_webview_window(&owner.window_label)
            .is_some();
    }
    !crate::document_location_lock::process_exited(owner.process_id)
}

#[tauri::command]
pub fn create_document_draft(
    window: WebviewWindow,
    sessions: State<'_, DraftSessions>,
    source: DraftContent,
) -> Result<DraftSnapshot, String> {
    sessions.create(&store(&window)?, window.label(), source)
}

#[tauri::command]
pub fn restore_document_drafts(
    window: WebviewWindow,
    sessions: State<'_, DraftSessions>,
) -> Result<Vec<DraftSnapshot>, String> {
    let store = store(&window)?;
    let mut restored = Vec::new();
    for snapshot in store.list()? {
        match sessions.claim(&store, window.label(), &snapshot.id, |owner| {
            live(&window, owner)
        }) {
            Ok(snapshot) => {
                let snapshot = crate::draft_files::restore_pending_source(
                    &store,
                    &sessions,
                    window.label(),
                    &snapshot.id,
                )?;
                allow_draft_assets(&window, &sessions, &store, &snapshot.id)?;
                restored.push(snapshot);
            }
            Err(error) if error == "DRAFT_OWNED" => (),
            Err(error) => return Err(error),
        }
    }
    Ok(restored)
}

fn allow_draft_assets(
    window: &WebviewWindow,
    sessions: &DraftSessions,
    store: &DraftStore,
    id: &str,
) -> Result<(), String> {
    let paths = sessions.with_lease(window.label(), id, |lease| {
        store.transaction(lease, |draft, _| crate::draft_attachments::paths(draft))
    })?;
    for path in paths {
        window
            .app_handle()
            .asset_protocol_scope()
            .allow_file(path)
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn write_document_draft(
    window: WebviewWindow,
    sessions: State<'_, DraftSessions>,
    id: String,
    expected: u64,
    source: DraftContent,
) -> Result<DraftSnapshot, String> {
    sessions.write(&store(&window)?, window.label(), &id, expected, source)
}

#[tauri::command]
pub fn close_document_draft(
    window: WebviewWindow,
    sessions: State<'_, DraftSessions>,
    files: State<'_, crate::draft_files::DraftFiles>,
    id: String,
) -> Result<(), String> {
    if files.close_saved(&store(&window)?, window.label(), &id)? {
        return Ok(());
    }
    sessions.close(&store(&window)?, window.label(), &id)
}

#[tauri::command]
pub fn maintain_document_draft(
    window: WebviewWindow,
    sessions: State<'_, DraftSessions>,
    id: String,
) -> Result<(), String> {
    sessions.maintain(&store(&window)?, window.label(), &id)
}

#[tauri::command]
pub(crate) fn prepare_document_draft_save(
    window: WebviewWindow,
    sessions: State<'_, DraftSessions>,
    files: State<'_, crate::draft_files::DraftFiles>,
    id: String,
    path: String,
) -> Result<crate::draft_files::Prepared, String> {
    let canonical = crate::document_access::authorized_file(&path, true)
        .ok_or("DOCUMENT_PATH_NOT_AUTHORIZED")?;
    files.prepare(&store(&window)?, &sessions, window.label(), &id, canonical)
}
#[tauri::command]
pub(crate) fn export_document_draft_assets(
    window: WebviewWindow,
    sessions: State<'_, DraftSessions>,
    files: State<'_, crate::draft_files::DraftFiles>,
    id: String,
    urls: Vec<String>,
) -> Result<Vec<crate::draft_attachments::Link>, String> {
    files.export(&store(&window)?, &sessions, window.label(), &id, &urls)
}
#[tauri::command]
pub(crate) fn commit_document_draft_save(
    window: WebviewWindow,
    sessions: State<'_, DraftSessions>,
    files: State<'_, crate::draft_files::DraftFiles>,
    request: crate::draft_files::SaveRequest,
) -> Result<(), String> {
    files.commit(&store(&window)?, &sessions, window.label(), request)
}
#[tauri::command]
pub(crate) fn finish_document_draft_save(
    window: WebviewWindow,
    sessions: State<'_, DraftSessions>,
    files: State<'_, crate::draft_files::DraftFiles>,
    id: String,
    token: String,
    revision: u64,
) -> Result<crate::file_index::FileEntry, String> {
    let entry = files.finish(
        &store(&window)?,
        &sessions,
        window.label(),
        &id,
        &token,
        revision,
    )?;
    if let Err(error) = crate::document_assets::sync(window.app_handle(), &entry.path) {
        log::warn!("Saved document asset scope: {error}");
    }
    Ok(entry)
}
#[tauri::command]
pub(crate) fn write_managed_document(
    window: WebviewWindow,
    files: State<'_, crate::draft_files::DraftFiles>,
    id: String,
    expected: u64,
    source: DraftContent,
) -> Result<DraftSnapshot, String> {
    files.write(window.label(), &id, expected, source)
}
#[tauri::command]
pub(crate) fn stage_document_draft_asset(
    window: WebviewWindow,
    sessions: State<'_, DraftSessions>,
    files: State<'_, crate::draft_files::DraftFiles>,
    id: String,
    data: String,
) -> Result<crate::draft_attachments::Asset, String> {
    let store = store(&window)?;
    let asset = if files.is_bound(window.label(), &id)? {
        store.archive(&id, |draft| crate::draft_attachments::stage(draft, &data))?
    } else {
        sessions.with_lease(window.label(), &id, |lease| {
            store.transaction(lease, |draft, _| {
                crate::draft_attachments::stage(draft, &data)
            })
        })?
    };
    window
        .app_handle()
        .asset_protocol_scope()
        .allow_file(&asset.path)
        .map_err(|e| e.to_string())?;
    Ok(asset)
}
#[tauri::command]
pub(crate) fn register_document_draft_asset(
    window: WebviewWindow,
    sessions: State<'_, DraftSessions>,
    files: State<'_, crate::draft_files::DraftFiles>,
    id: String,
    asset: String,
    url: String,
) -> Result<(), String> {
    let store = store(&window)?;
    if files.is_bound(window.label(), &id)? {
        return store.archive(&id, |draft| {
            crate::draft_attachments::register(draft, &asset, &url)
        });
    }
    sessions.with_lease(window.label(), &id, |lease| {
        store.transaction(lease, |draft, _| {
            crate::draft_attachments::register(draft, &asset, &url)
        })
    })
}
#[tauri::command]
pub(crate) fn document_draft_save_hint(
    window: WebviewWindow,
    sessions: State<'_, DraftSessions>,
    files: State<'_, crate::draft_files::DraftFiles>,
    id: String,
) -> Result<Option<String>, String> {
    files.hint(&store(&window)?, &sessions, window.label(), &id)
}

#[tauri::command]
pub fn discard_document_draft(
    window: WebviewWindow,
    sessions: State<'_, DraftSessions>,
    id: String,
    expected: u64,
) -> Result<(), String> {
    sessions.discard(&store(&window)?, window.label(), &id, expected)
}

#[tauri::command]
pub(crate) fn recover_document_draft_assets(
    window: WebviewWindow,
    original: String,
    destination: String,
    urls: Vec<String>,
) -> Result<Vec<crate::draft_attachments::Link>, String> {
    editor_window(window.label())?;
    let original = crate::document_access::authorized_file(&original, true)
        .ok_or("DOCUMENT_PATH_NOT_AUTHORIZED")?;
    let destination = crate::document_access::authorized_file(&destination, true)
        .ok_or("DOCUMENT_PATH_NOT_AUTHORIZED")?;
    crate::draft_files::recover_assets(&store(&window)?, &original, &destination, &urls)
}
