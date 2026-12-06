use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};

#[derive(Default)]
struct Access {
    directories: HashSet<PathBuf>,
    files: HashSet<PathBuf>,
}

impl Access {
    fn permits_tool_root(&self, path: &Path, is_file: bool) -> bool {
        (is_file && self.files.contains(path))
            || self.directories.iter().any(|root| path.starts_with(root))
    }
}

fn with_access<T>(action: impl FnOnce(&mut Access) -> T) -> Result<T, String> {
    static ACCESS: OnceLock<Mutex<Access>> = OnceLock::new();
    let mut access = ACCESS
        .get_or_init(|| Mutex::new(Access::default()))
        .lock()
        .map_err(|_| "DOCUMENT_ACCESS_UNAVAILABLE")?;
    Ok(action(&mut access))
}

fn missing_file_path(path: &Path) -> Result<PathBuf, String> {
    match fs::symlink_metadata(path) {
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
        _ => return Err("DOCUMENT_PATH_UNAVAILABLE".into()),
    }
    let parent = path
        .parent()
        .ok_or("DOCUMENT_PATH_UNAVAILABLE")?
        .canonicalize()
        .map_err(|_| "DOCUMENT_PATH_UNAVAILABLE")?;
    if !parent.is_dir() {
        return Err("DOCUMENT_PATH_UNAVAILABLE".into());
    }
    Ok(parent.join(path.file_name().ok_or("DOCUMENT_PATH_UNAVAILABLE")?))
}

fn file_identity(path: &Path, allow_missing: bool) -> Result<PathBuf, String> {
    if !path.is_absolute() {
        return Err("DOCUMENT_PATH_MUST_BE_ABSOLUTE".into());
    }
    match path.canonicalize() {
        Ok(canonical) if canonical.is_file() => Ok(canonical),
        Ok(_) => Err("DOCUMENT_PATH_IS_NOT_A_FILE".into()),
        Err(error) if allow_missing && error.kind() == std::io::ErrorKind::NotFound => {
            missing_file_path(path)
        }
        Err(_) => Err("DOCUMENT_PATH_UNAVAILABLE".into()),
    }
}

pub fn authorize_file(path: &Path) -> Result<String, String> {
    let canonical = file_identity(path, true)?;
    with_access(|access| {
        access.files.insert(canonical.clone());
    })?;
    Ok(canonical.to_string_lossy().into_owned())
}

pub(crate) fn authorized_file(path: &str, allow_missing: bool) -> Option<PathBuf> {
    let canonical = file_identity(Path::new(path), allow_missing).ok()?;
    with_access(|access| access.files.contains(&canonical))
        .ok()?
        .then_some(canonical)
}

pub(crate) fn remember_directory(path: &str) {
    let Ok(canonical) = Path::new(path).canonicalize() else {
        return;
    };
    if !canonical.is_dir() {
        return;
    }
    if let Err(error) = with_access(|access| {
        access.directories.insert(canonical);
    }) {
        log::warn!("Cannot remember explicitly opened directory: {error}");
    }
}

pub(crate) fn directories() -> Result<Vec<PathBuf>, String> {
    with_access(|access| access.directories.iter().cloned().collect())
}

pub(crate) struct AuthorizedToolRoot {
    pub path: PathBuf,
    directory: bool,
}

impl AuthorizedToolRoot {
    pub(crate) fn contains(&self, other: &Path) -> bool {
        self.path == other || (self.directory && other.starts_with(&self.path))
    }
}

/// Tool requests may narrow previously opened paths, never grant a parent or sibling.
pub(crate) fn authorized_tool_root(path: &Path) -> Result<AuthorizedToolRoot, String> {
    if !path.is_absolute() {
        return Err("DOCUMENT_PATH_MUST_BE_ABSOLUTE".into());
    }
    let canonical = path
        .canonicalize()
        .map_err(|_| "DOCUMENT_PATH_UNAVAILABLE")?;
    let metadata = canonical
        .metadata()
        .map_err(|_| "DOCUMENT_PATH_UNAVAILABLE")?;
    if !metadata.is_dir() && !metadata.is_file() {
        return Err("DOCUMENT_PATH_UNAVAILABLE".into());
    }
    let authorized =
        with_access(|access| access.permits_tool_root(&canonical, metadata.is_file()))?;
    if !authorized {
        return Err("DOCUMENT_PATH_NOT_AUTHORIZED".into());
    }
    Ok(AuthorizedToolRoot {
        path: canonical,
        directory: metadata.is_dir(),
    })
}

