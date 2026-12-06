use serde::Serialize;
use std::path::{Component, Path, PathBuf};

use super::git_command_at;

const RELATION_NONE: &str = "none";
const RELATION_ANCESTOR: &str = "ancestor";
const RELATION_SAME: &str = "same";

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct GitDocumentScope {
    document_root: PathBuf,
    repository_root: PathBuf,
    document_pathspec: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct GitDocumentContext {
    #[serde(rename = "documentRootPath")]
    pub document_root_path: String,
    #[serde(rename = "repositoryRoot")]
    pub repository_root: Option<String>,
    #[serde(rename = "relativePathspec")]
    pub relative_pathspec: Option<String>,
    #[serde(rename = "rootRelation")]
    pub root_relation: String,
    #[serde(rename = "resolutionFailure")]
    pub resolution_failure: Option<String>,
}

impl GitDocumentScope {
    pub(crate) fn resolve(document_root: &Path) -> Result<Option<Self>, String> {
        if !document_root.is_dir() {
            return Err("invalid_document_root".to_string());
        }

        let output = git_command_at(document_root)
            .and_then(|mut command| command.args(["rev-parse", "--show-prefix"]).output())
            .map_err(|_| "provider_unavailable".to_string())?;
        if !output.status.success() {
            return Ok(None);
        }

        let resolved_document_root = document_root
            .canonicalize()
            .map_err(|_| "document_root_resolution_failed".to_string())?;
        let document_pathspec = normalize_prefix(&String::from_utf8_lossy(&output.stdout))?;
        let repository_root = ancestor_for_prefix(&resolved_document_root, &document_pathspec)?;

        Ok(Some(Self {
            document_root: document_root.to_path_buf(),
            repository_root,
            document_pathspec,
        }))
    }

    pub(crate) fn repository_root(&self) -> &Path {
        &self.repository_root
    }

    pub(crate) fn document_root(&self) -> &Path {
        &self.document_root
    }

    pub(crate) fn document_pathspec(&self) -> &str {
        if self.document_pathspec.is_empty() {
            "."
        } else {
            &self.document_pathspec
        }
    }

    pub(crate) fn uses_parent_repository(&self) -> bool {
        !self.document_pathspec.is_empty()
    }

    pub(crate) fn repository_relative_path(&self, document_relative_path: &Path) -> String {
        let suffix = path_to_git_string(document_relative_path);
        if self.document_pathspec.is_empty() {
            return suffix;
        }
        if suffix.is_empty() {
            return self.document_pathspec.clone();
        }
        format!("{}/{}", self.document_pathspec, suffix)
    }

    pub(crate) fn document_relative_path(&self, repository_relative_path: &str) -> Option<String> {
        let repo_path = normalize_git_path(repository_relative_path);
        if self.document_pathspec.is_empty() {
            return Some(repo_path);
        }
        repo_path
            .strip_prefix(&self.document_pathspec)
            .and_then(|suffix| suffix.strip_prefix('/'))
            .map(ToOwned::to_owned)
    }

    fn relation(&self) -> &'static str {
        if self.document_pathspec.is_empty() {
            RELATION_SAME
        } else {
            RELATION_ANCESTOR
        }
    }
}

pub fn get_git_document_context(document_root_path: impl AsRef<Path>) -> GitDocumentContext {
    let document_root_path = document_root_path.as_ref();
    match GitDocumentScope::resolve(document_root_path) {
        Ok(Some(scope)) => GitDocumentContext {
            document_root_path: display_path(scope.document_root()),
            repository_root: Some(display_path(scope.repository_root())),
            relative_pathspec: Some(scope.document_pathspec.clone()),
            root_relation: scope.relation().to_string(),
            resolution_failure: None,
        },
        Ok(None) => GitDocumentContext {
            document_root_path: display_path(document_root_path),
            repository_root: None,
            relative_pathspec: None,
            root_relation: RELATION_NONE.to_string(),
            resolution_failure: None,
        },
        Err(category) => GitDocumentContext {
            document_root_path: display_path(document_root_path),
            repository_root: None,
            relative_pathspec: None,
            root_relation: RELATION_NONE.to_string(),
            resolution_failure: Some(category),
        },
    }
}

