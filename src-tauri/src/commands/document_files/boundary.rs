use crate::commands::expand_tilde;
use crate::document_locations;
use std::ffi::OsString;
use std::path::{Component, Path, PathBuf};

pub(crate) const DOCUMENT_ROOT_PATH_ERROR: &str =
    r#"ink:i18n-error:{"key":"native.error.pathOutsideDocumentFolder"}"#;
const DOCUMENT_ROOT_MISMATCH_ERROR: &str =
    r#"ink:i18n-error:{"key":"native.error.documentFolderMismatch"}"#;
const DOCUMENT_ROOT_UNAVAILABLE_ERROR: &str =
    r#"ink:i18n-error:{"key":"native.error.documentFolderUnavailable"}"#;
const NO_DOCUMENT_ROOT_SELECTED_ERROR: &str =
    r#"ink:i18n-error:{"key":"native.error.noDocumentFolder"}"#;

#[derive(Clone, Debug)]
struct DocumentRootPaths {
    requested: PathBuf,
    canonical: PathBuf,
}

#[derive(Clone, Debug)]
pub(crate) struct DocumentRootBoundary {
    requested_root: PathBuf,
    canonical_root: PathBuf,
}

impl DocumentRootBoundary {
    pub(crate) fn from_request(requested_document_root: Option<&str>) -> Result<Self, String> {
        let configured_root = if cfg!(test) {
            None
        } else {
            load_selected_document_root(requested_document_root)?
        };
        let requested_root = requested_document_root
            .filter(|path| !path.trim().is_empty())
            .map(build_document_root_paths)
            .transpose()?;

        let root = match (configured_root, requested_root) {
            (Some(configured), Some(requested)) => {
                if configured.canonical != requested.canonical
                    && !is_registered_document_root(&requested)?
                {
                    return Err(DOCUMENT_ROOT_MISMATCH_ERROR.to_string());
                }
                requested
            }
            (Some(configured), None) => configured,
            (None, Some(requested)) => requested,
            (None, None) => return Err(NO_DOCUMENT_ROOT_SELECTED_ERROR.to_string()),
        };

        Ok(Self {
            requested_root: root.requested,
            canonical_root: root.canonical,
        })
    }

    pub(crate) fn requested_root(&self) -> &Path {
        &self.requested_root
    }

    fn requested_root_str(&self) -> String {
        path_to_string(&self.requested_root)
    }

    fn validate_existing_path(&self, raw_path: &str) -> Result<String, String> {
        self.validate_path(raw_path, false)
    }

    pub(crate) fn validate_existing_paths(
        &self,
        raw_paths: &[String],
    ) -> Result<Vec<String>, String> {
        raw_paths
            .iter()
            .map(|path| self.validate_existing_path(path))
            .collect()
    }

    fn validate_writable_path(&self, raw_path: &str) -> Result<String, String> {
        self.validate_path(raw_path, true)
    }

    pub(crate) fn child_path(&self, relative_path: &str) -> Result<PathBuf, String> {
        validate_relative_child_path(relative_path)?;
        let requested = self.requested_root.join(relative_path);
        let canonical = canonicalize_candidate_for_write(&requested)?;
        self.ensure_within_root(&canonical)?;
        Ok(requested)
    }

    fn validate_path(&self, raw_path: &str, allow_missing_leaf: bool) -> Result<String, String> {
        let requested = self.requested_path(raw_path);
        let canonical = if allow_missing_leaf {
            canonicalize_candidate_for_write(&requested)?
        } else {
            requested
                .canonicalize()
                .map_err(|_| "File does not exist".to_string())?
        };
        self.ensure_within_root(&canonical)?;
        Ok(path_to_string(&requested))
    }

    fn requested_path(&self, raw_path: &str) -> PathBuf {
        let expanded = PathBuf::from(expand_tilde(raw_path).into_owned());
        if expanded.is_absolute() {
            expanded
        } else {
            self.requested_root.join(expanded)
        }
    }

    fn ensure_within_root(&self, candidate: &Path) -> Result<(), String> {
        candidate
            .strip_prefix(&self.canonical_root)
            .map(|_| ())
            .map_err(|_| DOCUMENT_ROOT_PATH_ERROR.to_string())
    }
}

