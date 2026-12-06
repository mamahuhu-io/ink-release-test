use ink_lib::commands;
use ink_lib::document_locations::{DocumentLocations, RecentFolder};
use ink_lib::settings::Settings;
use serde_json::json;
use std::fs;
use std::path::{Path, PathBuf};
use tempfile::TempDir;

struct DocumentFixture {
    temporary: TempDir,
    primary: PathBuf,
    secondary: PathBuf,
    outside: PathBuf,
}

impl DocumentFixture {
    fn new() -> Self {
        let temporary = TempDir::new().unwrap();
        let config = temporary.path().join("config");
        let namespace = config.join("io.mamahuhu.ink");
        fs::create_dir_all(&namespace).unwrap();
        fs::write(
            namespace.join("document-locations.json"),
            r#"{"recent_folders":[],"selected_root":null}"#,
        )
        .unwrap();
        fs::write(namespace.join("settings.json"), "{}").unwrap();
        fs::write(namespace.join("ai-workspace-sessions.json"), "{}").unwrap();
        // This integration executable contains one test. All process settings and
        // cache writes stay inside its disposable directory, never the user's HOME.
        std::env::set_var("XDG_CONFIG_HOME", &config);
        std::env::set_var("INK_APP_CONFIG_NAMESPACE", "io.mamahuhu.ink");
        std::env::set_var("INK_CACHE_DIR", temporary.path().join("cache"));
        let primary = temporary.path().join("Document Root");
        let secondary = temporary.path().join("Other Documents");
        let outside = temporary.path().join("Unregistered");
        for path in [&primary, &secondary, &outside] {
            fs::create_dir(path).unwrap();
        }
        Self {
            temporary,
            primary,
            secondary,
            outside,
        }
    }

    fn locations(&self) -> DocumentLocations {
        DocumentLocations {
            recent_folders: [&self.primary, &self.secondary]
                .into_iter()
                .map(|path| RecentFolder {
                    label: path.file_name().unwrap().to_string_lossy().into_owned(),
                    path: path.to_string_lossy().into_owned(),
                    ..RecentFolder::default()
                })
                .collect(),
            selected_root: Some(self.primary.to_string_lossy().into_owned()),
        }
    }
}

fn register_locations(fixture: &DocumentFixture) {
    assert_eq!(
        commands::load_document_locations().unwrap(),
        DocumentLocations::default()
    );
    commands::save_document_locations(fixture.locations(), vec![], true, None).unwrap();
    let loaded = commands::load_document_locations().unwrap();
    assert_eq!(loaded.recent_folders.len(), 2);
    assert_eq!(
        Path::new(loaded.selected_root.as_ref().unwrap()),
        fixture.primary.canonicalize().unwrap()
    );
    let legacy = fixture
        .temporary
        .path()
        .join("config/io.mamahuhu.ink/vaults.json");
    assert!(!legacy.exists());
}

async fn edit_without_metadata_rewrites(fixture: &DocumentFixture) {
    let path = fixture.primary.join("existing.md");
    let original = "---\ncustom: untouched\n---\n# Existing\n\n原始内容\n";
    commands::create_document_source(path.clone(), original.into(), None).unwrap();
    assert_eq!(
        commands::document_source::read_document_source(path.clone(), None).unwrap(),
        original
    );
    assert!(commands::validate_document_source(path.clone(), original.into(), None).unwrap());
    assert!(commands::create_document_source(path.clone(), "overwrite".into(), None).is_err());
    assert_eq!(fs::read_to_string(&path).unwrap(), original);
    let updated = format!("{original}\nAdded paragraph\n");
    commands::save_document_source(path.clone(), updated.clone(), Some(fixture.primary.clone()))
        .await
        .unwrap();
    assert!(commands::validate_document_source(path.clone(), updated.clone(), None).unwrap());
    assert!(!commands::validate_document_source(path.clone(), original.into(), None).unwrap());
    let entry = commands::read_file_entry(path, None).unwrap();
    assert_eq!(entry.filename, "existing.md");
    assert_eq!(
        fs::read_to_string(fixture.primary.join("existing.md")).unwrap(),
        updated
    );
}

fn enforce_registered_application_roots(fixture: &DocumentFixture) {
    let other = fixture.secondary.join("other.md");
    assert!(commands::create_document_source(
        other.clone(),
        "# Denied".into(),
        Some(fixture.secondary.clone()),
    )
    .is_err());
    let mut locations = commands::load_document_locations().unwrap();
    let expected = locations.recent_folders.clone();
    locations.selected_root = Some(fixture.secondary.to_string_lossy().into_owned());
    commands::save_document_locations(locations, expected, true, None).unwrap();
    let primary = fixture.locations();
    commands::save_document_locations(primary.clone(), primary.recent_folders, true, None).unwrap();
    commands::create_document_source(
        other.clone(),
        "# Other".into(),
        Some(fixture.secondary.clone()),
    )
    .unwrap();
    assert_eq!(
        commands::read_document_source(other.clone(), None).unwrap(),
        "# Other"
    );
    assert_eq!(
        commands::read_document_source(other, Some(fixture.secondary.clone())).unwrap(),
        "# Other"
    );
    let unauthorized = fixture.outside.join("private.md");
    fs::write(&unauthorized, "unchanged").unwrap();
    assert!(
        commands::read_document_source(unauthorized.clone(), Some(fixture.outside.clone()))
            .is_err()
    );
    assert!(commands::create_document_source(
        fixture.primary.join("../escaped.md"),
        "escape".into(),
        Some(fixture.primary.clone())
    )
    .is_err());
    assert_eq!(fs::read_to_string(unauthorized).unwrap(), "unchanged");
    assert!(!fixture.temporary.path().join("escaped.md").exists());
}

