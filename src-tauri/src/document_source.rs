use std::borrow::Cow;
use std::fs;
use std::io::{Error, ErrorKind, Write};
use std::path::Path;
use std::thread;
use std::time::Duration;

const SAVE_RETRY_DELAYS_MS: [u64; 4] = [25, 50, 100, 200];

fn invalid_utf8_text_error(path: &Path) -> String {
    format!("File is not valid UTF-8 text: {}", path.display())
}

fn is_invalid_platform_path_error(error: &Error) -> bool {
    error.kind() == ErrorKind::InvalidInput || error.raw_os_error() == Some(123)
}

fn is_retryable_save_error(error: &Error) -> bool {
    error.kind() == ErrorKind::PermissionDenied
        || (cfg!(windows) && error.raw_os_error() == Some(5))
}

fn write_with_retry(
    mut write_once: impl FnMut() -> Result<(), Error>,
    mut wait_before_retry: impl FnMut(u64),
) -> Result<(), Error> {
    for delay in SAVE_RETRY_DELAYS_MS {
        match write_once() {
            Ok(()) => return Ok(()),
            Err(error) if is_retryable_save_error(&error) => wait_before_retry(delay),
            Err(error) => return Err(error),
        }
    }
    write_once()
}

fn read_existing_document_bytes(path: &Path) -> Result<Vec<u8>, String> {
    if !path.exists() {
        return Err(format!("File does not exist: {}", path.display()));
    }
    if !path.is_file() {
        return Err(format!("Path is not a file: {}", path.display()));
    }
    fs::read(path).map_err(|e| format!("Failed to read {}: {}", path.display(), e))
}

struct RawDocumentPath<'a>(&'a str);

impl<'a> RawDocumentPath<'a> {
    fn is_windows_verbatim(&self) -> bool {
        self.0.starts_with("\\\\?\\") || self.0.starts_with("\\??\\")
    }

    fn normalized_for_file_io(&self) -> Cow<'a, str> {
        if !self.is_windows_verbatim() {
            return Cow::Borrowed(self.0);
        }
        if !self.0.contains('/') {
            return Cow::Borrowed(self.0);
        }
        Cow::Owned(self.0.replace('/', "\\"))
    }
}

#[derive(Clone, Copy)]
enum DocumentIoOperation {
    Save,
    Create,
}

#[derive(Clone, Copy)]
struct DocumentPathDisplay<'a> {
    value: &'a str,
}

impl<'a> DocumentPathDisplay<'a> {
    fn new(value: &'a str) -> Self {
        Self { value }
    }
}

impl DocumentIoOperation {
    fn verb(self) -> &'static str {
        match self {
            Self::Save => "save",
            Self::Create => "create",
        }
    }
}

fn document_io_error(
    operation: DocumentIoOperation,
    path: DocumentPathDisplay<'_>,
    error: &Error,
) -> String {
    let verb = operation.verb();
    if is_invalid_platform_path_error(error) {
        let path = path.value;
        format!(
            "Failed to {verb} document: the path is invalid on this platform. Rename the file or move it to a valid folder, then try again. Path: {path}"
        )
    } else {
        let path = path.value;
        format!("Failed to {verb} {path}: {error}")
    }
}

/// Read the original UTF-8 source of a single document file.
pub fn read_document_source(path: &Path) -> Result<String, String> {
    let bytes = read_existing_document_bytes(path)?;
    String::from_utf8(bytes).map_err(|_| invalid_utf8_text_error(path))
}

/// Check whether document bytes still exactly match the source cached by the renderer.
pub fn document_source_matches(path: &Path, expected_content: &str) -> Result<bool, String> {
    let bytes = read_existing_document_bytes(path)?;
    Ok(bytes == expected_content.as_bytes())
}