fn normalize_prefix(prefix: &str) -> Result<String, String> {
    let prefix = normalize_git_path(prefix.trim().trim_end_matches('/'));
    if prefix.is_empty() {
        return Ok(String::new());
    }
    if is_invalid_prefix(&prefix) {
        return Err("invalid_git_prefix".to_string());
    }
    Ok(prefix)
}

fn is_invalid_prefix(prefix: &str) -> bool {
    prefix.starts_with('/') || prefix.split('/').any(is_invalid_prefix_part)
}

fn is_invalid_prefix_part(part: &str) -> bool {
    part.is_empty() || matches!(part, "." | "..")
}

fn ancestor_for_prefix(document_root: &Path, prefix: &str) -> Result<PathBuf, String> {
    let depth = prefix.split('/').filter(|part| !part.is_empty()).count();
    let mut repository_root = document_root.to_path_buf();
    for _ in 0..depth {
        if !repository_root.pop() {
            return Err("invalid_git_prefix".to_string());
        }
    }
    Ok(repository_root)
}

fn path_to_git_string(path: &Path) -> String {
    path.components()
        .filter_map(|component| match component {
            Component::Normal(value) => Some(value.to_string_lossy().into_owned()),
            Component::CurDir => None,
            _ => None,
        })
        .collect::<Vec<_>>()
        .join("/")
}

fn normalize_git_path(path: &str) -> String {
    path.replace('\\', "/")
}

