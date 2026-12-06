//! Only bytes uploaded to a leased draft can be exported beside a chosen document.
use crate::draft_file_io as io;
use base64::Engine;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Asset {
    pub id: String,
    pub path: String,
}
#[derive(Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Alias {
    file: String,
    url: String,
}
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Link {
    pub from: String,
    pub to: String,
}
#[derive(Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Export {
    directory: PathBuf,
    url: String,
    file: String,
}

fn directory(path: &Path) -> Result<(), String> {
    io::safe_parent(path)?;
    if !path.try_exists().map_err(|e| e.to_string())? {
        fs::create_dir(path).map_err(|e| e.to_string())?;
    }
    let meta = fs::symlink_metadata(path).map_err(|e| e.to_string())?;
    if !meta.is_dir() || meta.file_type().is_symlink() {
        return Err("DRAFT_UNSAFE_DIRECTORY".into());
    }
    Ok(())
}
fn extension(media: &str) -> Result<&'static str, String> {
    match media {
        "data:image/png" => Ok("png"),
        "data:image/jpeg" => Ok("jpg"),
        "data:image/gif" => Ok("gif"),
        "data:image/webp" => Ok("webp"),
        "data:application/pdf" => Ok("pdf"),
        "data:image/svg+xml" => Ok("svg"),
        "data:image/bmp" | "data:image/x-ms-bmp" => Ok("bmp"),
        "data:image/tiff" => Ok("tiff"),
        _ => Err("DRAFT_ATTACHMENT_FORMAT".into()),
    }
}
fn valid_name(name: &str) -> Result<(), String> {
    let (id, ext) = name.split_once('.').ok_or("DRAFT_INVALID_ASSET")?;
    let uuid = uuid::Uuid::parse_str(id).map_err(|_| "DRAFT_INVALID_ASSET")?;
    if uuid.is_nil()
        || uuid.to_string() != id
        || !["png", "jpg", "gif", "webp", "pdf", "svg", "bmp", "tiff"].contains(&ext)
    {
        return Err("DRAFT_INVALID_ASSET".into());
    }
    Ok(())
}
fn json<T: serde::de::DeserializeOwned>(path: &Path) -> Result<T, String> {
    serde_json::from_slice(&io::read(path)?).map_err(|e| e.to_string())
}
fn write_json(path: &Path, value: &impl Serialize) -> Result<(), String> {
    let bytes = serde_json::to_vec(value).map_err(|e| e.to_string())?;
    if bytes.len() > 64 * 1024 {
        return Err("DRAFT_SIZE_LIMIT".into());
    }
    io::write_private(path, &bytes)
}
pub(crate) fn stage(draft: &Path, data: &str) -> Result<Asset, String> {
    if data.len() > 12 * 1024 * 1024 {
        return Err("DRAFT_SIZE_LIMIT".into());
    }
    let (media, encoded) = data
        .split_once(";base64,")
        .ok_or("DRAFT_ATTACHMENT_FORMAT")?;
    let ext = extension(media)?;
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(encoded)
        .map_err(|e| e.to_string())?;
    validate_header(ext, &bytes)?;
    let assets = draft.join("attachments");
    directory(&assets)?;
    let name = format!("{}.{}", uuid::Uuid::new_v4(), ext);
    let path = assets.join(&name);
    io::publish(&path, None, &bytes)?;
    Ok(Asset {
        id: name,
        path: path.to_string_lossy().into_owned(),
    })
}
fn validate_header(ext: &str, bytes: &[u8]) -> Result<(), String> {
    let valid = match ext {
        "png" => bytes.starts_with(b"\x89PNG\r\n\x1a\n"),
        "jpg" => bytes.starts_with(b"\xff\xd8\xff"),
        "gif" => bytes.starts_with(b"GIF8"),
        "webp" => bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WEBP"),
        "pdf" => bytes.starts_with(b"%PDF-"),
        "bmp" => bytes.starts_with(b"BM"),
        "tiff" => bytes.starts_with(b"II\x2a\x00") || bytes.starts_with(b"MM\x00\x2a"),
        "svg" => std::str::from_utf8(bytes).is_ok_and(|text| {
            text.trim_start().starts_with("<svg") || text.trim_start().starts_with("<?xml")
        }),
        _ => false,
    };
    if valid {
        Ok(())
    } else {
        Err("DRAFT_ATTACHMENT_FORMAT".into())
    }
}
pub(crate) fn register(draft: &Path, id: &str, url: &str) -> Result<(), String> {
    valid_name(id)?;
    if url.len() > 4096
        || !(url.starts_with("asset://") || url.starts_with("http://asset.localhost/"))
    {
        return Err("DRAFT_INVALID_ASSET_URL".into());
    }
    let assets = draft.join("attachments");
    directory(&assets)?;
    io::read(&assets.join(id))?;
    write_json(
        &assets.join(format!("{id}.json")),
        &Alias {
            file: id.into(),
            url: url.into(),
        },
    )
}
pub(crate) fn paths(draft: &Path) -> Result<Vec<PathBuf>, String> {
    Ok(aliases(draft)?
        .into_iter()
        .map(|a| draft.join("attachments").join(a.file))
        .collect())
}
fn aliases(draft: &Path) -> Result<Vec<Alias>, String> {
    let assets = draft.join("attachments");
    if !assets.try_exists().map_err(|e| e.to_string())? {
        return Ok(Vec::new());
    }
    directory(&assets)?;
    let mut aliases = Vec::new();
    for path in asset_entries(&assets)? {
        if let Some(alias) = read_alias(&path)? {
            aliases.push(alias);
        }
    }
    Ok(aliases)
}
fn asset_entries(directory: &Path) -> Result<Vec<PathBuf>, String> {
    fs::read_dir(directory)
        .map_err(|e| e.to_string())?
        .map(|entry| entry.map(|e| e.path()).map_err(|e| e.to_string()))
        .collect()
}
fn read_alias(path: &Path) -> Result<Option<Alias>, String> {
    if path.extension().is_none_or(|ext| ext != "json") {
        return Ok(None);
    }
    let alias: Alias = json(path)?;
    valid_name(&alias.file)?;
    Ok(Some(alias))
}
pub(crate) fn export(draft: &Path, parent: &Path, urls: &[String]) -> Result<Vec<Link>, String> {
    if urls.len() > 128 {
        return Err("DRAFT_SIZE_LIMIT".into());
    }
    let aliases = aliases(draft)?;
    let journal = draft.join("exported-assets.json");
    let mut exports: Vec<Export> = if journal.exists() {
        json(&journal)?
    } else {
        Vec::new()
    };
    let mut links = Vec::new();
    for url in urls {
        if let Some(alias) = aliases.iter().find(|a| matches_owned_url(draft, a, url)) {
            let mut link = export_one(draft, parent, alias, &mut exports, &journal)?;
            link.from = url.clone();
            links.push(link);
        }
    }
    Ok(links)
}
fn matches_owned_url(draft: &Path, alias: &Alias, url: &str) -> bool {
    alias.url == url || draft.join("attachments").join(&alias.file).to_str() == Some(url)
}
fn export_one(
    draft: &Path,
    parent: &Path,
    alias: &Alias,
    exports: &mut Vec<Export>,
    journal: &Path,
) -> Result<Link, String> {
    let directory_path = parent.join("attachments");
    directory(&directory_path)?;
    let bytes = io::read(&draft.join("attachments").join(&alias.file))?;
    let name = plan_export(parent, alias, exports, journal, &directory_path, &bytes)?;
    let destination = directory_path.join(&name);
    copy_asset(&destination, &bytes)?;
    Ok(Link {
        from: alias.url.clone(),
        to: format!("attachments/{name}"),
    })
}
fn plan_export(
    parent: &Path,
    alias: &Alias,
    exports: &mut Vec<Export>,
    journal: &Path,
    directory_path: &Path,
    bytes: &[u8],
) -> Result<String, String> {
    let previous = exports
        .iter()
        .find(|e| e.directory == parent && e.url == alias.url);
    let name = previous
        .map(|e| e.file.clone())
        .unwrap_or_else(|| alias.file.clone());
    valid_name(&name)?;
    let name = collision_safe_name(directory_path, &name, bytes)?;
    exports.retain(|e| e.directory != parent || e.url != alias.url);
    exports.push(Export {
        directory: parent.into(),
        url: alias.url.clone(),
        file: name.clone(),
    });
    write_json(journal, exports)?;
    Ok(name)
}
fn copy_asset(destination: &Path, bytes: &[u8]) -> Result<(), String> {
    if io::optional(destination)?.is_none() {
        io::publish(destination, None, bytes)?;
    }
    if io::read(destination)? != bytes {
        return Err("DRAFT_ATTACHMENT_CHANGED".into());
    }
    Ok(())
}
fn collision_safe_name(directory: &Path, name: &str, bytes: &[u8]) -> Result<String, String> {
    match io::optional(&directory.join(name))? {
        None => Ok(name.into()),
        Some(existing) if existing == bytes => Ok(name.into()),
        Some(_) => Ok(format!(
            "{}.{}",
            uuid::Uuid::new_v4(),
            name.split_once('.').ok_or("DRAFT_INVALID_ASSET")?.1
        )),
    }
}

