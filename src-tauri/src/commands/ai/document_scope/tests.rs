use super::*;
use crate::ai_agents::AiAgentId;
use crate::document_access::{authorize_file, remember_directory};
use std::fs;
use std::path::{Path, PathBuf};

fn request(context: &Path, readable: &[PathBuf], writable: &[PathBuf]) -> AiAgentStreamRequest {
    AiAgentStreamRequest {
        agent: AiAgentId::Codex,
        model: None,
        message: "Review document".into(),
        system_prompt: None,
        document_root_path: context.to_string_lossy().into_owned(),
        allowed_roots: readable
            .iter()
            .map(|path| path.to_string_lossy().into_owned())
            .collect(),
        writable_roots: writable
            .iter()
            .map(|path| path.to_string_lossy().into_owned())
            .collect(),
        permission_mode: None,
        event_name: None,
    }
}

#[test]
fn context_does_not_create_a_native_directory_grant() {
    let root = tempfile::tempdir().unwrap();
    let validated = validate(request(root.path(), &[], &[])).unwrap();
    assert!(validated.allowed_roots.is_empty());
    assert!(validated.writable_roots.is_empty());
    assert!(authorized_tool_root(root.path()).is_err());
}

#[test]
fn opened_file_does_not_authorize_its_parent_or_sibling() {
    let root = tempfile::tempdir().unwrap();
    let chosen = root.path().join("chosen.md");
    let sibling = root.path().join("sibling.md");
    fs::write(&chosen, "chosen").unwrap();
    fs::write(&sibling, "untouched").unwrap();
    authorize_file(&chosen).unwrap();
    let validated = validate(request(root.path(), &[chosen.clone()], &[chosen])).unwrap();
    assert_eq!(validated.allowed_roots, validated.writable_roots);
    assert!(validate(request(root.path(), &[root.path().to_path_buf()], &[])).is_err());
    assert!(validate(request(root.path(), &[sibling.clone()], &[])).is_err());
    assert_eq!(fs::read_to_string(sibling).unwrap(), "untouched");
}

#[test]
fn independent_open_actions_do_not_expand_a_requests_write_grants() {
    let root = tempfile::tempdir().unwrap();
    let first = root.path().join("first.md");
    let second = root.path().join("second.md");
    fs::write(&first, "first").unwrap();
    fs::write(&second, "second").unwrap();
    authorize_file(&first).unwrap();
    authorize_file(&second).unwrap();
    assert!(validate(request(root.path(), &[first.clone()], &[second])).is_err());
    let read_only = validate(request(root.path(), &[first], &[])).unwrap();
    assert!(read_only.writable_roots.is_empty());
}

#[test]
fn directory_grants_allow_narrower_writes_and_deduplicate_aliases() {
    let root = tempfile::tempdir().unwrap();
    let child = root.path().join("child");
    fs::create_dir(&child).unwrap();
    remember_directory(root.path().to_str().unwrap());
    let aliases = [root.path().to_path_buf(), child.join("..")];
    let validated = validate(request(root.path(), &aliases, &[child.clone()])).unwrap();
    assert_eq!(
        validated.allowed_roots,
        vec![root.path().canonicalize().unwrap().to_string_lossy()]
    );
    assert_eq!(
        validated.writable_roots,
        vec![child.canonicalize().unwrap().to_string_lossy()]
    );
}

#[test]
fn grants_require_existing_absolute_paths() {
    let root = tempfile::tempdir().unwrap();
    remember_directory(root.path().to_str().unwrap());
    assert!(validate(request(root.path(), &[PathBuf::from("relative.md")], &[])).is_err());
    assert!(validate(request(root.path(), &[root.path().join("missing.md")], &[])).is_err());
}

#[test]
fn a_file_grant_cannot_be_replaced_with_a_directory_grant() {
    let root = tempfile::tempdir().unwrap();
    let chosen = root.path().join("chosen.md");
    fs::write(&chosen, "chosen").unwrap();
    authorize_file(&chosen).unwrap();
    fs::remove_file(&chosen).unwrap();
    fs::create_dir(&chosen).unwrap();
    assert!(validate(request(root.path(), &[chosen], &[])).is_err());
}

#[test]
fn lexical_prefix_is_not_directory_ancestry() {
    let root = tempfile::tempdir().unwrap();
    let chosen = root.path().join("chosen");
    let sibling = root.path().join("chosen-other");
    fs::create_dir(&chosen).unwrap();
    fs::create_dir(&sibling).unwrap();
    remember_directory(chosen.to_str().unwrap());
    assert!(validate(request(root.path(), &[sibling], &[])).is_err());
}

#[test]
fn context_must_be_an_existing_absolute_directory() {
    let root = tempfile::tempdir().unwrap();
    let file = root.path().join("chosen.md");
    fs::write(&file, "chosen").unwrap();
    assert!(validate(request(&file, &[], &[])).is_err());
    assert!(validate(request(Path::new("relative"), &[], &[])).is_err());
    assert!(validate(request(&root.path().join("missing"), &[], &[])).is_err());
}

#[cfg(unix)]
#[test]
fn symlinks_cannot_escape_an_opened_directory() {
    let root = tempfile::tempdir().unwrap();
    let outside = tempfile::tempdir().unwrap();
    let secret = outside.path().join("secret.md");
    fs::write(&secret, "untouched").unwrap();
    let link = root.path().join("link.md");
    std::os::unix::fs::symlink(&secret, &link).unwrap();
    remember_directory(root.path().to_str().unwrap());
    assert!(validate(request(root.path(), &[link], &[])).is_err());
    assert_eq!(fs::read_to_string(secret).unwrap(), "untouched");
}

#[cfg(unix)]
#[test]
fn an_explicitly_opened_symlink_retains_the_canonical_file_identity() {
    let root = tempfile::tempdir().unwrap();
    let chosen = root.path().join("chosen.md");
    let other = root.path().join("other.md");
    let link = root.path().join("link.md");
    fs::write(&chosen, "chosen").unwrap();
    fs::write(&other, "other").unwrap();
    std::os::unix::fs::symlink(&chosen, &link).unwrap();
    let canonical = authorize_file(&link).unwrap();
    let validated = validate(request(root.path(), &[link.clone()], &[])).unwrap();
    assert_eq!(validated.allowed_roots, vec![canonical]);
    fs::remove_file(&link).unwrap();
    std::os::unix::fs::symlink(&other, &link).unwrap();
    assert!(validate(request(root.path(), &[link], &[])).is_err());
}
