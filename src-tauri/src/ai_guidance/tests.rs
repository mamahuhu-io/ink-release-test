use super::*;
use tempfile::TempDir;

#[test]
fn missing_guidance_is_created_only_by_explicit_installation() {
    let directory = TempDir::new().unwrap();
    let root = directory.path().to_str().unwrap();
    let before = get_ai_guidance_status(root).unwrap();
    assert_eq!(before.agents_state, AiGuidanceFileState::Missing);
    assert!(before.can_restore);
    assert_eq!(fs::read_dir(directory.path()).unwrap().count(), 0);
    let installed = restore_ai_guidance_files(root).unwrap();
    assert_eq!(installed.agents_state, AiGuidanceFileState::Managed);
    assert_eq!(installed.claude_state, AiGuidanceFileState::Managed);
    assert_eq!(installed.gemini_state, AiGuidanceFileState::Managed);
    assert!(!installed.can_restore);
    assert_eq!(fs::read_dir(directory.path()).unwrap().count(), 3);
    assert_eq!(restore_ai_guidance_files(root).unwrap(), installed);
}

#[test]
fn installation_preserves_custom_empty_and_binary_guidance() {
    let directory = TempDir::new().unwrap();
    let root = directory.path().to_str().unwrap();
    let files = [
        ("AGENTS.md", &b"user conventions\r\n"[..]),
        ("CLAUDE.md", &b""[..]),
        ("GEMINI.md", &b"\xff\xfe\x00"[..]),
    ];
    for (name, bytes) in files {
        fs::write(directory.path().join(name), bytes).unwrap();
    }
    let status = restore_ai_guidance_files(root).unwrap();
    assert!(!status.can_restore);
    assert_eq!(status.agents_state, AiGuidanceFileState::Custom);
    assert_eq!(status.claude_state, AiGuidanceFileState::Custom);
    assert_eq!(status.gemini_state, AiGuidanceFileState::Custom);
    for (name, bytes) in files {
        assert_eq!(fs::read(directory.path().join(name)).unwrap(), bytes);
    }
}

#[test]
fn installation_preserves_directories_at_guidance_paths() {
    let directory = TempDir::new().unwrap();
    let agents = directory.path().join("AGENTS.md");
    fs::create_dir(&agents).unwrap();
    fs::write(agents.join("user.txt"), "original").unwrap();
    let status = restore_ai_guidance_files(directory.path().to_str().unwrap()).unwrap();
    assert_eq!(status.agents_state, AiGuidanceFileState::Custom);
    assert_eq!(
        fs::read_to_string(agents.join("user.txt")).unwrap(),
        "original"
    );
}

#[cfg(unix)]
#[test]
fn installation_preserves_external_and_dangling_guidance_links() {
    let directory = TempDir::new().unwrap();
    let outside = TempDir::new().unwrap();
    let target = outside.path().join("instructions");
    fs::write(&target, "private original").unwrap();
    std::os::unix::fs::symlink(&target, directory.path().join("AGENTS.md")).unwrap();
    let missing = outside.path().join("missing");
    std::os::unix::fs::symlink(&missing, directory.path().join("CLAUDE.md")).unwrap();
    let status = restore_ai_guidance_files(directory.path().to_str().unwrap()).unwrap();
    assert_eq!(status.agents_state, AiGuidanceFileState::Custom);
    assert_eq!(status.claude_state, AiGuidanceFileState::Custom);
    assert_eq!(fs::read_to_string(target).unwrap(), "private original");
    assert!(!missing.exists());
}

#[test]
fn concurrent_installations_do_not_replace_existing_files() {
    let directory = TempDir::new().unwrap();
    fs::write(directory.path().join("AGENTS.md"), "user original").unwrap();
    let mut workers = Vec::new();
    for _ in 0..4 {
        let root = directory.path().to_string_lossy().into_owned();
        workers.push(std::thread::spawn(move || {
            restore_ai_guidance_files(root).unwrap()
        }));
    }
    for worker in workers {
        worker.join().unwrap();
    }
    assert_eq!(
        fs::read_to_string(directory.path().join("AGENTS.md")).unwrap(),
        "user original"
    );
    assert_eq!(
        fs::read_to_string(directory.path().join("CLAUDE.md")).unwrap(),
        CLAUDE_MD
    );
}

#[test]
fn invalid_document_directories_are_not_created() {
    let directory = TempDir::new().unwrap();
    let missing = directory.path().join("missing");
    assert!(restore_ai_guidance_files(missing.to_str().unwrap()).is_err());
    assert!(get_ai_guidance_status(missing.to_str().unwrap()).is_err());
    assert!(!missing.exists());
}

#[test]
fn installed_guidance_preserves_document_ownership_and_has_no_knowledge_template() {
    assert!(AGENTS_MD.contains("Context and recent-folder history do not grant file access"));
    assert!(AGENTS_MD.contains("Preserve existing text, YAML, filenames"));
    for (_, content) in GUIDANCE_FILES {
        assert!(!content.starts_with("---"));
        for retired in [
            "type: Type",
            "type: Note",
            "_organized",
            "Portent",
            "Inbox",
            "Ink Vault",
        ] {
            assert!(!content.contains(retired));
        }
    }
}

#[test]
fn explicit_guidance_installation_preserves_every_existing_user_file() {
    for original in ["", "See config/agents.md\n", "---\ntype: Note\n---\n"] {
        let directory = TempDir::new().unwrap();
        fs::write(directory.path().join("AGENTS.md"), original).unwrap();
        fs::create_dir(directory.path().join("config")).unwrap();
        fs::write(
            directory.path().join("config/agents.md"),
            "user instructions",
        )
        .unwrap();
        restore_ai_guidance_files(directory.path().to_str().unwrap()).unwrap();
        assert_eq!(
            fs::read_to_string(directory.path().join("AGENTS.md")).unwrap(),
            original
        );
        assert_eq!(
            fs::read_to_string(directory.path().join("config/agents.md")).unwrap(),
            "user instructions"
        );
        assert!(!directory.path().join("type.md").exists());
        assert!(!directory.path().join("note.md").exists());
    }
}