pub(crate) fn verify_exported(draft: &Path, parent: &Path, content: &str) -> Result<(), String> {
    if draft.join("recovery-retained.json").exists() {
        return Err("DRAFT_RECOVERY_RETAINED".into());
    }
    let aliases = aliases(draft)?;
    if aliases
        .iter()
        .any(|alias| content_references_alias(draft, content, alias))
    {
        return Err("DRAFT_ATTACHMENT_STILL_REFERENCED".into());
    }
    let journal = draft.join("exported-assets.json");
    let exports: Vec<Export> = io::optional(&journal)?
        .map(|bytes| serde_json::from_slice(&bytes).map_err(|e| e.to_string()))
        .transpose()?
        .unwrap_or_default();
    for exported in exports.iter().filter(|item| item.directory == parent) {
        verify_copy(draft, parent, content, exported, &aliases)?;
    }
    Ok(())
}
fn content_references_alias(draft: &Path, content: &str, alias: &Alias) -> bool {
    content.contains(&alias.url)
        || content.contains(
            draft
                .join("attachments")
                .join(&alias.file)
                .to_string_lossy()
                .as_ref(),
        )
}
fn verify_copy(
    draft: &Path,
    parent: &Path,
    content: &str,
    exported: &Export,
    aliases: &[Alias],
) -> Result<(), String> {
    valid_name(&exported.file)?;
    if !content.contains(&format!("attachments/{}", exported.file)) {
        return Ok(());
    }
    let alias = aliases
        .iter()
        .find(|alias| alias.url == exported.url)
        .ok_or("DRAFT_INVALID_ASSET")?;
    let original = io::read(&draft.join("attachments").join(&alias.file))?;
    if io::read(&parent.join("attachments").join(&exported.file))? != original {
        return Err("DRAFT_ATTACHMENT_CHANGED".into());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn setup() -> (tempfile::TempDir, PathBuf, PathBuf) {
        let root = tempfile::tempdir().unwrap();
        let path = root.path().canonicalize().unwrap();
        let draft = path.join("draft");
        let target = path.join("target");
        fs::create_dir(&draft).unwrap();
        fs::create_dir(&target).unwrap();
        (root, draft, target)
    }
    fn png(draft: &Path) -> Asset {
        stage(draft, "data:image/png;base64,iVBORw0KGgo=").unwrap()
    }

    fn portable_pdf() -> Vec<u8> {
        let objects = [
            "<< /Type /Catalog /Pages 2 0 R >>",
            "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
            "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 10 10] >>",
        ];
        let mut bytes = b"%PDF-1.4\n".to_vec();
        let mut offsets = Vec::new();
        for (index, object) in objects.iter().enumerate() {
            offsets.push(bytes.len());
            bytes.extend_from_slice(format!("{} 0 obj\n{object}\nendobj\n", index + 1).as_bytes());
        }
        let xref = bytes.len();
        bytes.extend_from_slice(b"xref\n0 4\n0000000000 65535 f \n");
        for offset in offsets {
            bytes.extend_from_slice(format!("{offset:010} 00000 n \n").as_bytes());
        }
        bytes.extend_from_slice(
            format!("trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n").as_bytes(),
        );
        bytes
    }

    struct PortableUpload {
        asset: Asset,
        url: String,
        bytes: Vec<u8>,
    }

    fn portable_uploads(draft: &Path) -> Vec<PortableUpload> {
        let image = base64::engine::general_purpose::STANDARD.decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=").unwrap();
        [
            ("image/png", "asset://portable-image", image),
            ("application/pdf", "asset://portable-pdf", portable_pdf()),
        ]
        .into_iter()
        .map(|(media, url, bytes)| {
            let data = format!(
                "data:{media};base64,{}",
                base64::engine::general_purpose::STANDARD.encode(&bytes)
            );
            let asset = stage(draft, &data).unwrap();
            register(draft, &asset.id, url).unwrap();
            PortableUpload {
                asset,
                url: url.into(),
                bytes,
            }
        })
        .collect()
    }

    #[test]
    fn exported_resources_remain_portable_without_private_draft_storage() {
        let (_root, draft, target) = setup();
        let uploads = portable_uploads(&draft);
        let collision = target.join("attachments").join(&uploads[0].asset.id);
        fs::create_dir(target.join("attachments")).unwrap();
        fs::write(&collision, b"existing user asset").unwrap();
        let urls = uploads
            .iter()
            .map(|upload| upload.url.clone())
            .collect::<Vec<_>>();
        let links = export(&draft, &target, &urls).unwrap();
        assert_eq!(links.len(), 2);
        assert_ne!(links[0].to, format!("attachments/{}", uploads[0].asset.id));
        fs::remove_dir_all(&draft).unwrap();
        let resources = uploads.iter().zip(&links).map(|(upload, link)| {
            let actual = io::read(&target.join(&link.to)).unwrap();
            assert_eq!(actual, upload.bytes);
            serde_json::json!({ "path": link.to, "base64": base64::engine::general_purpose::STANDARD.encode(&actual) })
        }).collect::<Vec<_>>();
        assert_eq!(io::read(&collision).unwrap(), b"existing user asset");
        println!(
            "INK_PORTABLE_ASSETS={}",
            serde_json::json!({ "links": links, "resources": resources, "privateRemoved": !draft.exists(), "collisionPreserved": true })
        );
    }
    #[test]
    fn export_is_repeatable_and_never_overwrites_a_different_attachment() {
        let (_root, draft, target) = setup();
        let asset = png(&draft);
        register(&draft, &asset.id, "asset://owned").unwrap();
        let assets = target.join("attachments");
        fs::create_dir(&assets).unwrap();
        fs::write(assets.join(&asset.id), b"existing user asset").unwrap();
        let links = export(
            &draft,
            &target,
            &["asset://owned".into(), "asset://foreign".into()],
        )
        .unwrap();
        assert_eq!(links.len(), 1);
        assert_ne!(links[0].to, format!("attachments/{}", asset.id));
        assert_eq!(
            io::read(&assets.join(&asset.id)).unwrap(),
            b"existing user asset"
        );
        assert_eq!(
            io::read(&target.join(&links[0].to)).unwrap(),
            io::read(Path::new(&asset.path)).unwrap()
        );
        let again = export(&draft, &target, &["asset://owned".into()]).unwrap();
        assert_eq!(again[0].to, links[0].to);
        assert_eq!(paths(&draft).unwrap(), vec![PathBuf::from(asset.path)]);
        // A previous copy can disappear after a partial save; retry recreates it.
        fs::remove_file(target.join(&links[0].to)).unwrap();
        assert_eq!(
            export(&draft, &target, &["asset://owned".into()]).unwrap()[0].to,
            links[0].to
        );
        assert!(target.join(&links[0].to).exists());
    }
    #[test]
    fn recovers_only_exact_registered_private_paths() {
        let (_root, draft, target) = setup();
        let asset = png(&draft);
        register(&draft, &asset.id, "asset://owned").unwrap();
        let links = export(&draft, &target, &[asset.path.clone(), "/etc/passwd".into()]).unwrap();
        assert_eq!(links.len(), 1);
        assert_eq!(links[0].from, asset.path);
        assert_eq!(
            io::read(&target.join(&links[0].to)).unwrap(),
            io::read(Path::new(&asset.path)).unwrap()
        );
        assert!(verify_exported(&draft, &target, &asset.path).is_err());
    }
    #[test]
    fn rejects_unowned_names_invalid_formats_and_oversized_requests() {
        let (_root, draft, target) = setup();
        let asset = png(&draft);
        assert!(register(&draft, "../outside.png", "asset://owned").is_err());
        assert!(register(&draft, &asset.id, "file:///etc/passwd").is_err());
        assert!(stage(&draft, "data:text/html;base64,PHN2Zz4=").is_err());
        assert!(stage(&draft, "data:image/png;base64,YmFk").is_err());
        assert!(stage(&draft, "data:image/png;base64,%%%").is_err());
        assert!(export(&draft, &target, &vec!["asset://owned".into(); 129]).is_err());
        assert!(paths(&target).unwrap().is_empty());
    }
    #[test]
    fn supports_existing_image_formats_and_pdf_without_losing_bytes() {
        let (_root, draft, target) = setup();
        for (media, bytes) in [
            ("image/jpeg", b"\xff\xd8\xffjpeg".as_slice()),
            ("image/gif", b"GIF89a".as_slice()),
            ("image/webp", b"RIFF1234WEBP".as_slice()),
            ("application/pdf", b"%PDF-1.7".as_slice()),
            ("image/svg+xml", b"<svg/>".as_slice()),
            ("image/bmp", b"BMbitmap".as_slice()),
            ("image/tiff", b"II\x2a\x00tiff".as_slice()),
        ] {
            let data = format!(
                "data:{media};base64,{}",
                base64::engine::general_purpose::STANDARD.encode(bytes)
            );
            let asset = stage(&draft, &data).unwrap();
            let url = format!("asset://{}", asset.id);
            register(&draft, &asset.id, &url).unwrap();
            let links = export(&draft, &target, &[url]).unwrap();
            assert_eq!(io::read(&target.join(&links[0].to)).unwrap(), bytes);
        }
    }
    #[cfg(unix)]
    #[test]
    fn refuses_a_symlink_attachment_directory_without_touching_its_target() {
        let (_root, draft, target) = setup();
        std::os::unix::fs::symlink(&target, draft.join("attachments")).unwrap();
        assert!(stage(&draft, "data:image/png;base64,iVBORw0KGgo=").is_err());
        assert_eq!(fs::read_dir(&target).unwrap().count(), 0);
    }
}
