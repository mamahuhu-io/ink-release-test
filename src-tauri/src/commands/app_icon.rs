#[cfg(desktop)]
#[tauri::command]
pub fn update_app_icon(app_handle: tauri::AppHandle, theme_mode: String) -> Result<(), String> {
    crate::app_icon::update_app_icon_for_theme(&app_handle, &theme_mode)
}

#[cfg(mobile)]
#[tauri::command]
pub fn update_app_icon(_theme_mode: String) -> Result<(), String> {
    Ok(())
}

#[cfg(desktop)]
#[tauri::command]
pub fn open_document_root_in_new_window(
    document_root_path: String,
    document_root_color: Option<String>,
) -> Result<(), String> {
    crate::document_root_instance::open_document_root_in_new_window(
        std::path::Path::new(&document_root_path),
        document_root_color.as_deref(),
    )
}

#[cfg(mobile)]
#[tauri::command]
pub fn open_document_root_in_new_window(
    _document_root_path: String,
    _document_root_color: Option<String>,
) -> Result<(), String> {
    Err("Separate windows for document folders are not available on mobile".to_string())
}