fn load_selected_document_root(
    requested: Option<&str>,
) -> Result<Option<DocumentRootPaths>, String> {
    let list = document_locations::load_document_locations()?;
    if let Some(path) = requested {
        let root = build_document_root_paths(path)?;
        if is_registered_document_root(&root)? {
            return Ok(Some(root));
        }
    }
    if let Some(path) = list
        .selected_root
        .as_deref()
        .filter(|path| !path.trim().is_empty())
    {
        return build_document_root_paths(path).map(Some);
    }
    Err(NO_DOCUMENT_ROOT_SELECTED_ERROR.into())
}

fn load_registered_document_roots() -> Result<Vec<DocumentRootPaths>, String> {
    document_locations::load_document_locations()?;
    Ok(crate::document_access::directories()?
        .into_iter()
        .filter_map(|path| build_document_root_paths(&path.to_string_lossy()).ok())
        .collect())
}

fn is_registered_document_root(requested: &DocumentRootPaths) -> Result<bool, String> {
    Ok(crate::document_access::directories()?.contains(&requested.canonical))
}

fn find_registered_root_for_absolute_path(
    raw_path: &str,
) -> Result<Option<DocumentRootPaths>, String> {
    let requested = PathBuf::from(expand_tilde(raw_path).into_owned());
    if !requested.is_absolute() {
        return Ok(None);
    }

    let canonical = canonicalize_candidate_for_write(&requested)?;
    let roots = match load_registered_document_roots() {
        Ok(roots) => roots,
        Err(_) => return Ok(None),
    };
    let root = roots
        .into_iter()
        .filter(|root| canonical.starts_with(&root.canonical))
        .max_by_key(|root| root.canonical.components().count());
    Ok(root)
}

fn build_document_root_paths(raw_document_root: &str) -> Result<DocumentRootPaths, String> {
    let requested = PathBuf::from(expand_tilde(raw_document_root).into_owned());
    let canonical = requested
        .canonicalize()
        .map_err(|_| DOCUMENT_ROOT_UNAVAILABLE_ERROR.to_string())?;
    if !canonical.is_dir() {
        return Err(DOCUMENT_ROOT_UNAVAILABLE_ERROR.to_string());
    }

    Ok(DocumentRootPaths {
        requested,
        canonical,
    })
}

fn canonicalize_candidate_for_write(path: &Path) -> Result<PathBuf, String> {
    let (ancestor, tail) = find_existing_ancestor(path)?;
    Ok(tail
        .into_iter()
        .fold(ancestor, |current, segment| current.join(segment)))
}

fn find_existing_ancestor(path: &Path) -> Result<(PathBuf, Vec<OsString>), String> {
    let mut current = path;
    let mut tail = Vec::new();

    loop {
        if current.exists() {
            let canonical = current
                .canonicalize()
                .map_err(|_| DOCUMENT_ROOT_PATH_ERROR.to_string())?;
            tail.reverse();
            return Ok((canonical, tail));
        }

        let file_name = current
            .file_name()
            .ok_or_else(|| DOCUMENT_ROOT_PATH_ERROR.to_string())?;
        tail.push(file_name.to_os_string());
        current = current
            .parent()
            .ok_or_else(|| DOCUMENT_ROOT_PATH_ERROR.to_string())?;
    }
}

fn validate_relative_child_path(relative_path: &str) -> Result<(), String> {
    if relative_path.trim().is_empty() {
        return Err(DOCUMENT_ROOT_PATH_ERROR.to_string());
    }

    let path = Path::new(relative_path);
    if path.is_absolute() {
        return Err(DOCUMENT_ROOT_PATH_ERROR.to_string());
    }

    if path.components().any(|component| {
        matches!(
            component,
            Component::CurDir | Component::ParentDir | Component::RootDir | Component::Prefix(_)
        )
    }) {
        return Err(DOCUMENT_ROOT_PATH_ERROR.to_string());
    }

    Ok(())
}

fn path_to_string(path: &Path) -> String {
    path.to_string_lossy().into_owned()
}

