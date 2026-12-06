use super::*;

#[test]
fn absent_state_is_empty_and_malformed_state_fails() {
    let directory = tempfile::tempdir().unwrap();
    let path = directory.path().join(LOCATIONS_FILE);
    assert_eq!(load_at(&path).unwrap(), DocumentLocations::default());
    fs::write(&path, "not JSON").unwrap();
    assert!(load_at(&path)
        .unwrap_err()
        .contains("parse document locations"));
}

#[test]
fn saves_and_replaces_state_without_reading_legacy_files() {
    let directory = tempfile::tempdir().unwrap();
    let legacy = directory.path().join("vaults.json");
    fs::write(&legacy, "legacy content remains unchanged").unwrap();
    let path = directory.path().join("app").join(LOCATIONS_FILE);
    let mut state = DocumentLocations::default();
    save_at(&path, &state).unwrap();
    state.selected_root = Some("/documents".into());
    save_at(&path, &state).unwrap();
    assert_eq!(load_at(&path).unwrap(), state);
    assert_eq!(
        fs::read_to_string(legacy).unwrap(),
        "legacy content remains unchanged"
    );
}

#[test]
fn normalizes_colors_and_deduplicates_directory_identity() {
    let directory = tempfile::tempdir().unwrap();
    let path = directory.path().to_string_lossy().into_owned();
    let folder = RecentFolder {
        label: "Documents".into(),
        path: path.clone(),
        color: Some(" Green ".into()),
        ..RecentFolder::default()
    };
    let state = normalize_locations(DocumentLocations {
        recent_folders: vec![folder.clone(), folder],
        selected_root: Some(path),
    });
    assert_eq!(state.recent_folders.len(), 1);
    assert_eq!(state.recent_folders[0].color.as_deref(), Some("green"));
    assert_eq!(
        state.selected_root.as_deref(),
        Some(state.recent_folders[0].path.as_str())
    );
}
