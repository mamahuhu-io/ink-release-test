use ink_lib::commands;
use ink_lib::document_locations::{DocumentLocations, RecentFolder};
use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::path::Path;
use std::process::{Child, Command, Stdio};

fn verify_conditional_updates(root: &Path) {
    let folder = RecentFolder {
        path: root.to_string_lossy().into_owned(),
        label: "Documents".into(),
        ..RecentFolder::default()
    };
    let initial = DocumentLocations {
        recent_folders: vec![folder],
        selected_root: Some(root.to_string_lossy().into_owned()),
    };
    let committed = commands::save_document_locations(initial, vec![], true, None).unwrap();
    let conflict =
        commands::save_document_locations(DocumentLocations::default(), vec![], true, None);
    assert_eq!(conflict.unwrap_err(), "DOCUMENT_LOCATIONS_CONFLICT");
    assert_eq!(commands::load_document_locations().unwrap(), committed);
    let mut renamed = committed.clone();
    renamed.recent_folders[0].label = "Renamed".into();
    renamed.selected_root = None;
    let metadata =
        commands::save_document_locations(renamed, committed.recent_folders, false, None).unwrap();
    assert_eq!(metadata.selected_root, committed.selected_root);
    assert_eq!(metadata.recent_folders[0].label, "Renamed");
    let stale_cleanup = commands::save_document_locations(
        DocumentLocations::default(),
        metadata.recent_folders,
        true,
        Some("/another-selection".into()),
    );
    assert_eq!(stale_cleanup.unwrap_err(), "DOCUMENT_LOCATIONS_CONFLICT");
    assert_eq!(
        commands::load_document_locations().unwrap().selected_root,
        committed.selected_root
    );
}

fn start_node_writer(config_path: &Path) -> Child {
    let module =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../mcp-server/document-location-lock.js");
    let script = r#"
        import { pathToFileURL } from 'node:url';
        const { withDocumentLocationLock } = await import(pathToFileURL(process.argv[1]).href);
        await withDocumentLocationLock(process.argv[2], async () => {
            console.log('locked');
            await new Promise(resolve => process.stdin.once('data', resolve));
        });
    "#;
    let mut child = Command::new("node")
        .args(["--input-type=module", "-e", script])
        .arg(module)
        .arg(config_path)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    let mut line = String::new();
    BufReader::new(child.stdout.take().unwrap())
        .read_line(&mut line)
        .unwrap();
    assert_eq!(line.trim(), "locked");
    child
}

fn verify_node_and_rust_share_the_lock(config_path: &Path) {
    let mut child = start_node_writer(config_path);
    let current = commands::load_document_locations().unwrap();
    let blocked = commands::save_document_locations(
        current.clone(),
        current.recent_folders.clone(),
        false,
        None,
    );
    child.stdin.take().unwrap().write_all(b"release").unwrap();
    assert!(child.wait().unwrap().success());
    assert_eq!(blocked.unwrap_err(), "DOCUMENT_LOCATIONS_BUSY");
    assert!(commands::save_document_locations(
        current.clone(),
        current.recent_folders,
        false,
        None
    )
    .is_ok());
}

fn verify_recovery_after_node_exit(config_path: &Path) {
    let mut child = start_node_writer(config_path);
    child.kill().unwrap();
    child.wait().unwrap();
    let current = commands::load_document_locations().unwrap();
    let recovered = commands::save_document_locations(
        current.clone(),
        current.recent_folders.clone(),
        false,
        None,
    )
    .unwrap();
    assert_eq!(recovered, current);
    let mut lock_path = config_path.as_os_str().to_os_string();
    lock_path.push(".lock");
    assert!(!Path::new(&lock_path).exists());
}

#[test]
fn occupied_location_lock_never_overwrites_persisted_state() {
    let temporary = tempfile::tempdir().unwrap();
    let config = temporary.path().join("io.mamahuhu.ink.dev");
    fs::create_dir(&config).unwrap();
    std::env::set_var("XDG_CONFIG_HOME", temporary.path());
    std::env::set_var("INK_APP_CONFIG_NAMESPACE", "io.mamahuhu.ink.dev");
    let path = config.join("document-locations.json");
    let original = r#"{"recent_folders":[],"selected_root":null}"#;
    fs::write(&path, original).unwrap();
    fs::create_dir(config.join("document-locations.json.lock")).unwrap();
    let unknown_owner = config.join("document-locations.json.lock/unknown-owner");
    fs::write(&unknown_owner, "").unwrap();
    let result =
        commands::save_document_locations(DocumentLocations::default(), vec![], true, None);
    assert!(result.is_err(), "an occupied lock must prevent the write");
    assert_eq!(fs::read_to_string(&path).unwrap(), original);
    fs::remove_file(unknown_owner).unwrap();
    fs::remove_dir(config.join("document-locations.json.lock")).unwrap();
    verify_conditional_updates(temporary.path());
    verify_node_and_rust_share_the_lock(&path);
    verify_recovery_after_node_exit(&path);
}
