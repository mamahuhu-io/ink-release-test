use super::*;
use crate::document_source::read_document_source;
use std::collections::HashMap;
use std::path::Path;

fn entry_filenames(entries: &[FileEntry]) -> Vec<&str> {
    entries
        .iter()
        .map(|entry| entry.filename.as_str())
        .collect()
}

fn assert_filenames_include(entries: &[FileEntry], expected: &[&str]) {
    let filenames = entry_filenames(entries);
    for filename in expected {
        assert!(filenames.contains(filename), "missing {filename}");
    }
}

#[test]
fn test_scan_document_files_root_and_protected_folders() {
    let dir = TempDir::new().unwrap();
    create_test_file(dir.path(), "root.md", "# Root Note\n");
    create_test_file(
        dir.path(),
        "project.md",
        "---\ntype: Type\n---\n# Project\n",
    );
    create_test_file(dir.path(), "attachments/notes.md", "# Attachment note\n");
    create_test_file(
        dir.path(),
        "not-markdown.txt",
        "This should be included as text",
    );

    let entries = scan_document_files(dir.path(), &HashMap::new()).unwrap();
    assert_eq!(entries.len(), 4);
    assert_filenames_include(
        &entries,
        &["root.md", "project.md", "notes.md", "not-markdown.txt"],
    );

    let txt_entry = entries
        .iter()
        .find(|entry| entry.filename == "not-markdown.txt")
        .unwrap();
    assert_eq!(txt_entry.file_kind, "text");
    assert_eq!(txt_entry.title, "not-markdown.txt");
}

#[test]
fn test_scan_document_files_includes_subdirectory_notes() {
    let dir = TempDir::new().unwrap();
    create_test_file(dir.path(), "root.md", "# Root Note\n");
    create_test_file(
        dir.path(),
        "random-folder/nested.md",
        "---\ntype: Note\n---\n# Nested\n",
    );
    create_test_file(
        dir.path(),
        "project/old-project.md",
        "---\ntype: Project\n---\n# Old\n",
    );

    let entries = scan_document_files(dir.path(), &HashMap::new()).unwrap();
    assert_eq!(
        entries.len(),
        3,
        "all .md files including subdirs should be scanned"
    );
    assert_filenames_include(&entries, &["root.md", "nested.md", "old-project.md"]);
}

#[test]
fn test_scan_document_files_includes_all_protected_folders() {
    let dir = TempDir::new().unwrap();
    create_test_file(dir.path(), "root.md", "# Root\n");
    create_test_file(dir.path(), "attachments/notes.md", "# Attachment note\n");
    create_test_file(dir.path(), "assets/image.md", "# Asset\n");

    let entries = scan_document_files(dir.path(), &HashMap::new()).unwrap();
    assert_eq!(entries.len(), 3);
}

#[test]
fn test_scan_document_files_skips_hidden_folders() {
    let dir = TempDir::new().unwrap();
    create_test_file(dir.path(), "root.md", "# Root\n");
    create_test_file(dir.path(), ".ink/cache.md", "# Cache\n");
    create_test_file(dir.path(), ".git/objects.md", "# Git\n");

    let entries = scan_document_files(dir.path(), &HashMap::new()).unwrap();
    assert_eq!(entries.len(), 1);
    assert_eq!(entries[0].filename, "root.md");
}

#[test]
fn test_scan_document_files_nonexistent_path() {
    let result = scan_document_files(
        Path::new("/nonexistent/path/that/does/not/exist"),
        &HashMap::new(),
    );
    assert!(result.is_err());
}

#[test]
fn test_read_document_source() {
    let dir = TempDir::new().unwrap();
    let content = "---\nIs A: Note\n---\n# Test Note\n\nHello, world!";
    create_test_file(dir.path(), "test.md", content);

    let path = dir.path().join("test.md");
    let result = read_document_source(&path);
    assert!(result.is_ok());
    assert_eq!(result.unwrap(), content);
}

#[test]
fn test_read_document_source_nonexistent() {
    let result = read_document_source(Path::new("/nonexistent/path/file.md"));
    assert!(result.is_err());
}

#[test]
fn test_read_document_source_invalid_utf8() {
    let dir = TempDir::new().unwrap();
    let path = dir.path().join("invalid.csv");
    std::fs::write(&path, [0x66, 0x6f, 0x80]).unwrap();

    let result = read_document_source(&path);

    assert_eq!(
        result.unwrap_err(),
        format!("File is not valid UTF-8 text: {}", path.display())
    );
}

#[test]
fn scan_missing_document_root_preserves_the_filesystem() {
    let directory = TempDir::new().unwrap();
    let missing = directory.path().join("Missing Documents");

    let error = scan_document_files(&missing, &HashMap::new()).unwrap_err();

    assert_eq!(
        error,
        format!("Document root path does not exist: {}", missing.display())
    );
    assert!(!missing.exists());
    assert_eq!(std::fs::read_dir(directory.path()).unwrap().count(), 0);
}

#[test]
fn scan_regular_file_preserves_its_content() {
    let directory = TempDir::new().unwrap();
    let file = directory.path().join("ordinary.md");
    std::fs::write(&file, "# Keep this document\n").unwrap();

    let error = scan_document_files(&file, &HashMap::new()).unwrap_err();

    assert_eq!(
        error,
        format!("Document root path is not a directory: {}", file.display())
    );
    assert_eq!(
        std::fs::read_to_string(file).unwrap(),
        "# Keep this document\n"
    );
}
