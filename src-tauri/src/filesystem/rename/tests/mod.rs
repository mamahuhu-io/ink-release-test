use super::*;
use std::io::Write;
use tempfile::TempDir;

mod detection_and_recovery;
mod gitless_detection;
mod paths;
mod storage;
mod titles;
mod validation;
mod workspace_moves;

fn create_test_file(dir: &Path, name: impl AsRef<Path>, content: impl AsRef<[u8]>) {
    let file_path = dir.join(name);
    if let Some(parent) = file_path.parent() {
        fs::create_dir_all(parent).unwrap();
    }
    let mut file = fs::File::create(file_path).unwrap();
    file.write_all(content.as_ref()).unwrap();
}

struct RenameTestRequest<'a> {
    path: &'a str,
    content: &'a str,
    new_title: &'a str,
    old_title_hint: Option<&'a str>,
}

fn rename_test_note_file(
    document_root: &Path,
    request: RenameTestRequest<'_>,
) -> (std::path::PathBuf, RenameResult) {
    create_test_file(document_root, request.path, request.content);
    let old_path = document_root.join(request.path);
    let result = rename_document(RenameDocumentRequest {
        document_root_path: document_root.to_str().unwrap(),
        old_path: old_path.to_str().unwrap(),
        new_title: request.new_title,
        old_title_hint: request.old_title_hint,
    })
    .unwrap();
    (old_path, result)
}

fn create_current_note(
    document_root: &Path,
    relative_path: impl AsRef<Path>,
) -> std::path::PathBuf {
    let relative_path = relative_path.as_ref();
    create_test_file(document_root, relative_path, "# Current\n");
    document_root.join(relative_path)
}

fn run_git(document_root: &Path, args: &[&str]) {
    let output = crate::hidden_command("git")
        .args(args)
        .current_dir(document_root)
        .output()
        .unwrap();
    assert!(
        output.status.success(),
        "git {:?} failed: {}",
        args,
        String::from_utf8_lossy(&output.stderr)
    );
}

fn init_git_repo_with_quoted_paths(document_root: &Path) {
    run_git(document_root, &["init"]);
    run_git(document_root, &["config", "user.email", "test@test.com"]);
    run_git(document_root, &["config", "user.name", "Test"]);
    run_git(document_root, &["config", "core.quotePath", "true"]);
}

fn assert_rename_note_filename_error<P>(
    new_filename_stem: impl AsRef<str>,
    existing_destination: Option<P>,
    expected_error: impl AsRef<str>,
) where
    P: AsRef<Path>,
{
    let dir = TempDir::new().unwrap();
    let document_root = dir.path();
    let current_path = create_current_note(document_root, "note/current.md");
    if let Some(existing_path) = existing_destination {
        create_test_file(document_root, existing_path.as_ref(), "# Existing\n");
    }

    let result = rename_document_filename(RenameDocumentFilenameRequest {
        document_root_path: document_root.to_str().unwrap(),
        old_path: current_path.to_str().unwrap(),
        new_filename_stem: new_filename_stem.as_ref(),
    });

    assert_eq!(result.unwrap_err(), expected_error.as_ref());
}

fn assert_move_note_to_folder_error(expected_error: impl AsRef<str>) {
    let dir = TempDir::new().unwrap();
    let document_root = dir.path();
    create_test_file(
        document_root,
        "projects/weekly-review.md",
        "# Weekly Review\n",
    );
    create_test_file(document_root, "areas/weekly-review.md", "# Existing\n");

    let result = move_document_to_folder(MoveDocumentToFolderRequest {
        document_root_path: document_root.to_str().unwrap(),
        old_path: document_root
            .join("projects/weekly-review.md")
            .to_str()
            .unwrap(),
        destination_folder_path: document_root.join("areas").to_str().unwrap(),
    });

    assert_eq!(result.unwrap_err(), expected_error.as_ref());
}

fn assert_slug_case(input: &str, expected: &str) {
    assert_eq!(title_to_slug(input), expected);
}

fn assert_unicode_rename_path(result: &RenameResult) {
    assert!(
        result.new_path.ends_with("你好.md"),
        "got {}",
        result.new_path
    );
}

fn assert_unicode_rename_filesystem(document_root: &Path, old_path: &Path, result: &RenameResult) {
    assert!(Path::new(&result.new_path).exists());
    assert!(!old_path.exists());
    assert!(
        !document_root.join(".md").exists(),
        "must not produce a stem-less .md file"
    );
}

fn assert_unicode_rename_frontmatter(result: &RenameResult) {
    let new_content = fs::read_to_string(&result.new_path).unwrap();
    assert!(new_content.contains("title: 你好"));
}

struct WikilinkRewriteCase<'a> {
    ref_content: &'a str,
    note_content: &'a str,
    new_title: &'a str,
    expected_link: &'a str,
    removed_link: Option<&'a str>,
}

fn rename_test_note(
    filename: impl AsRef<Path>,
    content: impl AsRef<str>,
    new_title: impl AsRef<str>,
) -> String {
    let dir = TempDir::new().unwrap();
    let document_root = dir.path();
    create_test_file(document_root, filename.as_ref(), content.as_ref());

    let old_path = document_root.join(filename.as_ref());
    let result = rename_document(RenameDocumentRequest {
        document_root_path: document_root.to_str().unwrap(),
        old_path: old_path.to_str().unwrap(),
        new_title: new_title.as_ref(),
        old_title_hint: None,
    })
    .expect("rename_note should succeed");

    let expected_slug = title_to_slug(new_title.as_ref());
    assert!(
        result.new_path.ends_with(&format!("{expected_slug}.md")),
        "new path should end with slug: {expected_slug}"
    );
    assert!(!old_path.exists(), "old file should be removed");
    assert!(
        Path::new(&result.new_path).exists(),
        "new file should exist"
    );

    fs::read_to_string(&result.new_path).unwrap()
}
