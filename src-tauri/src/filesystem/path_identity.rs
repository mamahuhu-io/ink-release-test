use std::path::Path;

type PathText = str;
type RelativePathText = str;

fn normalize_tmp_alias(path: &PathText) -> String {
    if path == "/private/tmp" {
        return "/tmp".to_string();
    }
    if let Some(rest) = path.strip_prefix("/private/tmp/") {
        return format!("/tmp/{rest}");
    }
    path.to_string()
}

fn trim_trailing_slashes(path: String) -> String {
    let trimmed = path.trim_end_matches('/');
    if trimmed.is_empty() && path.starts_with('/') {
        "/".to_string()
    } else {
        trimmed.to_string()
    }
}

pub(crate) fn normalize_path_for_identity(path: &PathText) -> String {
    trim_trailing_slashes(normalize_tmp_alias(&path.replace('\\', "/")))
}

pub(crate) fn normalize_relative_path(path: &RelativePathText) -> String {
    path.replace('\\', "/").trim_matches('/').to_string()
}

pub(crate) fn relative_path_key(path: &RelativePathText) -> String {
    normalize_relative_path(path).to_lowercase()
}

pub(crate) fn has_hidden_segment(path: &RelativePathText) -> bool {
    normalize_relative_path(path)
        .split('/')
        .any(|segment| segment.starts_with('.'))
}

pub(crate) fn push_unique_relative_path(
    paths: &mut Vec<String>,
    path: impl AsRef<RelativePathText>,
) {
    let normalized = normalize_relative_path(path.as_ref());
    if normalized.is_empty() || has_hidden_segment(&normalized) {
        return;
    }
    let key = relative_path_key(&normalized);
    if !paths
        .iter()
        .any(|existing| relative_path_key(existing) == key)
    {
        paths.push(normalized);
    }
}

pub(crate) fn document_relative_path_string(
    document_root: &Path,
    file: &Path,
) -> Result<String, String> {
    let document_root_path = normalize_path_for_identity(&document_root.to_string_lossy());
    let file_path = normalize_path_for_identity(&file.to_string_lossy());
    if file_path == document_root_path {
        return Ok(String::new());
    }

    let prefix = format!("{document_root_path}/");
    file_path
        .strip_prefix(&prefix)
        .map(normalize_relative_path)
        .ok_or_else(|| {
            format!("ink:i18n-error:{}", serde_json::json!({
                "key": "native.error.fileOutsideDocumentFolder",
                "values": {"path": file.display().to_string(), "documentRoot": document_root.display().to_string()}
            }))
        })
}

pub(crate) fn document_relative_markdown_stem(path: &Path, document_root: &Path) -> String {
    let relative = document_relative_path_string(document_root, path)
        .unwrap_or_else(|_| normalize_path_for_identity(&path.to_string_lossy()));
    relative
        .strip_suffix(".md")
        .unwrap_or(&relative)
        .to_string()
}

#[cfg(test)]
mod tests {
    #[test]
    fn outside_document_path_reports_localized_error_with_literal_paths() {
        let error =
            document_relative_path_string(Path::new("/documents"), Path::new("/outside/a.md"))
                .unwrap_err();
        let payload: serde_json::Value =
            serde_json::from_str(error.strip_prefix("ink:i18n-error:").unwrap()).unwrap();
        assert_eq!(
            payload,
            serde_json::json!({
                "key": "native.error.fileOutsideDocumentFolder",
                "values": {"path": "/outside/a.md", "documentRoot": "/documents"}
            })
        );
    }

    use super::*;

    #[test]
    fn test_document_root_relative_path_string_normalizes_tmp_alias_and_backslashes() {
        assert_eq!(
            document_relative_path_string(
                Path::new("/private/tmp/ink-vault"),
                Path::new("/tmp/ink-vault/projects\\active.md"),
            )
            .unwrap(),
            "projects/active.md"
        );
    }

    #[test]
    fn test_relative_path_key_is_case_insensitive_without_changing_output_path() {
        let mut paths = vec![];
        push_unique_relative_path(&mut paths, "Projects\\Active.md");
        push_unique_relative_path(&mut paths, "projects/active.md");

        assert_eq!(paths, vec!["Projects/Active.md"]);
        assert_eq!(
            relative_path_key("Projects\\Active.md"),
            "projects/active.md"
        );
    }
}