fn validate_save_path(file_path: &Path, display_path: &str) -> Result<(), String> {
    let parent_missing = file_path.parent().is_some_and(|p| !p.exists());
    if parent_missing {
        return Err(format!(
            "Parent directory does not exist: {}",
            file_path.parent().unwrap().display()
        ));
    }
    let is_readonly = file_path.exists()
        && file_path
            .metadata()
            .map(|m| m.permissions().readonly())
            .unwrap_or(false);
    if is_readonly {
        return Err(format!("File is read-only: {display_path}"));
    }
    Ok(())
}

/// Write original source to a document file. Creates parent directory if needed, validates path,
/// then writes content to disk.
pub fn save_document_source(path: &str, content: &str) -> Result<(), String> {
    let normalized_path = RawDocumentPath(path).normalized_for_file_io();
    let file_path = Path::new(normalized_path.as_ref());
    if let Some(parent) = file_path.parent() {
        if !parent.exists() {
            fs::create_dir_all(parent).map_err(|e| {
                document_io_error(
                    DocumentIoOperation::Save,
                    DocumentPathDisplay::new(path),
                    &e,
                )
            })?;
        }
    }
    validate_save_path(file_path, path)?;
    write_with_retry(
        || fs::write(file_path, content),
        |delay| thread::sleep(Duration::from_millis(delay)),
    )
    .map_err(|e| {
        document_io_error(
            DocumentIoOperation::Save,
            DocumentPathDisplay::new(path),
            &e,
        )
    })
}