fn display_path(path: &Path) -> String {
    path.to_string_lossy().into_owned()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::git::tests::setup_git_repo;
    use crate::git::{get_modified_files_with_stats, git_command};
    use std::fs;

    #[test]
    fn document_context_serializes_directory_and_repository_as_distinct_scopes() {
        let repository = setup_git_repo();
        let documents = repository.path().join("docs");
        fs::create_dir(&documents).unwrap();
        let context = serde_json::to_value(get_git_document_context(&documents)).unwrap();
        assert_eq!(
            context,
            serde_json::json!({
                "documentRootPath": display_path(&documents),
                "repositoryRoot": display_path(&repository.path().canonicalize().unwrap()),
                "relativePathspec": "docs",
                "rootRelation": "ancestor",
                "resolutionFailure": null
            })
        );
    }

    #[test]
    fn resolves_repository_root_document_root() {
        let dir = setup_git_repo();
        let scope = GitDocumentScope::resolve(dir.path()).unwrap().unwrap();

        assert_eq!(scope.repository_root(), dir.path().canonicalize().unwrap());
        assert_eq!(scope.document_pathspec(), ".");
        assert_eq!(scope.relation(), RELATION_SAME);
    }

    #[test]
    fn resolves_nested_document_root_and_maps_paths_at_one_boundary() {
        let dir = setup_git_repo();
        let fixture_document_root = dir.path().join("docs").join("user guides");
        fs::create_dir_all(&fixture_document_root).unwrap();

        let scope = GitDocumentScope::resolve(&fixture_document_root)
            .unwrap()
            .unwrap();

        assert_eq!(scope.repository_root(), dir.path().canonicalize().unwrap());
        assert_eq!(scope.document_pathspec(), "docs/user guides");
        assert_eq!(
            scope.repository_relative_path(Path::new("intro.md")),
            "docs/user guides/intro.md"
        );
        assert_eq!(
            scope.document_relative_path("docs/user guides/intro.md"),
            Some("intro.md".to_string())
        );
        assert_eq!(scope.document_relative_path("src/outside.md"), None);
    }

    #[test]
    fn reports_gitless_document_root_without_failure() {
        let dir = tempfile::TempDir::new().unwrap();
        let info = get_git_document_context(dir.path());

        assert_eq!(info.root_relation, RELATION_NONE);
        assert_eq!(info.repository_root, None);
        assert_eq!(info.resolution_failure, None);
    }

    #[test]
    fn nested_document_root_status_excludes_parent_repository_changes() {
        let dir = setup_git_repo();
        let repository = dir.path();
        let fixture_document_root = repository.join("docs");
        fs::create_dir(&fixture_document_root).unwrap();
        fs::create_dir(repository.join("src")).unwrap();
        fs::write(fixture_document_root.join("guide.md"), "# Guide\n").unwrap();
        fs::write(repository.join("outside.md"), "# Outside\n").unwrap();
        fs::write(repository.join("src/app.md"), "# Source docs\n").unwrap();
        git_command()
            .args(["add", "-A"])
            .current_dir(repository)
            .output()
            .unwrap();
        git_command()
            .args(["commit", "-m", "initial"])
            .current_dir(repository)
            .output()
            .unwrap();

        fs::write(
            fixture_document_root.join("guide.md"),
            "# Guide\n\nUpdated.\n",
        )
        .unwrap();
        fs::write(fixture_document_root.join("new note.md"), "# New\n").unwrap();
        fs::write(repository.join("outside.md"), "# Outside changed\n").unwrap();
        fs::write(repository.join("src/app.md"), "# Source docs changed\n").unwrap();

        let files = get_modified_files_with_stats(&fixture_document_root).unwrap();
        assert_eq!(
            files
                .iter()
                .map(|file| file.relative_path.as_str())
                .collect::<Vec<_>>(),
            vec!["guide.md", "new note.md"]
        );
        assert!(files
            .iter()
            .all(|file| Path::new(&file.path).starts_with(&fixture_document_root)));
        assert_eq!(files[0].added_lines, Some(2));
        assert_eq!(files[1].added_lines, Some(1));
    }
    #[test]
    fn invalid_document_roots_report_failure_without_a_repository() {
        let directory = tempfile::tempdir().unwrap();
        let file = directory.path().join("file.md");
        fs::write(&file, "unchanged").unwrap();
        for path in [file.clone(), directory.path().join("missing")] {
            let context = get_git_document_context(&path);
            assert_eq!(context.document_root_path, display_path(&path));
            assert_eq!(context.repository_root, None);
            assert_eq!(context.relative_pathspec, None);
            assert_eq!(context.root_relation, "none");
            assert_eq!(
                context.resolution_failure.as_deref(),
                Some("invalid_document_root")
            );
        }
        assert_eq!(fs::read_to_string(file).unwrap(), "unchanged");
    }

    #[test]
    fn repository_scope_rejects_traversal_and_preserves_literal_names() {
        for prefix in [
            "/docs",
            "../docs",
            "docs/../src",
            "docs//nested",
            "docs/./nested",
        ] {
            assert_eq!(normalize_prefix(prefix), Err("invalid_git_prefix".into()));
        }
        assert_eq!(
            normalize_prefix("docs/..literal"),
            Ok("docs/..literal".into())
        );
        assert_eq!(
            normalize_prefix(" docs/user guides/\n"),
            Ok("docs/user guides".into())
        );
        assert!(ancestor_for_prefix(Path::new("/"), "too/deep").is_err());
        let repository = setup_git_repo();
        let documents = repository.path().join("docs");
        fs::create_dir(&documents).unwrap();
        let scope = GitDocumentScope::resolve(&documents).unwrap().unwrap();
        assert_eq!(scope.repository_relative_path(Path::new("")), "docs");
        assert_eq!(scope.document_relative_path("docs-other/file.md"), None);
        assert_eq!(scope.document_relative_path("docs"), None);
    }

    #[cfg(unix)]
    #[test]
    fn symlinked_directory_keeps_the_real_repository_subtree() {
        let repository = setup_git_repo();
        let documents = repository.path().join("docs");
        fs::create_dir(&documents).unwrap();
        let alias_directory = tempfile::tempdir().unwrap();
        let alias = alias_directory.path().join("selected");
        std::os::unix::fs::symlink(&documents, &alias).unwrap();
        let context = get_git_document_context(&alias);
        assert_eq!(context.document_root_path, display_path(&alias));
        assert_eq!(
            context.repository_root,
            Some(display_path(&repository.path().canonicalize().unwrap()))
        );
        assert_eq!(context.relative_pathspec.as_deref(), Some("docs"));
        assert_eq!(context.root_relation, "ancestor");
        assert_eq!(context.resolution_failure, None);
    }
}
