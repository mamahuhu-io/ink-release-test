use super::{atomic_write, read_limited, valid_id, BUILTIN_IDS};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};

const MAX_PACKAGE: usize = 100 * 1024 * 1024;
const MAX_FONT: usize = 30 * 1024 * 1024;

#[derive(Clone, Deserialize, Serialize)]
pub struct ThemePackageData {
    pub manifest: String,
    pub assets: BTreeMap<String, String>,
}

fn manifest_value(text: &str) -> Result<serde_json::Value, String> {
    if text.len() > 131_072 {
        return Err("theme_too_large".into());
    }
    let value: serde_json::Value = serde_json::from_str(text).map_err(|_| "invalid_theme")?;
    let id = value["id"].as_str().ok_or("invalid_theme_id")?;
    if value["schemaVersion"] != 2 || !valid_id(id) || BUILTIN_IDS.contains(&id) {
        return Err("invalid_theme_package".into());
    }
    Ok(value)
}

fn resource_path(value: &serde_json::Value, font: bool) -> Result<String, String> {
    let path = value.as_str().ok_or("invalid_theme_resource")?;
    let valid_part = |part: &str| {
        part.bytes()
            .next()
            .is_some_and(|b| b.is_ascii_alphanumeric())
            && part
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
    };
    if path.len() > 200 || !path.split('/').all(valid_part) {
        return Err("invalid_theme_resource_path".into());
    }
    let ext = path.rsplit('.').next().unwrap_or("").to_ascii_lowercase();
    let extensions: &[&str] = if font {
        &["woff2", "woff", "ttf", "otf"]
    } else {
        &["css"]
    };
    if !extensions.contains(&ext.as_str()) {
        return Err("invalid_theme_resource_type".into());
    }
    Ok(path.into())
}

fn resources(value: &serde_json::Value) -> Result<BTreeMap<String, usize>, String> {
    let mut result = BTreeMap::new();
    let fonts = value["fonts"].as_array().ok_or("invalid_theme_fonts")?;
    if fonts.len() > 32 {
        return Err("too_many_fonts".into());
    }
    for font in fonts {
        result.insert(resource_path(&font["src"], true)?, MAX_FONT);
    }
    append_styles(value, &mut result)?;
    Ok(result)
}

fn append_styles(
    value: &serde_json::Value,
    result: &mut BTreeMap<String, usize>,
) -> Result<(), String> {
    let Some(styles) = value.get("styles") else {
        return Ok(());
    };
    for (mode, path) in styles.as_object().ok_or("invalid_theme_styles")? {
        if !["editor", "light", "dark"].contains(&mode.as_str()) {
            return Err("invalid_theme_styles".into());
        }
        result.insert(resource_path(path, false)?, 131_072);
    }
    Ok(())
}

fn asset_path(root: &Path, name: &str) -> Result<PathBuf, String> {
    let mut path = root.to_path_buf();
    for part in name.split('/') {
        path.push(part);
        if fs::symlink_metadata(&path)
            .map_err(|_| "theme_asset_missing")?
            .file_type()
            .is_symlink()
        {
            return Err("theme_symlink_not_allowed".into());
        }
    }
    Ok(path)
}

fn read_asset(root: &Path, name: &str, limit: usize) -> Result<Vec<u8>, String> {
    let path = asset_path(root, name)?;
    let metadata = fs::metadata(&path).map_err(|_| "theme_asset_missing")?;
    if !metadata.is_file() || metadata.len() > limit as u64 {
        return Err("theme_asset_too_large".into());
    }
    let mut bytes = Vec::new();
    fs::File::open(path)
        .map_err(|_| "theme_asset_missing")?
        .take(limit as u64 + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "theme_asset_read_failed")?;
    if bytes.len() > limit {
        return Err("theme_asset_too_large".into());
    }
    Ok(bytes)
}

pub(super) fn read_directory(root: &Path) -> Result<ThemePackageData, String> {
    if !fs::symlink_metadata(root)
        .map_err(|_| "theme_directory_missing")?
        .is_dir()
    {
        return Err("invalid_theme_directory".into());
    }
    let manifest = read_limited(&root.join("theme.json"))?;
    let assets = read_resources(root, &manifest)?;
    Ok(ThemePackageData { manifest, assets })
}

fn read_resources(root: &Path, manifest: &str) -> Result<BTreeMap<String, String>, String> {
    let mut assets = BTreeMap::new();
    let mut total = manifest.len();
    for (name, limit) in resources(&manifest_value(manifest)?)? {
        let bytes = read_asset(root, &name, limit)?;
        total += bytes.len();
        if total > MAX_PACKAGE {
            return Err("theme_package_too_large".into());
        }
        assets.insert(name, STANDARD.encode(bytes));
    }
    Ok(assets)
}

