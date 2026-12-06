use serde::Serialize;
use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use tauri::Emitter;
mod package;
pub(crate) mod package_commands;
#[cfg(test)]
mod package_tests;

const MAX_THEME_BYTES: usize = 131_072;
const BUILTIN_IDS: [&str; 3] = ["default", "ink-paper", "ink-midnight"];

#[derive(Serialize)]
pub struct ThemeLibrary {
    selected: String,
    documents: Vec<String>,
    rejected: usize,
}

fn valid_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 64
        && id.starts_with(|c: char| c.is_ascii_lowercase())
        && id
            .bytes()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'-')
}

fn theme_dir() -> Result<PathBuf, String> {
    crate::settings::preferred_app_config_path("themes")
}

fn read_limited(path: &Path) -> Result<String, String> {
    let metadata = fs::symlink_metadata(path).map_err(|_| "theme_read_failed")?;
    if !metadata.is_file() || metadata.len() > MAX_THEME_BYTES as u64 {
        return Err("invalid_theme_file".into());
    }
    let mut text = String::new();
    fs::File::open(path)
        .map_err(|_| "theme_read_failed")?
        .take(MAX_THEME_BYTES as u64 + 1)
        .read_to_string(&mut text)
        .map_err(|_| "theme_read_failed")?;
    if text.len() > MAX_THEME_BYTES {
        return Err("theme_too_large".into());
    }
    Ok(text)
}

fn validate_document(id: &str, content: &str) -> Result<(), String> {
    if !valid_id(id) || BUILTIN_IDS.contains(&id) || content.len() > MAX_THEME_BYTES {
        return Err("invalid_theme".into());
    }
    let value: serde_json::Value = serde_json::from_str(content).map_err(|_| "invalid_theme")?;
    if value["id"].as_str() != Some(id) || value["schemaVersion"].as_u64() != Some(1) {
        return Err("invalid_theme".into());
    }
    Ok(())
}

fn atomic_write(path: &Path, content: &str, overwrite: bool) -> Result<(), String> {
    let parent = path.parent().ok_or("invalid_theme_path")?;
    fs::create_dir_all(parent).map_err(|_| "theme_write_failed")?;
    let mut temp = tempfile::NamedTempFile::new_in(parent).map_err(|_| "theme_write_failed")?;
    temp.write_all(content.as_bytes())
        .map_err(|_| "theme_write_failed")?;
    temp.as_file()
        .sync_all()
        .map_err(|_| "theme_write_failed")?;
    let result = if overwrite {
        temp.persist(path)
    } else {
        temp.persist_noclobber(path)
    };
    result
        .map(|_| ())
        .map_err(|_| "theme_write_failed_or_duplicate".into())
}

fn save_theme_at(dir: &Path, id: &str, content: &str) -> Result<(), String> {
    validate_document(id, content)?;
    atomic_write(&dir.join(format!("{id}.json")), content, false)
}

fn select_theme_at(dir: &Path, id: &str) -> Result<(), String> {
    if !valid_id(id) {
        return Err("invalid_theme_id".into());
    }
    if !BUILTIN_IDS.contains(&id) {
        if dir.join(format!("{id}.json")).is_file() {
            validate_document(id, &read_limited(&dir.join(format!("{id}.json")))?)?;
        } else {
            package::load_at(dir, id)?;
        }
    }
    atomic_write(&dir.join("selected.txt"), id, true)
}

fn library_at(dir: &Path) -> Result<ThemeLibrary, String> {
    let mut result = ThemeLibrary {
        selected: read_limited(&dir.join("selected.txt")).unwrap_or_else(|_| "default".into()),
        documents: Vec::new(),
        rejected: 0,
    };
    if !dir.exists() {
        return Ok(result);
    }
    let mut paths: Vec<PathBuf> = fs::read_dir(dir)
        .map_err(|_| "theme_read_failed")?
        .filter_map(|entry| entry.ok().map(|entry| entry.path()))
        .filter(|path| path.extension().is_some_and(|ext| ext == "json"))
        .collect();
    paths.sort();
    for path in paths {
        let id = path
            .file_stem()
            .and_then(|name| name.to_str())
            .unwrap_or_default();
        match read_limited(&path).and_then(|content| {
            validate_document(id, &content)?;
            Ok(content)
        }) {
            Ok(content) => result.documents.push(content),
            Err(_) => result.rejected += 1,
        }
    }
    package_commands::append_packages(dir, &mut result)?;
    Ok(result)
}

fn notify(app: &tauri::AppHandle) {
    if app.emit("ink:theme-library-changed", ()).is_err() {
        log::warn!("Theme saved; cross-window notification unavailable");
    }
}

#[tauri::command]
pub fn get_theme_library() -> Result<ThemeLibrary, String> {
    library_at(&theme_dir()?)
}

#[tauri::command]
pub fn read_theme_import(path: String) -> Result<String, String> {
    let path = Path::new(&path);
    if !path
        .extension()
        .is_some_and(|ext| ext.eq_ignore_ascii_case("json"))
    {
        return Err("invalid_theme_file".into());
    }
    read_limited(path)
}

#[tauri::command]
pub fn install_theme(app: tauri::AppHandle, id: String, content: String) -> Result<(), String> {
    save_theme_at(&theme_dir()?, &id, &content)?;
    notify(&app);
    Ok(())
}

#[tauri::command]
pub fn select_theme(app: tauri::AppHandle, id: String) -> Result<(), String> {
    select_theme_at(&theme_dir()?, &id)?;
    notify(&app);
    Ok(())
}

#[tauri::command]
pub fn get_theme_directory() -> Result<String, String> {
    let dir = theme_dir()?;
    fs::create_dir_all(&dir).map_err(|_| "theme_write_failed")?;
    Ok(dir.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn open_theme_directory(app: tauri::AppHandle) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    app.opener()
        .open_path(get_theme_directory()?, None::<String>)
        .map_err(|_| "theme_open_failed".into())
}

#[cfg(test)]
mod tests;
