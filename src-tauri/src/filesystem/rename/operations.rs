//! Existing document rename and move operations, separated from text/link helpers.

use super::{
    collect_legacy_wikilink_targets, create_new_document_file, ensure_existing_document,
    finalize_rename, load_document_for_title_rename, normalize_filename_stem,
    persist_title_only_update, recover_pending_rename_transactions, remove_created_file,
    title_to_slug, to_path_stem, unchanged_result, update_document_title_in_content,
    update_wikilinks_in_document_root, validate_new_title, LoadedDocument,
    MoveDocumentToFolderRequest, MoveDocumentToRootRequest, RenameDocumentFilenameRequest,
    RenameDocumentRequest, RenameResult, WikilinkUpdateSummary,
};
use crate::filesystem::rename_transaction::{CommittedRename, RenameWorkspace};
use std::fs;
use std::path::{Path, PathBuf};

struct TitleRenamePlan<'a> {
    loaded: LoadedDocument,
    new_title: &'a str,
    expected_filename: String,
    title_unchanged: bool,
    filename_matches: bool,
}

impl TitleRenamePlan<'_> {
    fn is_unchanged(&self) -> bool {
        self.title_unchanged && self.filename_matches
    }

    fn updated_content(&self) -> String {
        if self.title_unchanged {
            self.loaded.content.clone()
        } else {
            update_document_title_in_content(&self.loaded.content, self.new_title)
        }
    }
}

fn prepare_title_rename<'a>(
    root: &Path,
    old_file: &Path,
    request: RenameDocumentRequest<'a>,
) -> Result<TitleRenamePlan<'a>, String> {
    recover_pending_rename_transactions(root)?;
    ensure_existing_document(old_file)?;
    let new_title = validate_new_title(request.new_title)?;
    let loaded = load_document_for_title_rename(old_file, request.old_title_hint)?;
    let expected_filename = format!("{}.md", title_to_slug(new_title));
    let title_unchanged = loaded.title == new_title;
    let filename_matches = loaded.filename == expected_filename;
    Ok(TitleRenamePlan {
        loaded,
        new_title,
        expected_filename,
        title_unchanged,
        filename_matches,
    })
}

fn rename_title_file(
    workspace: &RenameWorkspace,
    old_path: &str,
    old_file: &Path,
    content: &str,
    filename: &str,
) -> Result<CommittedRename, String> {
    let parent = old_file
        .parent()
        .ok_or("Cannot determine parent directory")?;
    workspace
        .operation(old_path, old_file)
        .rename_with_candidates(workspace.stage_document_content(content)?, filename, parent)
}

/// Rename title/frontmatter and filename, then rewrite existing document links.
/// The caller's title hint still identifies links after a preceding content save.
pub fn rename_document(request: RenameDocumentRequest<'_>) -> Result<RenameResult, String> {
    let root = Path::new(request.document_root_path);
    let old_file = Path::new(request.old_path);
    let plan = prepare_title_rename(root, old_file, request)?;
    if plan.is_unchanged() {
        return Ok(unchanged_result(old_file));
    }
    let updated_content = plan.updated_content();
    let workspace = RenameWorkspace::new(root)?;
    if plan.filename_matches {
        return persist_title_only_update(&workspace, old_file, &updated_content);
    }
    let committed = rename_title_file(
        &workspace,
        request.old_path,
        old_file,
        &updated_content,
        &plan.expected_filename,
    )?;
    let old_path_stem = to_path_stem(old_file, root);
    let old_targets = collect_legacy_wikilink_targets(&plan.loaded.title, &old_path_stem);
    Ok(finalize_rename(root, &old_targets, committed.new_file()))
}

fn prepare_sibling_destination(
    root: &Path,
    old_file: &Path,
    filename: &str,
) -> Result<(PathBuf, RenameWorkspace), String> {
    let parent = old_file
        .parent()
        .ok_or("Cannot determine parent directory")?;
    let new_file = parent.join(filename);
    let workspace = RenameWorkspace::new(root)?;
    Ok((new_file, workspace))
}

fn rename_exact_file(
    workspace: &RenameWorkspace,
    old_path: &str,
    old_file: &Path,
    content: &str,
    new_file: &Path,
) -> Result<CommittedRename, String> {
    workspace
        .operation(old_path, old_file)
        .rename_exact(workspace.stage_document_content(content)?, new_file)
}

