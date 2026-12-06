use super::*;

#[test]
fn config_copy_rejects_a_file_where_a_parent_directory_is_required() {
    let temporary = tempfile::tempdir().unwrap();
    let source = temporary.path().join("source.json");
    let blocked = temporary.path().join("blocked");
    std::fs::write(&source, "secret fixture").unwrap();
    std::fs::write(&blocked, "do not replace").unwrap();
    let metadata = std::fs::metadata(&source).unwrap();
    assert!(
        copy_agent_file(&source, &blocked.join("copy.json"), metadata)
            .unwrap_err()
            .contains("parent")
    );
    assert_eq!(std::fs::read_to_string(blocked).unwrap(), "do not replace");
}

#[test]
fn config_copy_rejects_directory_destinations_without_replacing_contents() {
    let temporary = tempfile::tempdir().unwrap();
    let source = temporary.path().join("source.json");
    let target = temporary.path().join("existing");
    std::fs::write(&source, "source").unwrap();
    std::fs::create_dir(&target).unwrap();
    let metadata = std::fs::metadata(&source).unwrap();
    assert!(copy_agent_file(&source, &target, metadata)
        .unwrap_err()
        .contains("copy"));
    assert!(target.is_dir());
}

#[test]
fn configuration_errors_do_not_replace_existing_files() {
    let temporary = tempfile::tempdir().unwrap();
    let blocked = temporary.path().join("blocked");
    std::fs::write(&blocked, "original").unwrap();
    assert!(prepare_agent_dir(&blocked).is_err());
    assert!(write_mcp_config(
        &blocked,
        "/documents",
        &[],
        &[],
        AiAgentPermissionMode::Safe
    )
    .is_err());
    assert!(read_mcp_config(temporary.path()).is_err());
    assert_eq!(std::fs::read_to_string(blocked).unwrap(), "original");
}

#[test]
fn disappearing_optional_agent_files_do_not_create_partial_copies() {
    let temporary = tempfile::tempdir().unwrap();
    let source = temporary.path().join("source.json");
    let target = temporary.path().join("target.json");
    std::fs::write(&source, "fixture").unwrap();
    let metadata = std::fs::metadata(&source).unwrap();
    std::fs::remove_file(&source).unwrap();
    copy_agent_file(&source, &target, metadata).unwrap();
    copy_agent_entry(&source, &target).unwrap();
    assert!(!target.exists());
}
