use ink_lib::file_index::{FileEntry, FolderNode};
use std::collections::HashMap;

#[test]
fn scanned_files_expose_index_metadata_without_rewriting_documents() {
    let folder = tempfile::tempdir().unwrap();
    let document = folder.path().join("sample.md");
    let source = "---\ntitle: Sample\npriority: high\n---\n# Sample\n\nDocument body.\n";
    std::fs::write(&document, source).unwrap();
    let entries: Vec<FileEntry> =
        ink_lib::file_index::scan_document_files(folder.path(), &HashMap::new()).unwrap();
    let entry = entries
        .iter()
        .find(|entry| entry.filename == "sample.md")
        .unwrap();
    let serialized = serde_json::to_value(entry).unwrap();
    assert_eq!(serialized["title"], "Sample");
    assert_eq!(serialized["fileKind"], "markdown");
    assert_eq!(serialized["properties"]["priority"], "high");
    assert_eq!(serialized["fileSize"], source.len());
    assert_eq!(std::fs::read_to_string(document).unwrap(), source);
}

#[test]
fn folder_nodes_round_trip_relative_paths_and_children() {
    let json = serde_json::json!({
        "name": "projects", "path": "projects",
        "children": [{"name": "ink", "path": "projects/ink", "children": []}]
    });
    let node: FolderNode = serde_json::from_value(json.clone()).unwrap();
    assert_eq!(serde_json::to_value(node).unwrap(), json);
}
