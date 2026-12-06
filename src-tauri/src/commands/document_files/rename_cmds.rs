use crate::commands::expand_tilde;
use crate::filesystem::{self, DetectedRename, RenameResult};
use serde::Deserialize;
use std::path::Path;

use super::boundary::{
    with_boundary, with_existing_path_in_requested_root, with_requested_root, with_validated_path,
    ValidatedPathMode,
};

struct RequestedDocumentPath<'a> {
    document_root_path: &'a str,
    file_path: &'a str,
}

struct ValidatedDocumentPath<'a> {
    document_root_path: &'a str,
    file_path: &'a str,
}

impl<'a> RequestedDocumentPath<'a> {
    fn new(document_root_path: &'a str, file_path: &'a str) -> Self {
        Self {
            document_root_path,
            file_path,
        }
    }
}

fn with_document_path_in_document_root<T>(
    request: RequestedDocumentPath<'_>,
    action: impl FnOnce(ValidatedDocumentPath<'_>) -> Result<T, String>,
) -> Result<T, String> {
    with_existing_path_in_requested_root(
        request.document_root_path,
        request.file_path,
        |requested_root, validated_path| {
            action(ValidatedDocumentPath {
                document_root_path: requested_root,
                file_path: validated_path,
            })
        },
    )
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MoveDocumentToRootCommandArgs {
    source_document_root_path: String,
    destination_document_root_path: String,
    old_path: String,
    replacement_target: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenameDocumentCommandArgs {
    document_root_path: String,
    old_path: String,
    new_title: String,
    old_title: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenameDocumentFilenameCommandArgs {
    document_root_path: String,
    old_path: String,
    new_filename_stem: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MoveDocumentToFolderCommandArgs {
    document_root_path: String,
    old_path: String,
    folder_path: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DocumentRootCommandArgs {
    document_root_path: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateWikilinksForRenamesCommandArgs {
    document_root_path: String,
    renames: Vec<DetectedRename>,
}

enum DocumentRenameCommandArgs {
    Title {
        new_title: String,
        old_title: Option<String>,
    },
    Filename {
        new_filename_stem: String,
    },
}

impl DocumentRenameCommandArgs {
    fn run(self, document: ValidatedDocumentPath<'_>) -> Result<RenameResult, String> {
        match self {
            Self::Title {
                new_title,
                old_title,
            } => filesystem::rename_document(filesystem::RenameDocumentRequest {
                document_root_path: document.document_root_path,
                old_path: document.file_path,
                new_title: &new_title,
                old_title_hint: old_title.as_deref(),
            }),
            Self::Filename { new_filename_stem } => {
                filesystem::rename_document_filename(filesystem::RenameDocumentFilenameRequest {
                    document_root_path: document.document_root_path,
                    old_path: document.file_path,
                    new_filename_stem: &new_filename_stem,
                })
            }
        }
    }
}

struct PendingDocumentRenameCommand {
    document_root_path: String,
    old_path: String,
    args: DocumentRenameCommandArgs,
}

enum PublicDocumentRenameCommandArgs {
    Title(RenameDocumentCommandArgs),
    Filename(RenameDocumentFilenameCommandArgs),
}

fn pending_document_rename(
    document_root_path: String,
    old_path: String,
    args: DocumentRenameCommandArgs,
) -> PendingDocumentRenameCommand {
    PendingDocumentRenameCommand {
        document_root_path,
        old_path,
        args,
    }
}

fn rename_existing_document(command: PendingDocumentRenameCommand) -> Result<RenameResult, String> {
    let request = RequestedDocumentPath::new(&command.document_root_path, &command.old_path);
    with_document_path_in_document_root(request, |document| command.args.run(document))
}

fn rename_public_document(args: PublicDocumentRenameCommandArgs) -> Result<RenameResult, String> {
    let command = match args {
        PublicDocumentRenameCommandArgs::Title(args) => pending_document_rename(
            args.document_root_path,
            args.old_path,
            DocumentRenameCommandArgs::Title {
                new_title: args.new_title,
                old_title: args.old_title,
            },
        ),
        PublicDocumentRenameCommandArgs::Filename(args) => pending_document_rename(
            args.document_root_path,
            args.old_path,
            DocumentRenameCommandArgs::Filename {
                new_filename_stem: args.new_filename_stem,
            },
        ),
    };
    rename_existing_document(command)
}

#[tauri::command]
pub fn rename_document(args: RenameDocumentCommandArgs) -> Result<RenameResult, String> {
    rename_public_document(PublicDocumentRenameCommandArgs::Title(args))
}

#[tauri::command]
pub fn rename_document_filename(
    args: RenameDocumentFilenameCommandArgs,
) -> Result<RenameResult, String> {
    if crate::document_access::authorized_file(&args.old_path, false).is_some()
        && with_requested_root(&args.document_root_path, |_| Ok(())).is_err()
    {
        return crate::document_access::rename_file(
            Path::new(&args.old_path),
            &args.new_filename_stem,
        );
    }
    rename_public_document(PublicDocumentRenameCommandArgs::Filename(args))
}

fn run_folder_move(args: MoveDocumentToFolderCommandArgs) -> Result<RenameResult, String> {
    let request = RequestedDocumentPath::new(&args.document_root_path, &args.old_path);
    with_document_path_in_document_root(request, |document| {
        let trimmed_folder_path = args.folder_path.trim();
        let folder_absolute_path = Path::new(document.document_root_path).join(trimmed_folder_path);
        with_validated_path(
            folder_absolute_path.to_string_lossy().as_ref(),
            Some(args.document_root_path.as_str()),
            ValidatedPathMode::Existing,
            |validated_folder_path| {
                let validated_folder = Path::new(validated_folder_path);
                if !validated_folder.is_dir() {
                    return Err(format!("Folder does not exist: {trimmed_folder_path}"));
                }
                filesystem::move_document_to_folder(filesystem::MoveDocumentToFolderRequest {
                    document_root_path: document.document_root_path,
                    old_path: document.file_path,
                    destination_folder_path: validated_folder_path,
                })
            },
        )
    })
}

#[tauri::command]
pub fn move_document_to_folder(
    args: MoveDocumentToFolderCommandArgs,
) -> Result<RenameResult, String> {
    run_folder_move(args)
}

#[tauri::command]
pub fn move_document_to_root(args: MoveDocumentToRootCommandArgs) -> Result<RenameResult, String> {
    let request = RequestedDocumentPath::new(&args.source_document_root_path, &args.old_path);
    with_document_path_in_document_root(request, |document| {
        let source_root_path = Path::new(document.document_root_path);
        let old_file = Path::new(document.file_path);
        let relative_path = old_file.strip_prefix(source_root_path).map_err(|_| {
            r#"ink:i18n-error:{"key":"native.error.pathOutsideSourceFolder"}"#.to_string()
        })?;
        let relative_path = relative_path.to_string_lossy();

        with_boundary(
            Some(&args.destination_document_root_path),
            |destination_boundary| {
                let destination_path = destination_boundary.child_path(relative_path.as_ref())?;
                let destination_root = destination_boundary
                    .requested_root()
                    .to_string_lossy()
                    .into_owned();
                let destination_path = destination_path.to_string_lossy().into_owned();
                filesystem::move_document_to_root(filesystem::MoveDocumentToRootRequest {
                    source_document_root_path: document.document_root_path,
                    destination_document_root_path: &destination_root,
                    old_path: document.file_path,
                    destination_path: &destination_path,
                    replacement_target: args.replacement_target.as_deref(),
                })
            },
        )
    })
}

#[tauri::command]
pub async fn detect_renames(args: DocumentRootCommandArgs) -> Result<Vec<DetectedRename>, String> {
    let document_root_path = expand_tilde(&args.document_root_path).into_owned();
    tokio::task::spawn_blocking(move || filesystem::detect_renames(Path::new(&document_root_path)))
        .await
        .map_err(|error| format!("Rename detection task panicked: {error}"))?
}

#[tauri::command]
pub fn update_wikilinks_for_renames(
    args: UpdateWikilinksForRenamesCommandArgs,
) -> Result<usize, String> {
    let document_root_path = expand_tilde(&args.document_root_path);
    filesystem::update_wikilinks_for_renames(Path::new(document_root_path.as_ref()), &args.renames)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::TempDir;

    #[test]
    fn rename_detection_requests_deserialize_document_root_arguments() {
        let detection: DocumentRootCommandArgs = serde_json::from_value(serde_json::json!({
            "documentRootPath": "/documents"
        }))
        .unwrap();
        assert_eq!(detection.document_root_path, "/documents");
        let update: UpdateWikilinksForRenamesCommandArgs =
            serde_json::from_value(serde_json::json!({
                "documentRootPath": "/documents",
                "renames": [{ "old_path": "old.md", "new_path": "new.md" }]
            }))
            .unwrap();
        assert_eq!(update.document_root_path, "/documents");
        assert_eq!(update.renames[0].new_path, "new.md");
    }

    fn assert_root_contract<T: serde::de::DeserializeOwned>(mut payload: serde_json::Value) {
        payload["documentRootPath"] = serde_json::json!("/documents");
        assert!(serde_json::from_value::<T>(payload.clone()).is_ok());
        payload.as_object_mut().unwrap().remove("documentRootPath");
        payload["vaultPath"] = serde_json::json!("/documents");
        assert!(serde_json::from_value::<T>(payload).is_err());
    }

    #[test]
    fn rename_requests_require_document_root_fields() {
        assert_root_contract::<RenameDocumentCommandArgs>(serde_json::json!({
            "oldPath": "/documents/old.md", "newTitle": "New"
        }));
        assert_root_contract::<RenameDocumentFilenameCommandArgs>(serde_json::json!({
            "oldPath": "/documents/old.md", "newFilenameStem": "new"
        }));
    }

    #[test]
    fn folder_moves_require_document_root_fields() {
        assert_root_contract::<MoveDocumentToFolderCommandArgs>(serde_json::json!({
            "oldPath": "/documents/old.md", "folderPath": "Projects"
        }));
    }

    #[test]
    fn workspace_move_requires_explicit_source_and_destination_document_roots() {
        let payload = serde_json::json!({
            "sourceDocumentRootPath": "/source", "destinationDocumentRootPath": "/destination",
            "oldPath": "/source/document.md"
        });
        assert!(serde_json::from_value::<MoveDocumentToRootCommandArgs>(payload.clone()).is_ok());
        for (current, previous) in [
            ("sourceDocumentRootPath", "sourceVaultPath"),
            ("destinationDocumentRootPath", "destinationVaultPath"),
        ] {
            let mut missing_root = payload.clone();
            let value = missing_root
                .as_object_mut()
                .unwrap()
                .remove(current)
                .unwrap();
            missing_root[previous] = value;
            assert!(serde_json::from_value::<MoveDocumentToRootCommandArgs>(missing_root).is_err());
        }
    }

    fn document_root_path(dir: &TempDir) -> String {
        dir.path().to_string_lossy().into_owned()
    }

    fn write_note(dir: &TempDir, relative_path: &str, content: &str) -> String {
        let path = dir.path().join(relative_path);
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).unwrap();
        }
        fs::write(&path, content).unwrap();
        path.to_string_lossy().into_owned()
    }

    #[test]
    fn rename_note_command_updates_title_file_and_links() {
        let dir = TempDir::new().unwrap();
        let document_root = document_root_path(&dir);
        let old_path = write_note(
            &dir,
            "old-title.md",
            "---\ntitle: Old Title\n---\n# Old Title\n",
        );
        let linked_path = write_note(&dir, "linked.md", "See [[Old Title]].\n");

        let result = rename_document(RenameDocumentCommandArgs {
            document_root_path: document_root.clone(),
            old_path: old_path.clone(),
            new_title: "New Title".to_string(),
            old_title: None,
        })
        .unwrap();

        assert!(result.new_path.ends_with("new-title.md"));
        assert!(!Path::new(&old_path).exists());
        assert!(Path::new(&result.new_path).exists());
        assert!(fs::read_to_string(linked_path)
            .unwrap()
            .contains("[[new-title]]"));
        assert_eq!(result.failed_updates, 0);
    }

    #[test]
    fn filename_and_folder_commands_preserve_note_content() {
        let dir = TempDir::new().unwrap();
        let document_root = document_root_path(&dir);
        let old_path = write_note(
            &dir,
            "draft.md",
            "---\ntitle: Draft Title\n---\n# Draft Title\n",
        );

        let renamed = rename_document_filename(RenameDocumentFilenameCommandArgs {
            document_root_path: document_root.clone(),
            old_path,
            new_filename_stem: "custom-name".to_string(),
        })
        .unwrap();
        assert!(renamed.new_path.ends_with("custom-name.md"));

        fs::create_dir(dir.path().join("Projects")).unwrap();
        let moved = move_document_to_folder(MoveDocumentToFolderCommandArgs {
            document_root_path: document_root.clone(),
            old_path: renamed.new_path.clone(),
            folder_path: "Projects".to_string(),
        })
        .unwrap();

        assert!(moved.new_path.ends_with("Projects/custom-name.md"));
        assert!(fs::read_to_string(moved.new_path)
            .unwrap()
            .contains("Draft Title"));
    }

    #[test]
    fn move_note_to_workspace_command_preserves_relative_path() {
        let source = TempDir::new().unwrap();
        let destination = TempDir::new().unwrap();
        let source_document_root = document_root_path(&source);
        let destination_document_root = document_root_path(&destination);
        let old_path = write_note(
            &source,
            "Projects/draft.md",
            "---\ntitle: Draft Title\n---\n# Draft Title\n",
        );
        let linked_path = write_note(&source, "linked.md", "See [[Draft Title]].\n");

        let moved = move_document_to_root(MoveDocumentToRootCommandArgs {
            source_document_root_path: source_document_root,
            destination_document_root_path: destination_document_root.clone(),
            old_path: old_path.clone(),
            replacement_target: Some("team/Projects/draft".to_string()),
        })
        .unwrap();

        assert!(!Path::new(&old_path).exists());
        assert!(moved.new_path.ends_with("Projects/draft.md"));
        assert!(moved.new_path.starts_with(&destination_document_root));
        assert!(fs::read_to_string(moved.new_path)
            .unwrap()
            .contains("Draft Title"));
        assert!(fs::read_to_string(linked_path)
            .unwrap()
            .contains("[[team/Projects/draft]]"));
    }

    #[tokio::test]
    async fn detected_rename_commands_route_through_document_root() {
        let dir = TempDir::new().unwrap();
        let document_root = document_root_path(&dir);
        write_note(&dir, "project-plan.md", "# Project Plan\n");

        crate::git::init_repo(&document_root).unwrap();
        let old_path = dir.path().join("project-plan.md");
        let new_path = dir.path().join("plans.md");
        fs::rename(&old_path, &new_path).unwrap();
        crate::hidden_command("git")
            .args(["add", "-A"])
            .current_dir(dir.path())
            .output()
            .unwrap();

        let renames = detect_renames(DocumentRootCommandArgs {
            document_root_path: document_root.clone(),
        })
        .await
        .unwrap();
        assert_eq!(renames.len(), 1);
        assert_eq!(renames[0].old_path, "project-plan.md");
        assert_eq!(renames[0].new_path, "plans.md");

        assert_eq!(
            update_wikilinks_for_renames(UpdateWikilinksForRenamesCommandArgs {
                document_root_path: document_root,
                renames,
            })
            .unwrap(),
            0,
        );
    }

    #[test]
    fn move_note_to_folder_accepts_empty_folder_as_document_root_root() {
        let dir = TempDir::new().unwrap();
        let document_root = document_root_path(&dir);
        let document = write_note(&dir, "projects/document.md", "# Note\n");

        let result = move_document_to_folder(MoveDocumentToFolderCommandArgs {
            document_root_path: document_root,
            old_path: document,
            folder_path: "  ".to_string(),
        })
        .unwrap();

        assert!(result.new_path.ends_with("document.md"));
        assert!(dir.path().join("document.md").exists());
        assert!(!dir.path().join("projects/document.md").exists());
    }
}
