use super::*;
use tempfile::TempDir;

#[test]
fn failed_source_removal_deletes_only_the_newly_created_destination() {
    let dir = TempDir::new().unwrap();
    let source = dir.path().join("source.md");
    fs::create_dir(&source).unwrap();
    fs::write(source.join("preserved.txt"), "User-owned bytes").unwrap();
    let destination = dir.path().join("destination.md");
    // A directory models a source replaced after its content was read. Removal
    // fails deterministically, independently of user permissions or timing.
    let result = move_content_file(&source, &destination, "Previously read source\n");
    assert!(result.unwrap_err().starts_with("Failed to remove "));
    assert!(!destination.exists());
    assert_eq!(
        fs::read_to_string(source.join("preserved.txt")).unwrap(),
        "User-owned bytes"
    );
}