/// Rename only the file path stem while preserving title/frontmatter content.
pub fn rename_document_filename(
    request: RenameDocumentFilenameRequest<'_>,
) -> Result<RenameResult, String> {
    let root = Path::new(request.document_root_path);
    let old_file = Path::new(request.old_path);
    recover_pending_rename_transactions(root)?;
    ensure_existing_document(old_file)?;
    let normalized_stem = normalize_filename_stem(request.new_filename_stem)?;
    let loaded = load_document_for_title_rename(old_file, None)?;
    let new_filename = format!("{normalized_stem}.md");
    if loaded.filename == new_filename {
        return Ok(unchanged_result(old_file));
    }
    let (new_file, workspace) = prepare_sibling_destination(root, old_file, &new_filename)?;
    let committed = rename_exact_file(
        &workspace,
        request.old_path,
        old_file,
        &loaded.content,
        &new_file,
    )?;
    let old_path_stem = to_path_stem(old_file, root);
    let old_targets = collect_legacy_wikilink_targets(&loaded.title, &old_path_stem);
    Ok(finalize_rename(root, &old_targets, committed.new_file()))
}

fn validate_destination_folder(destination: &Path, display_path: &str) -> Result<(), String> {
    if !destination.exists() {
        return Err(format!("Folder does not exist: {display_path}"));
    }
    if !destination.is_dir() {
        return Err(format!("Folder is not a directory: {display_path}"));
    }
    Ok(())
}

/// Move a note into a different folder while preserving its filename and content.
pub fn move_document_to_folder(
    request: MoveDocumentToFolderRequest<'_>,
) -> Result<RenameResult, String> {
    let root = Path::new(request.document_root_path);
    let old_file = Path::new(request.old_path);
    let destination = Path::new(request.destination_folder_path);
    recover_pending_rename_transactions(root)?;
    ensure_existing_document(old_file)?;
    validate_destination_folder(destination, request.destination_folder_path)?;
    let loaded = load_document_for_title_rename(old_file, None)?;
    let new_file = destination.join(&loaded.filename);
    if new_file == old_file {
        return Ok(unchanged_result(old_file));
    }
    let workspace = RenameWorkspace::new(root)?;
    let committed = rename_exact_file(
        &workspace,
        request.old_path,
        old_file,
        &loaded.content,
        &new_file,
    )?;
    let old_path_stem = to_path_stem(old_file, root);
    let old_targets = collect_legacy_wikilink_targets(&loaded.title, &old_path_stem);
    Ok(finalize_rename(root, &old_targets, committed.new_file()))
}

fn move_content_file(old_file: &Path, new_file: &Path, content: &str) -> Result<(), String> {
    create_new_document_file(new_file, content)?;
    if let Err(error) = fs::remove_file(old_file) {
        remove_created_file(new_file);
        return Err(format!(
            "Failed to remove {}: {}",
            old_file.display(),
            error
        ));
    }
    Ok(())
}

fn finalize_workspace_move(
    request: MoveDocumentToRootRequest<'_>,
    old_title: &str,
) -> RenameResult {
    let source = Path::new(request.source_document_root_path);
    let destination = Path::new(request.destination_document_root_path);
    let old_file = Path::new(request.old_path);
    let new_file = Path::new(request.destination_path);
    let old_path_stem = to_path_stem(old_file, source);
    let old_targets = collect_legacy_wikilink_targets(old_title, &old_path_stem);
    let fallback_target = to_path_stem(new_file, destination);
    let replacement_target = request.replacement_target.unwrap_or(&fallback_target);
    let source_summary =
        update_wikilinks_in_document_root(source, &old_targets, replacement_target, new_file);
    let destination_summary = if source == destination {
        WikilinkUpdateSummary::default()
    } else {
        update_wikilinks_in_document_root(destination, &old_targets, replacement_target, new_file)
    };
    RenameResult {
        new_path: new_file.to_string_lossy().to_string(),
        updated_files: source_summary.updated_files + destination_summary.updated_files,
        failed_updates: source_summary.failed_updates + destination_summary.failed_updates,
    }
}

/// Move a note into another workspace while preserving its root-relative path.
pub fn move_document_to_root(
    request: MoveDocumentToRootRequest<'_>,
) -> Result<RenameResult, String> {
    let source = Path::new(request.source_document_root_path);
    let destination = Path::new(request.destination_document_root_path);
    let old_file = Path::new(request.old_path);
    let new_file = Path::new(request.destination_path);
    recover_pending_rename_transactions(source)?;
    recover_pending_rename_transactions(destination)?;
    ensure_existing_document(old_file)?;
    if new_file == old_file {
        return Ok(unchanged_result(old_file));
    }
    if new_file.exists() {
        return Err("A file with that name already exists".to_string());
    }
    let loaded = load_document_for_title_rename(old_file, None)?;
    move_content_file(old_file, new_file, &loaded.content)?;
    Ok(finalize_workspace_move(request, &loaded.title))
}

#[cfg(test)]
#[path = "tests/move_cleanup.rs"]
mod move_cleanup_tests;
