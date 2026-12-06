pub(crate) mod filename_rules;
mod folders;
pub(crate) mod path_identity;
mod rename;
mod rename_transaction;
mod trash;

pub use folders::{delete_folder, rename_folder, FolderRenameResult};
pub(crate) use rename::recover_pending_rename_transactions;
pub use rename::{
    detect_renames, move_document_to_folder, move_document_to_root, rename_document,
    rename_document_filename, update_wikilinks_for_renames, DetectedRename,
    MoveDocumentToFolderRequest, MoveDocumentToRootRequest, RenameDocumentFilenameRequest,
    RenameDocumentRequest, RenameResult,
};
pub use trash::{batch_delete_documents, delete_document};