/// Create a new document source file without overwriting any existing file.
pub fn create_document_source(path: &str, content: &str) -> Result<(), String> {
    let normalized_path = RawDocumentPath(path).normalized_for_file_io();
    let file_path = Path::new(normalized_path.as_ref());
    if let Some(parent) = file_path.parent() {
        if !parent.exists() {
            fs::create_dir_all(parent).map_err(|e| {
                document_io_error(
                    DocumentIoOperation::Create,
                    DocumentPathDisplay::new(path),
                    &e,
                )
            })?;
        }
    }
    validate_save_path(file_path, path)?;
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(file_path)
        .map_err(|e| match e.kind() {
            ErrorKind::AlreadyExists => format!("File already exists: {path}"),
            _ => document_io_error(
                DocumentIoOperation::Create,
                DocumentPathDisplay::new(path),
                &e,
            ),
        })?;
    file.write_all(content.as_bytes()).map_err(|e| {
        document_io_error(
            DocumentIoOperation::Save,
            DocumentPathDisplay::new(path),
            &e,
        )
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_windows_invalid_path_syntax_as_recoverable_save_error() {
        let path = r"C:\Users\@raflymln\notes\untitled-note-1777236475.md";
        let message = document_io_error(
            DocumentIoOperation::Save,
            DocumentPathDisplay::new(path),
            &Error::from_raw_os_error(123),
        );

        assert!(message.contains("path is invalid on this platform"));
        assert!(message.contains("Rename the file or move it to a valid folder"));
        assert!(!message.contains("os error 123"));
    }

    #[test]
    fn normalizes_extended_windows_paths_before_file_io() {
        let path = r"\\?\C:\Users\alex\Documents\Ink/Getting Started/untitled-project.md";

        assert_eq!(
            RawDocumentPath(path).normalized_for_file_io(),
            r"\\?\C:\Users\alex\Documents\Ink\Getting Started\untitled-project.md"
        );
    }

    #[test]
    fn retries_transient_access_denied_save_errors() {
        let mut attempts = 0;
        let mut delays = Vec::new();

        write_with_retry(
            || {
                attempts += 1;
                if attempts == 1 {
                    Err(Error::new(ErrorKind::PermissionDenied, "Access is denied"))
                } else {
                    Ok(())
                }
            },
            |delay| delays.push(delay),
        )
        .unwrap();

        assert_eq!(attempts, 2);
        assert_eq!(delays, vec![25]);
    }

    #[test]
    fn document_source_matches_detects_external_edits() {
        let dir = tempfile::TempDir::new().unwrap();
        let path = dir.path().join("note.md");
        fs::write(&path, "# Fresh\n").unwrap();

        assert!(document_source_matches(&path, "# Fresh\n").unwrap());
        assert!(!document_source_matches(&path, "# Stale\n").unwrap());
    }

    #[test]
    fn persistent_access_denial_returns_the_final_error_after_bounded_retries() {
        let mut attempts = 0;
        let mut delays = Vec::new();

        let error = write_with_retry(
            || {
                attempts += 1;
                Err(Error::new(
                    ErrorKind::PermissionDenied,
                    "document remains locked",
                ))
            },
            |delay| delays.push(delay),
        )
        .unwrap_err();

        assert_eq!(attempts, 5);
        assert_eq!(delays, vec![25, 50, 100, 200]);
        assert_eq!(error.kind(), ErrorKind::PermissionDenied);
        assert_eq!(error.to_string(), "document remains locked");
    }

    #[test]
    fn invalid_save_input_returns_immediately_without_retrying() {
        let mut attempts = 0;
        let mut delays = Vec::new();

        let error = write_with_retry(
            || {
                attempts += 1;
                Err(Error::new(ErrorKind::InvalidInput, "invalid document path"))
            },
            |delay| delays.push(delay),
        )
        .unwrap_err();

        assert_eq!(attempts, 1);
        assert!(delays.is_empty());
        assert_eq!(error.kind(), ErrorKind::InvalidInput);
        assert_eq!(error.to_string(), "invalid document path");
    }

    #[test]
    fn directory_targets_are_rejected_without_changing_their_contents() {
        let dir = tempfile::TempDir::new().unwrap();
        let target = dir.path().join("document.md");
        fs::create_dir(&target).unwrap();
        let child = target.join("keep.txt");
        fs::write(&child, "original child bytes").unwrap();
        let path = target.to_str().unwrap();

        let read_error = read_document_source(&target).unwrap_err();
        let validation_error = document_source_matches(&target, "replacement").unwrap_err();
        let save_error = save_document_source(path, "replacement").unwrap_err();
        let create_error = create_document_source(path, "replacement").unwrap_err();

        assert!(read_error.starts_with("Path is not a file:"));
        assert_eq!(validation_error, read_error);
        assert!(save_error.starts_with("Failed to save"));
        assert!(create_error.starts_with("File already exists:"));
        assert!(target.is_dir());
        assert_eq!(fs::read_to_string(child).unwrap(), "original child bytes");
        assert_eq!(fs::read_dir(target).unwrap().count(), 1);
    }

    #[test]
    fn saving_a_readonly_document_preserves_its_original_source() {
        let dir = tempfile::TempDir::new().unwrap();
        let path = dir.path().join("readonly.md");
        let original = "---\ncustom: untouched\n---\n# 原始内容\n";
        fs::write(&path, original).unwrap();
        let original_permissions = fs::metadata(&path).unwrap().permissions();
        let mut readonly_permissions = original_permissions.clone();
        readonly_permissions.set_readonly(true);
        fs::set_permissions(&path, readonly_permissions).unwrap();

        let result = save_document_source(path.to_str().unwrap(), "replacement");
        fs::set_permissions(&path, original_permissions).unwrap();
        let error = result.unwrap_err();

        assert!(error.contains("File is read-only"));
        assert_eq!(fs::read_to_string(&path).unwrap(), original);
    }

    #[test]
    fn blocked_parent_paths_fail_without_overwriting_the_existing_file() {
        let dir = tempfile::TempDir::new().unwrap();
        let parent_file = dir.path().join("blocked");
        fs::write(&parent_file, "original bytes").unwrap();
        let target = parent_file.join("document.md");
        let target_path = target.to_str().unwrap();

        let save_error = save_document_source(target_path, "saved source").unwrap_err();
        let create_error = create_document_source(target_path, "created source").unwrap_err();

        assert!(save_error.starts_with("Failed to save"));
        assert!(create_error.starts_with("Failed to create"));
        assert!(!target.exists());
        assert_eq!(fs::read_to_string(parent_file).unwrap(), "original bytes");
    }
}
