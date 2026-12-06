mod attachment_rename;
mod image;
mod remote_image;

pub use attachment_rename::{rename_attachment, AttachmentRenameRequest, AttachmentRenameResult};
pub use image::{copy_image_to_document_root, save_image};
pub use remote_image::download_remote_image;

use std::path::{Path, PathBuf};

/// Render resources named by the selected document without granting directory IO.
pub(crate) fn referenced_assets(path: &Path) -> Result<Vec<PathBuf>, String> {
    let mut assets = vec![path.to_path_buf()];
    let Some(parent) = path.parent() else {
        return Ok(assets);
    };
    let Ok(content) = std::fs::read_to_string(path) else {
        return Ok(assets);
    };
    let references = regex::Regex::new(
        r#"!\[[^\]\n]*\]\(\s*(?:<([^>\n]+)>|([^\)\n]+))|!\[\[([^\]\n]+)\]\]|(?:src|href)\s*=\s*["']([^"']+)["']"#,
    ).map_err(|error| error.to_string())?;
    for reference in references.captures_iter(&content) {
        let target = reference.iter().skip(1).flatten().next();
        if let Some(asset) = target.and_then(|value| resolve_resource(parent, value.as_str())) {
            assets.push(asset);
        }
    }
    assets.sort();
    assets.dedup();
    Ok(assets)
}

fn resolve_resource(parent: &Path, reference: &str) -> Option<PathBuf> {
    let value = reference
        .split(['?', '#', '|'])
        .next()?
        .split(" \"")
        .next()?
        .trim();
    if value.contains(':') || value.starts_with('/') {
        return None;
    }
    let candidate = local_resource_path(parent, value)?;
    (candidate.starts_with(parent) && candidate.is_file()).then_some(candidate)
}

fn local_resource_path(parent: &Path, value: &str) -> Option<PathBuf> {
    tauri::Url::from_directory_path(parent)
        .ok()?
        .join(value)
        .ok()?
        .to_file_path()
        .ok()?
        .canonicalize()
        .ok()
}

pub(crate) fn sync(app: &tauri::AppHandle, path: &str) -> Result<(), String> {
    use tauri::Manager;
    let file = crate::document_access::authorized_file(path, true)
        .ok_or("DOCUMENT_PATH_NOT_AUTHORIZED")?;
    let scope = app.asset_protocol_scope();
    for asset in referenced_assets(&file)? {
        scope.allow_file(asset).map_err(|error| error.to_string())?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::referenced_assets;
    use std::fs;

    #[test]
    fn renders_named_resources_without_authorizing_unreferenced_siblings() {
        let root = tempfile::tempdir().unwrap();
        let directory = root.path().canonicalize().unwrap();
        let document = directory.join("document.md");
        let image = directory.join("picture.png");
        let private = directory.join("private.md");
        fs::write(&image, "image bytes").unwrap();
        fs::write(&private, "private").unwrap();
        fs::write(
            &document,
            "![photo](picture.png)\n![remote](https://example.com/a.png)\n",
        )
        .unwrap();
        let assets = referenced_assets(&document).unwrap();
        assert!(assets.contains(&document));
        assert!(assets.contains(&image));
        assert!(!assets.contains(&private));
        assert_eq!(assets.len(), 2);
    }
    #[test]
    fn accepts_quoted_and_encoded_local_resource_names() {
        let root = tempfile::tempdir().unwrap();
        let directory = root.path().canonicalize().unwrap();
        let document = directory.join("document.md");
        let image = directory.join("my photo.png");
        fs::write(&image, "image").unwrap();
        for body in [
            "![image](<my photo.png>)",
            "![image](my%20photo.png)",
            "![image](./my photo.png)",
            "<img src=\"my photo.png\">",
        ] {
            fs::write(&document, body).unwrap();
            assert!(
                referenced_assets(&document).unwrap().contains(&image),
                "{body}"
            );
        }
    }
    #[test]
    fn missing_or_non_text_documents_keep_only_the_exact_asset() {
        let directory = tempfile::tempdir().unwrap();
        let missing = directory.path().join("missing.md");
        assert_eq!(referenced_assets(&missing).unwrap(), vec![missing]);
        let binary = directory.path().join("binary.md");
        fs::write(&binary, [0xff, 0xfe]).unwrap();
        assert_eq!(referenced_assets(&binary).unwrap(), vec![binary]);
        let root = std::path::Path::new("/");
        assert_eq!(referenced_assets(root).unwrap(), vec![root.to_path_buf()]);
    }

    #[cfg(unix)]
    #[test]
    fn resource_aliases_cannot_escape_the_selected_documents_directory() {
        let directory = tempfile::tempdir().unwrap();
        let root = directory.path().canonicalize().unwrap();
        let external = tempfile::tempdir().unwrap();
        let private = external.path().join("private.png");
        fs::write(&private, "private bytes").unwrap();
        std::os::unix::fs::symlink(&private, root.join("alias.png")).unwrap();
        let document = root.join("document.md");
        fs::write(&document, "![alias](alias.png)\n![escape](../private.png)\n![abs](/private.png)\n<img src=\"file:///private.png\">\n![missing](missing.png)").unwrap();
        assert_eq!(referenced_assets(&document).unwrap(), vec![document]);
        assert!(super::local_resource_path(std::path::Path::new("relative"), "file.png").is_none());
        assert_eq!(fs::read_to_string(private).unwrap(), "private bytes");
    }
}
