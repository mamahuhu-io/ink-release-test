mod attachment_cmds;
pub(super) mod boundary;
mod file_cmds;
mod frontmatter_cmds;
mod lifecycle_cmds;
mod rename_cmds;
mod scan_cmds;
mod view_cmds;

pub use attachment_cmds::*;
pub(super) use boundary::DocumentRootBoundary;
pub use file_cmds::*;
pub use frontmatter_cmds::*;
pub use lifecycle_cmds::*;
pub use rename_cmds::*;
pub use scan_cmds::*;
pub use view_cmds::*;

#[cfg(test)]
mod tests {
    #[test]
    fn missing_document_folder_reports_localized_error() {
        let error = read_document_source(std::path::PathBuf::from("missing.md"), None).unwrap_err();
        assert_eq!(
            error,
            r#"ink:i18n-error:{"key":"native.error.noDocumentFolder"}"#
        );
    }

    use super::*;
    use crate::commands::document_source::{
        create_document_source, read_document_source, save_document_source,
    };
    use std::path::Path;

    const DOCUMENT_ROOT_PATH_ERROR: &str = super::boundary::DOCUMENT_ROOT_PATH_ERROR;

    fn document_root_path_arg(document_root_path: &Path) -> Option<std::path::PathBuf> {
        Some(document_root_path.to_path_buf())
    }

    fn assert_note_write_rejects_escape<T: std::fmt::Debug>(
        action: impl FnOnce(std::path::PathBuf, String, Option<std::path::PathBuf>) -> Result<T, String>,
    ) {
        let dir = tempfile::TempDir::new().unwrap();
        let document_root_path = dir.path();
        let escape_path = document_root_path.join("../outside.md");

        let err = action(
            escape_path,
            "# Outside\n".to_string(),
            document_root_path_arg(document_root_path),
        )
        .expect_err("expected traversal write to be rejected");

        assert_eq!(err, DOCUMENT_ROOT_PATH_ERROR);
    }

    #[test]
    fn document_index_preserves_legacy_metadata_and_extensionless_files() {
        let dir = tempfile::TempDir::new().unwrap();
        let root = dir.path();
        let original = "---\nis_a: Person\ncustom: keep\n---\n# Existing\n";
        std::fs::write(root.join("existing.md"), original).unwrap();
        std::fs::write(root.join("Makefile"), "all:\n\techo ok\n").unwrap();
        std::fs::write(root.join("opaque"), [0_u8, 1, 255]).unwrap();

        let entries =
            crate::file_index::scan_document_files(root, &std::collections::HashMap::new())
                .unwrap();
        assert_eq!(
            std::fs::read_to_string(root.join("existing.md")).unwrap(),
            original
        );
        assert_eq!(
            entries
                .iter()
                .find(|entry| entry.path.ends_with("Makefile"))
                .unwrap()
                .file_kind,
            "text"
        );
        assert_eq!(
            entries
                .iter()
                .find(|entry| entry.path.ends_with("opaque"))
                .unwrap()
                .file_kind,
            "binary"
        );
        assert_paths_absent(root, &["AGENTS.md", "CLAUDE.md", "type.md", "note.md"]);
    }

    fn assert_paths_exist(root: &Path, paths: &[&str]) {
        for path in paths {
            assert!(root.join(path).exists(), "{path} should exist");
        }
    }

    fn assert_paths_absent(root: &Path, paths: &[&str]) {
        for path in paths {
            assert!(!root.join(path).exists(), "{path} should be absent");
        }
    }

    fn initialize_test_git_repository(document_root_path: &Path) {
        for args in [
            &["init"][..],
            &["config", "user.email", "t@t.com"],
            &["config", "user.name", "T"],
        ] {
            std::process::Command::new("git")
                .args(args)
                .current_dir(document_root_path)
                .output()
                .unwrap();
        }
    }

    #[test]
    fn test_read_file_entry_reads_from_disk() {
        let dir = tempfile::TempDir::new().unwrap();
        let note = dir.path().join("test.md");
        std::fs::write(&note, "---\ntitle: Test\nStatus: Active\n---\n# Test\n").unwrap();

        let entry = read_file_entry(note.clone(), document_root_path_arg(dir.path())).unwrap();
        assert_eq!(entry.title, "Test");
        assert_eq!(entry.status, Some("Active".to_string()));

        std::fs::write(&note, "---\ntitle: Test\nStatus: Done\n---\n# Test\n").unwrap();
        let fresh = read_file_entry(note, document_root_path_arg(dir.path())).unwrap();
        assert_eq!(fresh.status, Some("Done".to_string()));
    }

    #[test]
    fn test_read_file_entry_nonexistent() {
        let result = read_file_entry("/nonexistent/path.md".into(), None);
        assert!(result.is_err());
    }

    #[test]
    fn test_get_note_content_rejects_path_outside_active_document_root() {
        let dir = tempfile::TempDir::new().unwrap();
        let document_root_path = dir.path();
        let inside = document_root_path.join("inside.md");
        let outside_dir = tempfile::TempDir::new().unwrap();
        let outside = outside_dir.path().join("outside.md");

        std::fs::write(&inside, "# Inside\n").unwrap();
        std::fs::write(&outside, "# Outside\n").unwrap();

        let err = read_document_source(outside, document_root_path_arg(document_root_path))
            .expect_err("expected out-of-vault read to be rejected");

        assert_eq!(err, DOCUMENT_ROOT_PATH_ERROR);
    }