pub(crate) fn with_boundary<T>(
    requested_document_root: Option<&str>,
    action: impl FnOnce(&DocumentRootBoundary) -> Result<T, String>,
) -> Result<T, String> {
    let boundary = DocumentRootBoundary::from_request(requested_document_root)?;
    action(&boundary)
}

#[derive(Clone, Copy)]
pub(crate) enum ValidatedPathMode {
    Existing,
    Writable,
}

pub(crate) fn with_validated_path<T>(
    path: &str,
    document_root_path: Option<&str>,
    mode: ValidatedPathMode,
    action: impl FnOnce(&str) -> Result<T, String>,
) -> Result<T, String> {
    if let Some(canonical) =
        crate::document_access::authorized_file(path, matches!(mode, ValidatedPathMode::Writable))
    {
        return action(&canonical.to_string_lossy());
    }
    if document_root_path.is_none() {
        if let Some(root) = find_registered_root_for_absolute_path(path)? {
            let boundary = DocumentRootBoundary {
                requested_root: root.requested,
                canonical_root: root.canonical,
            };
            let validated_path = validate_for_mode(&boundary, path, mode)?;
            return action(&validated_path);
        }
    }

    with_boundary(document_root_path, |boundary| {
        let validated_path = validate_for_mode(boundary, path, mode)?;
        action(&validated_path)
    })
}

fn validate_for_mode(
    boundary: &DocumentRootBoundary,
    path: &str,
    mode: ValidatedPathMode,
) -> Result<String, String> {
    match mode {
        ValidatedPathMode::Existing => boundary.validate_existing_path(path),
        ValidatedPathMode::Writable => boundary.validate_writable_path(path),
    }
}

pub(crate) fn with_existing_paths<T>(
    paths: &[String],
    document_root_path: Option<&str>,
    action: impl FnOnce(Vec<String>) -> Result<T, String>,
) -> Result<T, String> {
    let validated = paths
        .iter()
        .map(|path| {
            with_validated_path(
                path,
                document_root_path,
                ValidatedPathMode::Existing,
                |path| Ok(path.to_owned()),
            )
        })
        .collect::<Result<Vec<_>, _>>()?;
    action(validated)
}

pub(crate) fn with_requested_root<T>(
    document_root_path: &str,
    action: impl FnOnce(&str) -> Result<T, String>,
) -> Result<T, String> {
    with_boundary(Some(document_root_path), |boundary| {
        let requested_root = boundary.requested_root_str();
        action(&requested_root)
    })
}

pub(crate) fn with_existing_path_in_requested_root<T>(
    document_root_path: &str,
    path: &str,
    action: impl FnOnce(&str, &str) -> Result<T, String>,
) -> Result<T, String> {
    let requested_validation = with_boundary(Some(document_root_path), |boundary| {
        Ok((
            boundary.requested_root_str(),
            boundary.validate_existing_path(path)?,
        ))
    });

    let validated = match requested_validation {
        Ok(validated) => validated,
        Err(error)
            if error == DOCUMENT_ROOT_PATH_ERROR || error == DOCUMENT_ROOT_MISMATCH_ERROR =>
        {
            let Some(root) = find_registered_root_for_absolute_path(path)? else {
                return Err(error);
            };
            let boundary = DocumentRootBoundary {
                requested_root: root.requested,
                canonical_root: root.canonical,
            };
            (
                boundary.requested_root_str(),
                boundary.validate_existing_path(path)?,
            )
        }
        Err(error) => return Err(error),
    };
    action(&validated.0, &validated.1)
}

pub(crate) fn with_document_path<T>(
    path: &Path,
    document_root_path: Option<&Path>,
    mode: ValidatedPathMode,
    action: impl FnOnce(&Path) -> Result<T, String>,
) -> Result<T, String> {
    let raw_path = path.to_string_lossy();
    let raw_document_root_path = document_root_path.map(|value| value.to_string_lossy());
    with_validated_path(
        &raw_path,
        raw_document_root_path.as_deref(),
        mode,
        |validated_path| action(Path::new(validated_path)),
    )
}
