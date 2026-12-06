use crate::metadata_views::{self, ViewFile};

use super::boundary::with_boundary;

#[tauri::command]
pub fn list_views(document_root_path: String) -> Result<Vec<ViewFile>, String> {
    with_boundary(Some(document_root_path.as_str()), |boundary| {
        Ok(metadata_views::scan_views(boundary.requested_root()))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lists_existing_views_without_modifying_their_source() {
        let dir = tempfile::TempDir::new().unwrap();
        let views_dir = dir.path().join("views");
        std::fs::create_dir(&views_dir).unwrap();
        let source = "name: Existing\nfilters:\n  all: []\ncustom: keep\n";
        std::fs::write(views_dir.join("existing.yml"), source).unwrap();
        let views = list_views(dir.path().to_string_lossy().to_string()).unwrap();
        assert_eq!(views.len(), 1);
        assert_eq!(views[0].definition.name, "Existing");
        assert_eq!(
            std::fs::read_to_string(views_dir.join("existing.yml")).unwrap(),
            source
        );
    }
}
