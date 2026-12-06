use ink_lib::commands;
use std::fs;

#[tokio::test]
async fn an_individual_document_does_not_authorize_its_parent_or_siblings() {
    let temporary = tempfile::tempdir().unwrap();
    let config = temporary.path().join("io.mamahuhu.ink.dev");
    let folder = temporary.path().join("documents");
    fs::create_dir(&config).unwrap();
    fs::create_dir(&folder).unwrap();
    std::env::set_var("XDG_CONFIG_HOME", temporary.path());
    std::env::set_var("INK_APP_CONFIG_NAMESPACE", "io.mamahuhu.ink.dev");
    let registry = config.join("document-locations.json");
    let original = r#"{"recent_folders":[],"selected_root":null}"#;
    fs::write(&registry, original).unwrap();
    let chosen = folder.join("chosen.md");
    let sibling = folder.join("private.md");
    fs::write(&chosen, "# Chosen").unwrap();
    fs::write(&sibling, "private bytes").unwrap();
    assert!(commands::read_document_source(chosen.clone(), None).is_err());
    commands::authorize_document_file(chosen.clone()).unwrap();
    assert_eq!(
        commands::read_document_source(chosen.clone(), None).unwrap(),
        "# Chosen"
    );
    commands::save_document_source(chosen.clone(), "# Updated".into(), None)
        .await
        .unwrap();
    assert_eq!(fs::read_to_string(&chosen).unwrap(), "# Updated");
    assert!(commands::read_document_source(sibling.clone(), None).is_err());
    assert!(commands::read_document_source(sibling.clone(), Some(folder.clone())).is_err());
    assert!(commands::list_document_files(folder.clone()).await.is_err());
    assert!(commands::search_document_files(
        folder.to_string_lossy().into_owned(),
        "private".into(),
        None,
        None,
    )
    .await
    .is_err());
    assert!(
        commands::save_document_source(sibling.clone(), "overwrite".into(), None)
            .await
            .is_err()
    );
    assert_eq!(fs::read_to_string(sibling).unwrap(), "private bytes");
    assert_eq!(fs::read_to_string(registry).unwrap(), original);
    save_a_new_copy(&folder).await;
    assert!(commands::authorize_document_file(folder.clone()).is_err());
    rename_chosen_document(&chosen, &folder);
}

fn rename_chosen_document(chosen: &std::path::Path, folder: &std::path::Path) {
    let args = serde_json::from_value(serde_json::json!({
        "documentRootPath": folder, "oldPath": chosen, "newFilenameStem": "renamed",
    }))
    .unwrap();
    let result = commands::rename_document_filename(args).unwrap();
    assert_eq!(result.updated_files, 0);
    assert!(!chosen.exists());
    assert_eq!(
        commands::read_document_source(result.new_path.into(), None).unwrap(),
        "# Updated"
    );
    assert_eq!(
        fs::read_to_string(folder.join("private.md")).unwrap(),
        "private bytes"
    );
}

#[cfg(unix)]
#[test]
fn a_file_grant_does_not_follow_a_retargeted_or_broken_link() {
    use std::os::unix::fs::symlink;
    let directory = tempfile::tempdir().unwrap();
    let chosen = directory.path().join("chosen.md");
    let private = directory.path().join("private.md");
    let link = directory.path().join("link.md");
    fs::write(&chosen, "chosen").unwrap();
    fs::write(&private, "private").unwrap();
    symlink(&chosen, &link).unwrap();
    commands::authorize_document_file(link.clone()).unwrap();
    assert_eq!(
        commands::read_document_source(link.clone(), None).unwrap(),
        "chosen"
    );
    fs::remove_file(&link).unwrap();
    symlink(&private, &link).unwrap();
    assert!(commands::read_document_source(link.clone(), None).is_err());
    fs::remove_file(&private).unwrap();
    assert!(commands::authorize_document_file(link).is_err());
}

async fn save_a_new_copy(folder: &std::path::Path) {
    let copy = folder.join("copy.md");
    commands::authorize_document_file(copy.clone()).unwrap();
    commands::save_document_source(copy.clone(), "# Copy".into(), None)
        .await
        .unwrap();
    assert_eq!(fs::read_to_string(copy).unwrap(), "# Copy");
}
