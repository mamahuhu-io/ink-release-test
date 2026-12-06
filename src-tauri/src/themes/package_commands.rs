use super::{notify, package, read_limited, theme_dir, valid_id, ThemeLibrary};
use package::ThemePackageData;
use std::collections::BTreeSet;
use std::fs;
use std::path::Path;
use std::sync::Mutex;

static PACKAGE_WRITE: Mutex<()> = Mutex::new(());

pub(super) fn append_packages(dir: &Path, result: &mut ThemeLibrary) -> Result<(), String> {
    let mut ids = BTreeSet::new();
    for entry in fs::read_dir(dir)
        .map_err(|_| "theme_read_failed")?
        .flatten()
    {
        let name = entry.file_name().to_string_lossy().into_owned();
        let id = name
            .strip_prefix('.')
            .and_then(|s| s.strip_suffix(".backup"))
            .unwrap_or(&name);
        if valid_id(id) && entry.file_type().is_ok_and(|t| t.is_dir()) {
            ids.insert(id.to_string());
        }
    }
    for id in ids {
        let path = package::package_path(dir, &id)?.join("theme.json");
        match read_limited(&path) {
            Ok(content) => result.documents.push(content),
            Err(_) => result.rejected += 1,
        }
    }
    Ok(())
}

#[tauri::command]
pub fn read_theme_package(path: String) -> Result<ThemePackageData, String> {
    package::read_directory(Path::new(&path))
}

#[tauri::command]
pub fn read_installed_theme_package(id: String) -> Result<ThemePackageData, String> {
    let _guard = PACKAGE_WRITE.lock().map_err(|_| "theme_busy")?;
    package::load_at(&theme_dir()?, &id)
}

#[tauri::command]
pub fn install_theme_package(
    app: tauri::AppHandle,
    data: ThemePackageData,
    replace: bool,
) -> Result<(), String> {
    let _guard = PACKAGE_WRITE.lock().map_err(|_| "theme_busy")?;
    package::install_at(&theme_dir()?, &data, replace)?;
    notify(&app);
    Ok(())
}