/// An explicit filename action may move the chosen file, without editing its siblings.
pub(crate) fn rename_file(
    path: &Path,
    stem: &str,
) -> Result<crate::filesystem::RenameResult, String> {
    crate::filesystem::filename_rules::validate_filename_stem(stem)?;
    let source = file_identity(path, false)?;
    let mut filename = std::ffi::OsString::from(stem.trim());
    if let Some(extension) = source.extension() {
        filename.push(".");
        filename.push(extension);
    }
    let destination = source.with_file_name(filename);
    with_access(|access| {
        if !access.files.contains(&source) {
            return Err("DOCUMENT_PATH_NOT_AUTHORIZED".into());
        }
        move_without_overwrite(&source, &destination)?;
        access.files.remove(&source);
        access.files.insert(destination.clone());
        Ok(crate::filesystem::RenameResult {
            new_path: destination.to_string_lossy().into_owned(),
            updated_files: 0,
            failed_updates: 0,
        })
    })?
}

fn move_without_overwrite(source: &Path, destination: &Path) -> Result<(), String> {
    if source == destination {
        return Ok(());
    }
    // The new name is exclusively created. A crash can leave two names, never
    // overwrite another document or discard the original bytes.
    fs::hard_link(source, destination).map_err(|error| error.to_string())?;
    fs::remove_file(source).map_err(|error| error.to_string())
}

/// Attachment import grants only the existing image command's destination, not directory IO.
pub(crate) fn attachment_directory(path: &Path) -> Result<PathBuf, String> {
    let canonical = path.canonicalize().map_err(|error| error.to_string())?;
    let allowed = with_access(|access| {
        access
            .files
            .iter()
            .any(|file| file.parent() == Some(canonical.as_path()) && file.is_file())
    })?;
    if !allowed {
        return Err("DOCUMENT_PATH_NOT_AUTHORIZED".into());
    }
    Ok(canonical)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn attachment_import_is_limited_to_the_chosen_documents_directory() {
        let root = tempfile::tempdir().unwrap();
        let file = root.path().join("chosen.md");
        let other = tempfile::tempdir().unwrap();
        fs::write(&file, "chosen").unwrap();
        assert!(attachment_directory(root.path()).is_err());
        authorize_file(&file).unwrap();
        assert_eq!(
            attachment_directory(root.path()).unwrap(),
            root.path().canonicalize().unwrap()
        );
        assert!(attachment_directory(other.path()).is_err());
        assert!(!directories()
            .unwrap()
            .contains(&root.path().canonicalize().unwrap()));
    }
    #[test]
    fn invalid_directory_candidates_do_not_expand_access() {
        let directory = tempfile::tempdir().unwrap();
        let file = directory.path().join("chosen.md");
        fs::write(&file, "unchanged").unwrap();
        remember_directory(file.to_str().unwrap());
        remember_directory(directory.path().join("missing").to_str().unwrap());
        assert!(!directories()
            .unwrap()
            .contains(&file.canonicalize().unwrap()));
        assert!(authorize_file(&directory.path().join("missing/child.md")).is_err());
        assert!(authorize_file(&file.join("child.md")).is_err());
        assert_eq!(fs::read_to_string(file).unwrap(), "unchanged");
    }

    #[test]
    fn exact_file_rename_preserves_extensionless_files_and_rejects_ungranted_sources() {
        let directory = tempfile::tempdir().unwrap();
        let file = directory.path().join("README");
        fs::write(&file, "content").unwrap();
        assert!(rename_file(&file, "renamed").is_err());
        authorize_file(&file).unwrap();
        assert!(rename_file(&file, "../escape").is_err());
        let unchanged = rename_file(&file, "README").unwrap();
        assert_eq!(fs::read_to_string(&unchanged.new_path).unwrap(), "content");
        let renamed = rename_file(&file, "renamed").unwrap();
        assert!(renamed.new_path.ends_with("/renamed"));
        assert_eq!(fs::read_to_string(&renamed.new_path).unwrap(), "content");
        assert!(authorized_file(file.to_str().unwrap(), true).is_none());
        assert!(authorized_file(&renamed.new_path, false).is_some());
    }
}
