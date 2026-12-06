use super::*;

#[test]
fn exclusive_document_creation_preserves_an_existing_destination() {
    let dir = TempDir::new().unwrap();
    create_test_file(dir.path(), "existing.md", "User-owned destination\n");
    let path = dir.path().join("existing.md");
    assert_eq!(
        create_new_document_file(&path, "Replacement\n").unwrap_err(),
        "A file with that name already exists"
    );
    assert_eq!(
        fs::read_to_string(path).unwrap(),
        "User-owned destination\n"
    );
}
