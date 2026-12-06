use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use crate::app_config::{preferred_app_config_path, resolve_existing_or_preferred_app_config_path};
use crate::commands::expand_tilde;

const LOCATIONS_FILE: &str = "document-locations.json";

use crate::document_location_lock as lock;

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(deny_unknown_fields)]
pub struct RecentFolder {
    pub label: String,
    pub path: String,
    #[serde(
        default,
        rename = "shortLabel",
        skip_serializing_if = "Option::is_none"
    )]
    pub short_label: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub color: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
#[serde(deny_unknown_fields)]
pub struct DocumentLocations {
    pub recent_folders: Vec<RecentFolder>,
    pub selected_root: Option<String>,
}

fn load_at(path: &Path) -> Result<DocumentLocations, String> {
    match fs::read_to_string(path) {
        Ok(content) => serde_json::from_str(&content)
            .map_err(|error| format!("Failed to parse document locations: {error}")),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            Ok(DocumentLocations::default())
        }
        Err(error) => Err(format!("Failed to read document locations: {error}")),
    }
}

fn save_at(path: &Path, locations: &DocumentLocations) -> Result<(), String> {
    let parent = path
        .parent()
        .ok_or("Document locations need a parent directory")?;
    fs::create_dir_all(parent).map_err(|error| format!("Cannot create app directory: {error}"))?;
    let mut temporary = tempfile::NamedTempFile::new_in(parent)
        .map_err(|error| format!("Cannot create document locations file: {error}"))?;
    serde_json::to_writer_pretty(&mut temporary, locations)
        .map_err(|error| format!("Cannot serialize document locations: {error}"))?;
    temporary
        .flush()
        .map_err(|error| format!("Cannot flush document locations: {error}"))?;
    temporary
        .persist(path)
        .map_err(|error| format!("Cannot save document locations: {error}"))?;
    Ok(())
}

fn normalized_path(value: &str) -> String {
    let expanded = expand_tilde(value).into_owned();
    fs::canonicalize(&expanded)
        .unwrap_or_else(|_| PathBuf::from(&expanded))
        .to_string_lossy()
        .into_owned()
}

fn normalize_locations(mut locations: DocumentLocations) -> DocumentLocations {
    let mut seen = HashSet::new();
    for folder in &mut locations.recent_folders {
        folder.path = normalized_path(&folder.path);
        folder.color = folder
            .color
            .as_deref()
            .and_then(crate::workspace_colors::normalize);
    }
    locations
        .recent_folders
        .retain(|folder| !folder.path.trim().is_empty() && seen.insert(folder.path.clone()));
    locations.selected_root = locations.selected_root.map(|path| normalized_path(&path));
    locations
}

fn apply_instance_selection(mut locations: DocumentLocations) -> DocumentLocations {
    if let Some(launch) = crate::document_root_instance::current_launch() {
        locations.selected_root = Some(launch.document_root_path.to_string_lossy().into_owned());
    }
    if let Some(path) = locations.selected_root.as_deref() {
        crate::document_access::remember_directory(path);
    }
    locations
}

pub fn load_document_locations() -> Result<DocumentLocations, String> {
    let path = resolve_existing_or_preferred_app_config_path(LOCATIONS_FILE)?;
    load_at(&path)
        .map(normalize_locations)
        .map(apply_instance_selection)
}

fn verify_expected_locations(
    current: &DocumentLocations,
    expected_folders: Vec<RecentFolder>,
    selection_condition: Option<String>,
) -> Result<(), String> {
    let expected = normalize_locations(DocumentLocations {
        recent_folders: expected_folders,
        selected_root: None,
    });
    if current.recent_folders != expected.recent_folders {
        return Err("DOCUMENT_LOCATIONS_CONFLICT".into());
    }
    if selection_condition.is_some_and(|path| current.selected_root != Some(normalized_path(&path)))
    {
        return Err("DOCUMENT_LOCATIONS_CONFLICT".into());
    }
    Ok(())
}

fn acquire_write_lock() -> Result<(PathBuf, lock::LocationLock), String> {
    let path = preferred_app_config_path(LOCATIONS_FILE)?;
    let parent = path
        .parent()
        .ok_or("Document locations need a parent directory")?;
    fs::create_dir_all(parent).map_err(|error| format!("Cannot create app directory: {error}"))?;
    let guard = lock::LocationLock::acquire(&path)?;
    Ok((path, guard))
}

pub fn save_document_locations(
    locations: &DocumentLocations,
    expected_folders: Vec<RecentFolder>,
    update_selection: bool,
    selection_condition: Option<String>,
) -> Result<DocumentLocations, String> {
    let (path, _lock) = acquire_write_lock()?;
    let current_path = resolve_existing_or_preferred_app_config_path(LOCATIONS_FILE)?;
    let current = normalize_locations(load_at(&current_path)?);
    verify_expected_locations(&current, expected_folders, selection_condition)?;
    let mut next = normalize_locations(locations.clone());
    if !update_selection || crate::document_root_instance::is_separate_document_root_instance() {
        next.selected_root = current.selected_root;
    }
    save_at(&path, &next)?;
    Ok(apply_instance_selection(next))
}

#[cfg(test)]
#[path = "document_locations_tests.rs"]
mod tests;