async fn index_and_search_selected_documents(fixture: &DocumentFixture) {
    commands::create_folder(fixture.primary.clone(), "nested".into(), None).unwrap();
    assert!(commands::create_folder(fixture.primary.clone(), "nested".into(), None).is_err());
    assert!(commands::create_folder(fixture.primary.clone(), "../escape".into(), None).is_err());
    let entries = commands::list_document_files(fixture.primary.clone())
        .await
        .unwrap();
    assert!(entries.iter().any(|entry| entry.filename == "existing.md"));
    assert!(!entries.iter().any(|entry| entry.filename == "other.md"));
    let folders = commands::list_document_folders(fixture.primary.clone())
        .await
        .unwrap();
    assert!(!folders.is_empty());
    let snapshot = commands::read_document_index_snapshot(fixture.primary.clone())
        .await
        .unwrap()
        .unwrap();
    assert!(snapshot.iter().any(|entry| entry.filename == "existing.md"));
    let found = commands::search_document_files(
        fixture.primary.to_string_lossy().into_owned(),
        "Added paragraph".into(),
        Some(10),
        Some(true),
    )
    .await
    .unwrap();
    assert_eq!(found.results.len(), 1);
}

fn remove_history_without_deleting_documents(fixture: &DocumentFixture) {
    let mut locations = commands::load_document_locations().unwrap();
    let expected = locations.recent_folders.clone();
    locations
        .recent_folders
        .retain(|folder| Path::new(&folder.path) == fixture.primary.canonicalize().unwrap());
    commands::save_document_locations(locations, expected, true, None).unwrap();
    let other = fixture.secondary.join("other.md");
    assert_eq!(
        commands::read_document_source(other.clone(), Some(fixture.secondary.clone())).unwrap(),
        "# Other"
    );
    assert_eq!(fs::read_to_string(other).unwrap(), "# Other");
    let disposable = fixture.primary.join("delete.md");
    commands::create_document_source(disposable.clone(), "temporary".into(), None).unwrap();
    commands::delete_document(disposable.clone()).unwrap();
    assert!(!disposable.exists());
    let batch = fixture.primary.join("batch.md");
    commands::create_document_source(batch.clone(), "temporary".into(), None).unwrap();
    assert_eq!(
        commands::batch_delete_documents(vec![batch.clone()])
            .unwrap()
            .len(),
        1
    );
    assert!(!batch.exists());
    assert!(fixture.primary.join("existing.md").exists());
}

fn preserve_independent_preferences_and_sessions() {
    let settings = Settings {
        ui_language: Some("zh-CN".into()),
        ..Settings::default()
    };
    commands::save_settings(settings).unwrap();
    let sessions = json!({"conversation": {"messages": []}});
    commands::save_ai_workspace_sessions(sessions.clone()).unwrap();
    commands::save_document_locations(
        DocumentLocations::default(),
        commands::load_document_locations().unwrap().recent_folders,
        true,
        None,
    )
    .unwrap();
    assert_eq!(
        commands::get_settings().unwrap().ui_language.as_deref(),
        Some("zh-CN")
    );
    assert_eq!(commands::get_ai_workspace_sessions().unwrap(), sessions);
    assert_eq!(
        commands::load_document_locations().unwrap(),
        DocumentLocations::default()
    );
}

#[tokio::test]
async fn document_location_commands_preserve_content_and_scope() {
    let fixture = DocumentFixture::new();
    register_locations(&fixture);
    edit_without_metadata_rewrites(&fixture).await;
    enforce_registered_application_roots(&fixture);
    index_and_search_selected_documents(&fixture).await;
    remove_history_without_deleting_documents(&fixture);
    preserve_independent_preferences_and_sessions();
}

#[cfg(desktop)]
#[tokio::test]
async fn mcp_config_commands_capture_only_the_requested_directory() {
    let temporary = TempDir::new().unwrap();
    let root = temporary.path().to_str().unwrap().to_string();
    let canonical = temporary.path().canonicalize().unwrap();
    let canonical = canonical.to_str().unwrap();
    let standard: serde_json::Value = serde_json::from_str(
        &commands::get_mcp_config_snippet(root.clone())
            .await
            .unwrap(),
    )
    .unwrap();
    let opencode: serde_json::Value = serde_json::from_str(
        &commands::get_opencode_mcp_config_snippet(root)
            .await
            .unwrap(),
    )
    .unwrap();
    for environment in [
        &standard["mcpServers"]["ink"]["env"],
        &opencode["mcp"]["ink"]["environment"],
    ] {
        assert_eq!(environment["INK_DOCUMENT_ROOT_PATH"], canonical);
        for key in ["INK_ALLOWED_ROOTS", "INK_WRITABLE_ROOTS"] {
            let grants: serde_json::Value =
                serde_json::from_str(environment[key].as_str().unwrap()).unwrap();
            assert_eq!(grants, json!([canonical]));
        }
    }
    let file = temporary.path().join("document.md");
    fs::write(&file, "# Original source\n").unwrap();
    let path = file.to_str().unwrap().to_string();
    assert!(commands::get_mcp_config_snippet(path.clone())
        .await
        .is_err());
    assert!(commands::get_opencode_mcp_config_snippet(path)
        .await
        .is_err());
    assert_eq!(fs::read_to_string(file).unwrap(), "# Original source\n");
}