    #[tokio::test]
    async fn test_save_note_content_rejects_traversal_outside_active_document_root() {
        let dir = tempfile::TempDir::new().unwrap();
        let document_root_path = dir.path();
        let escape_path = document_root_path.join("../outside.md");

        let err = save_document_source(
            escape_path,
            "# Outside\n".to_string(),
            document_root_path_arg(document_root_path),
        )
        .await
        .expect_err("expected traversal write to be rejected");

        assert_eq!(err, DOCUMENT_ROOT_PATH_ERROR);
    }

    #[test]
    fn test_create_note_content_rejects_traversal_outside_active_document_root() {
        assert_note_write_rejects_escape(create_document_source);
    }

    #[test]
    fn test_create_folder_rejects_escape_path() {
        let dir = tempfile::TempDir::new().unwrap();

        let err = create_folder(dir.path().into(), "../escape".into(), None)
            .expect_err("expected escaping folder path to be rejected");

        assert_eq!(err, DOCUMENT_ROOT_PATH_ERROR);
    }

    #[test]
    fn test_create_folder_rejects_windows_invalid_names() {
        let dir = tempfile::TempDir::new().unwrap();

        let err = create_folder(dir.path().into(), "con".into(), None)
            .expect_err("expected Windows-invalid folder name to be rejected");

        assert_eq!(err, "Invalid folder name");
    }

    #[test]
    fn test_create_folder_nests_inside_parent_path() {
        let dir = tempfile::TempDir::new().unwrap();
        std::fs::create_dir_all(dir.path().join("Projects")).unwrap();

        let name = create_folder(
            dir.path().into(),
            "Laputa".into(),
            Some(std::path::PathBuf::from("Projects")),
        )
        .expect("expected nested folder to be created");

        assert_eq!(name, "Laputa");
        assert!(dir.path().join("Projects").join("Laputa").is_dir());
    }

    #[test]
    fn test_create_folder_rejects_escape_via_parent_path() {
        let dir = tempfile::TempDir::new().unwrap();

        let err = create_folder(
            dir.path().into(),
            "Laputa".into(),
            Some(std::path::PathBuf::from("../escape")),
        )
        .expect_err("expected escaping parent path to be rejected");

        assert_eq!(err, DOCUMENT_ROOT_PATH_ERROR);
    }

    #[test]
    fn test_create_folder_treats_empty_parent_as_root() {
        let dir = tempfile::TempDir::new().unwrap();

        let name = create_folder(
            dir.path().into(),
            "Inbox".into(),
            Some(std::path::PathBuf::from("")),
        )
        .expect("expected empty parent to fall back to vault root");

        assert_eq!(name, "Inbox");
        assert!(dir.path().join("Inbox").is_dir());
    }

    #[tokio::test]
    async fn test_reload_document_root_invalidates_cache_and_rescans() {
        let dir = tempfile::TempDir::new().unwrap();
        let document_root_path = dir.path();
        initialize_test_git_repository(document_root_path);

        let cache_dir = tempfile::TempDir::new().unwrap();
        std::env::set_var("INK_CACHE_DIR", cache_dir.path().to_string_lossy().as_ref());

        std::fs::write(
            document_root_path.join("note.md"),
            "---\n_archived: false\n---\n# Note\n",
        )
        .unwrap();
        std::process::Command::new("git")
            .args(["add", "."])
            .current_dir(document_root_path)
            .output()
            .unwrap();
        std::process::Command::new("git")
            .args(["commit", "-m", "init"])
            .current_dir(document_root_path)
            .output()
            .unwrap();

        let entries = list_document_files(document_root_path.into())
            .await
            .unwrap();
        assert!(!entries[0].archived);

        std::fs::write(
            document_root_path.join("note.md"),
            "---\n_archived: true\n---\n# Note\n",
        )
        .unwrap();

        let vp_str = document_root_path.to_str().unwrap();
        crate::file_index::invalidate_cache(std::path::Path::new(vp_str));
        let fresh =
            crate::file_index::scan_document_index_cached(std::path::Path::new(vp_str)).unwrap();
        assert!(
            fresh[0].archived,
            "refresh_document_index must reflect disk state after archiving"
        );
    }

    #[tokio::test]
    async fn test_check_document_root_exists_false() {
        assert!(
            !check_document_root_exists("/nonexistent/path/abc123".to_string())
                .await
                .unwrap()
        );
    }

    #[test]
    fn test_create_document_folder_preserves_an_ordinary_empty_folder() {
        let dir = tempfile::TempDir::new().unwrap();
        let document_root_path = dir.path().join("fresh-vault");

        let result = create_document_folder(document_root_path.to_string_lossy().to_string());
        assert!(result.is_ok());
        assert_eq!(std::fs::read_dir(&document_root_path).unwrap().count(), 0);
    }

    #[test]
    fn test_create_document_folder_rejects_nonempty_target() {
        let dir = tempfile::TempDir::new().unwrap();
        let document_root_path = dir.path().join("existing-folder");
        std::fs::create_dir_all(&document_root_path).unwrap();
        std::fs::write(document_root_path.join("keep.txt"), "keep").unwrap();

        let result = create_document_folder(document_root_path.to_string_lossy().to_string());
        let err = result.expect_err("expected non-empty folder to be rejected");

        assert_eq!(err, "Choose an empty folder to create a document directory");
        assert_paths_exist(&document_root_path, &["keep.txt"]);
        assert_paths_absent(&document_root_path, &[".git", "AGENTS.md"]);
    }
}
