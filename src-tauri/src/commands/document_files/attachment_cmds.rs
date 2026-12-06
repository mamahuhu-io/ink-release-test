use crate::document_assets::{self, AttachmentRenameRequest, AttachmentRenameResult};

use super::DocumentRootBoundary;

#[tauri::command]
pub fn rename_attachment(
    document_root_path: String,
    source_path: String,
    requested_name: String,
) -> Result<AttachmentRenameResult, String> {
    let boundary = DocumentRootBoundary::from_request(Some(&document_root_path))?;
    let validated = boundary.validate_existing_paths(&[source_path])?;
    document_assets::rename_attachment(AttachmentRenameRequest {
        requested_name: &requested_name,
        source_path: &validated[0],
        document_root_path: boundary.requested_root().to_string_lossy().as_ref(),
    })
}
