#[cfg(desktop)]
use super::optional_mcp_runtime_resource_dir;
use super::should_use_native_desktop_menu;
use super::MACOS_WEBVIEW_RESERVED_COMMAND_KEYS;
use super::MACOS_WEBVIEW_RESERVED_COMMAND_SHIFT_KEYS;

#[cfg(desktop)]
use crate::asset_scope::{document_asset_scope_roots, missing_asset_scope_roots};
#[cfg(desktop)]
use crate::desktop_runtime::{
    selected_mcp_bridge_document_roots, validate_mcp_bridge_document_root,
};
#[cfg(desktop)]
use crate::document_locations::{DocumentLocations, RecentFolder};
#[cfg(desktop)]
use std::path::PathBuf;

#[test]
fn macos_webview_shortcut_prevention_includes_ai_panel_shortcut() {
    assert_eq!(MACOS_WEBVIEW_RESERVED_COMMAND_KEYS, ["O", "F"]);
    assert_eq!(MACOS_WEBVIEW_RESERVED_COMMAND_SHIFT_KEYS, ["L"]);
}

#[cfg(desktop)]
#[test]
fn mcp_runtime_resource_dir_is_optional_in_dev() {
    let unavailable: Result<PathBuf, &str> = Err("unknown path");

    assert_eq!(optional_mcp_runtime_resource_dir(unavailable), None);
}

#[cfg(desktop)]
#[test]
fn mcp_runtime_resource_dir_keeps_available_path() {
    let resource_dir = PathBuf::from("/Applications/Ink.app/Contents/Resources");

    assert_eq!(
        optional_mcp_runtime_resource_dir(Ok::<PathBuf, &str>(resource_dir.clone())),
        Some(resource_dir)
    );
}

#[cfg(desktop)]
#[test]
fn selected_mcp_bridge_document_roots_excludes_recent_folders() {
    let list = DocumentLocations {
        recent_folders: vec![
            RecentFolder {
                label: "Secondary".to_string(),
                path: "/tmp/Secondary Vault".to_string(),

                ..RecentFolder::default()
            },
            RecentFolder {
                label: "Hidden".to_string(),
                path: "/tmp/Hidden Vault".to_string(),

                ..RecentFolder::default()
            },
            RecentFolder {
                label: "Selected".to_string(),
                path: "/tmp/Selected Vault".to_string(),

                ..RecentFolder::default()
            },
        ],
        selected_root: Some("/tmp/Selected Vault".to_string()),
    };

    assert_eq!(
        selected_mcp_bridge_document_roots(&list),
        vec![PathBuf::from("/tmp/Selected Vault"),]
    );
}

#[cfg(desktop)]
#[test]
fn selected_mcp_bridge_document_roots_ignores_blank_selected_root() {
    let list = DocumentLocations {
        recent_folders: Vec::new(),
        selected_root: Some("  ".to_string()),
    };

    assert!(selected_mcp_bridge_document_roots(&list).is_empty());
}

#[cfg(desktop)]
#[test]
fn validate_mcp_bridge_document_root_requires_existing_directory() {
    let directory = tempfile::tempdir().unwrap();
    let document_root = directory.path().join("Vault With Spaces");
    std::fs::create_dir(&document_root).unwrap();

    let resolved = validate_mcp_bridge_document_root(&document_root).unwrap();
    assert_eq!(resolved, document_root.canonicalize().unwrap());

    let missing = directory.path().join("Missing Vault");
    let error = validate_mcp_bridge_document_root(&missing).unwrap_err();
    assert!(error.contains("MCP bridge document root is not available"));
}

#[cfg(all(desktop, unix))]
#[test]
fn document_root_asset_scope_roots_include_requested_symlink_path() {
    let directory = tempfile::tempdir().unwrap();
    let canonical_document_root = directory.path().join("Getting Started");
    let symlinked_document_root = directory.path().join("Symlinked Getting Started");
    std::fs::create_dir(&canonical_document_root).unwrap();
    std::os::unix::fs::symlink(&canonical_document_root, &symlinked_document_root).unwrap();

    let roots = document_asset_scope_roots(&symlinked_document_root).unwrap();

    assert_eq!(roots[0], canonical_document_root.canonicalize().unwrap());
    assert!(roots.contains(&symlinked_document_root));
}

#[cfg(desktop)]
#[test]
fn missing_asset_scope_roots_keeps_previously_allowed_document_roots() {
    let document_root_a = PathBuf::from("/vault-a");
    let document_root_b = PathBuf::from("/vault-b");
    let allowed_roots = vec![document_root_a.clone()];

    assert_eq!(
        missing_asset_scope_roots(&allowed_roots, std::slice::from_ref(&document_root_b)),
        vec![document_root_b]
    );
    assert!(
        missing_asset_scope_roots(&allowed_roots, std::slice::from_ref(&document_root_a))
            .is_empty()
    );
}

#[test]
fn native_desktop_menu_is_macos_only() {
    assert!(should_use_native_desktop_menu("macos"));
    assert!(!should_use_native_desktop_menu("windows"));
    assert!(!should_use_native_desktop_menu("linux"));
}

#[cfg(desktop)]
#[test]
fn validate_mcp_bridge_document_root_rejects_file_without_modifying_it() {
    let directory = tempfile::tempdir().unwrap();
    let file = directory.path().join("not-a-directory.md");
    std::fs::write(&file, "# Keep this content\n").unwrap();

    let error = validate_mcp_bridge_document_root(&file).unwrap_err();

    assert_eq!(
        error,
        format!(
            "MCP bridge document root is not available: {} is not a directory",
            file.display()
        )
    );
    assert_eq!(
        std::fs::read_to_string(file).unwrap(),
        "# Keep this content\n"
    );
}