fn decode_asset(encoded: &str, limit: usize) -> Result<Vec<u8>, String> {
    if encoded.len() > limit.div_ceil(3) * 4 {
        return Err("theme_asset_too_large".into());
    }
    let bytes = STANDARD
        .decode(encoded)
        .map_err(|_| "invalid_theme_asset")?;
    if bytes.len() > limit {
        return Err("theme_asset_too_large".into());
    }
    Ok(bytes)
}

fn decoded_assets(data: &ThemePackageData) -> Result<BTreeMap<String, Vec<u8>>, String> {
    let expected = resources(&manifest_value(&data.manifest)?)?;
    if expected.len() != data.assets.len() {
        return Err("theme_asset_mismatch".into());
    }
    let mut total = data.manifest.len();
    let mut decoded = BTreeMap::new();
    for (name, limit) in expected {
        let encoded = data.assets.get(&name).ok_or("theme_asset_missing")?;
        let bytes = decode_asset(encoded, limit)?;
        total += bytes.len();
        if total > MAX_PACKAGE {
            return Err("theme_package_too_large".into());
        }
        decoded.insert(name, bytes);
    }
    Ok(decoded)
}

pub(super) fn package_path(dir: &Path, id: &str) -> Result<PathBuf, String> {
    if !valid_id(id) {
        return Err("invalid_theme_id".into());
    }
    let current = dir.join(id);
    let fallback = dir.join(format!(".{id}.backup"));
    if !current.exists() && fallback.is_dir() {
        return Ok(fallback);
    }
    Ok(current)
}

pub(super) fn load_at(dir: &Path, id: &str) -> Result<ThemePackageData, String> {
    let result = read_directory(&package_path(dir, id)?)?;
    if manifest_value(&result.manifest)?["id"] != id {
        return Err("theme_id_mismatch".into());
    }
    Ok(result)
}

fn backup_directory(destination: &Path, backup: &Path, replace: bool) -> Result<(), String> {
    if !destination.exists() {
        return Ok(());
    }
    if !replace {
        return Err("duplicate_theme".into());
    }
    if !fs::symlink_metadata(destination)
        .map_err(|_| "theme_read_failed")?
        .is_dir()
    {
        return Err("invalid_theme_directory".into());
    }
    if backup.exists() {
        fs::remove_dir_all(backup).map_err(|_| "theme_backup_failed")?;
    }
    fs::rename(destination, backup).map_err(|_| "theme_backup_failed".into())
}

fn publish_directory(dir: &Path, id: &str, staged: &Path, replace: bool) -> Result<(), String> {
    let destination = dir.join(id);
    let backup = dir.join(format!(".{id}.backup"));
    backup_directory(&destination, &backup, replace)?;
    if fs::rename(staged, &destination).is_ok() {
        return Ok(());
    }
    if backup.exists() {
        fs::rename(&backup, &destination).map_err(|_| "theme_restore_failed")?;
    }
    Err("theme_install_failed".into())
}

fn stage_assets(root: &Path, decoded: BTreeMap<String, Vec<u8>>) -> Result<(), String> {
    for (name, bytes) in decoded {
        let target = root.join(name);
        fs::create_dir_all(target.parent().ok_or("invalid_theme_path")?)
            .map_err(|_| "theme_write_failed")?;
        fs::write(target, bytes).map_err(|_| "theme_write_failed")?;
    }
    Ok(())
}

fn staging_directory(dir: &Path, id: &str) -> Result<tempfile::TempDir, String> {
    fs::create_dir_all(dir).map_err(|_| "theme_write_failed")?;
    if dir.join(format!("{id}.json")).exists() {
        return Err("duplicate_legacy_theme".into());
    }
    tempfile::Builder::new()
        .prefix(".theme-staging-")
        .tempdir_in(dir)
        .map_err(|_| "theme_write_failed".into())
}

pub(super) fn install_at(dir: &Path, data: &ThemePackageData, replace: bool) -> Result<(), String> {
    let value = manifest_value(&data.manifest)?;
    let id = value["id"].as_str().ok_or("invalid_theme_id")?;
    let decoded = decoded_assets(data)?;
    let staging = staging_directory(dir, id)?;
    atomic_write(&staging.path().join("theme.json"), &data.manifest, false)?;
    stage_assets(staging.path(), decoded)?;
    publish_directory(dir, id, staging.path(), replace)
}
