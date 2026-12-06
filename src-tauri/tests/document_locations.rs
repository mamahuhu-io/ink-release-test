use ink_lib::document_locations::DocumentLocations;
use serde_json::json;

#[test]
fn recent_locations_roundtrip_without_graph_state() {
    let value = json!({
        "recent_folders": [{ "path": "/documents", "label": "Documents",
            "shortLabel": "Docs", "color": "green", "icon": "folder" }],
        "selected_root": "/documents"
    });
    let locations: DocumentLocations = serde_json::from_value(value.clone()).unwrap();
    assert_eq!(serde_json::to_value(locations).unwrap(), value);
}

#[test]
fn legacy_registry_and_permission_fields_are_rejected() {
    for value in [
        json!({"vaults": [], "active_vault": null}),
        json!({"recent_folders": [], "selected_root": null, "default_workspace_path": "/other"}),
        json!({"recent_folders": [{"path": "/docs", "label": "Docs", "mounted": true}], "selected_root": null}),
    ] {
        assert!(serde_json::from_value::<DocumentLocations>(value).is_err());
    }
}
