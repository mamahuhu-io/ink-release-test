use super::types::*;
use serde::{de::DeserializeOwned, Serialize};
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};

pub(super) fn valid_id(id: &str) -> Result<(), String> {
    let parsed = uuid::Uuid::parse_str(id).map_err(|_| "DRAFT_INVALID_ID")?;
    if parsed.is_nil() || parsed.to_string() != id {
        return Err("DRAFT_INVALID_ID".into());
    }
    Ok(())
}

pub(super) fn directory(path: &Path) -> Result<(), String> {
    let metadata = fs::symlink_metadata(path).map_err(|error| error.to_string())?;
    if !metadata.file_type().is_dir() {
        return Err("DRAFT_UNSAFE_DIRECTORY".into());
    }
    Ok(())
}

pub(super) fn ensure_directory(path: &Path) -> Result<(), String> {
    if !path.try_exists().map_err(|error| error.to_string())? {
        match fs::create_dir(path) {
            Ok(()) => (),
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => (),
            Err(error) => return Err(error.to_string()),
        }
    }
    directory(path)
}

pub(super) fn supported_namespace(drafts: &Path) -> Result<(), String> {
    let entries = fs::read_dir(drafts).map_err(|error| error.to_string())?;
    for entry in entries {
        let entry = entry.map_err(|error| error.to_string())?;
        let name = entry.file_name();
        let name = name.to_str().ok_or("DRAFT_UNSUPPORTED_VERSION")?;
        if name.starts_with('v') && name != "v1" {
            return Err("DRAFT_UNSUPPORTED_VERSION".into());
        }
    }
    Ok(())
}

fn read_bytes(path: &Path, maximum: usize) -> Result<Vec<u8>, String> {
    let metadata = fs::symlink_metadata(path).map_err(|error| error.to_string())?;
    if !metadata.file_type().is_file() {
        return Err("DRAFT_UNSAFE_FILE".into());
    }
    let mut bytes = Vec::new();
    File::open(path)
        .map_err(|error| error.to_string())?
        .take(maximum as u64 + 1)
        .read_to_end(&mut bytes)
        .map_err(|error| error.to_string())?;
    if bytes.len() > maximum {
        return Err("DRAFT_SIZE_LIMIT".into());
    }
    Ok(bytes)
}

pub(super) fn read_json<T: DeserializeOwned>(path: &Path) -> Result<T, String> {
    serde_json::from_slice(&read_bytes(path, 64 * 1024)?).map_err(|error| error.to_string())
}

fn staged_file(path: &Path, bytes: &[u8]) -> Result<tempfile::NamedTempFile, String> {
    let parent = path.parent().ok_or("DRAFT_INVALID_PARENT")?;
    directory(parent)?;
    let mut temporary =
        tempfile::NamedTempFile::new_in(parent).map_err(|error| error.to_string())?;
    temporary
        .write_all(bytes)
        .map_err(|error| error.to_string())?;
    temporary
        .as_file()
        .sync_all()
        .map_err(|error| error.to_string())?;
    Ok(temporary)
}

pub(super) fn write_json(path: &Path, value: &impl Serialize) -> Result<(), String> {
    let bytes = serde_json::to_vec(value).map_err(|error| error.to_string())?;
    if bytes.len() > 64 * 1024 {
        return Err("DRAFT_SIZE_LIMIT".into());
    }
    staged_file(path, &bytes)?
        .persist(path)
        .map_err(|error| error.to_string())?;
    sync_directory(path.parent().ok_or("DRAFT_INVALID_PARENT")?)
}

pub(super) fn load_state(draft: &Path, id: &str) -> Result<DraftState, String> {
    directory(draft)?;
    let state: DraftState = read_json(&draft.join("state.json"))?;
    if state.version != FORMAT_VERSION || state.id != id || state.revision > MAX_REVISION {
        return Err("DRAFT_INVALID_STATE".into());
    }
    valid_id(&state.generation)?;
    Ok(state)
}

pub(super) fn active(state: &DraftState) -> Result<(), String> {
    if state.status != DraftStatus::Active {
        return Err("DRAFT_DISCARDED".into());
    }
    Ok(())
}

pub(super) fn load_snapshot(draft: &Path, state: &DraftState) -> Result<DraftSnapshot, String> {
    active(state)?;
    let revisions = draft.join("revisions");
    directory(&revisions)?;
    let generation = revisions.join(&state.generation);
    directory(&generation)?;
    let metadata = revision_metadata(&generation, state)?;
    let content = String::from_utf8(read_bytes(&generation.join("source.md"), MAX_SOURCE_BYTES)?)
        .map_err(|error| error.to_string())?;
    Ok(DraftSnapshot {
        id: state.id.clone(),
        revision: state.revision,
        updated_at: metadata.updated_at,
        source: DraftContent {
            content,
            suggested_name: metadata.suggested_name,
            suggested_directory: metadata.suggested_directory,
        },
    })
}

fn revision_metadata(generation: &Path, state: &DraftState) -> Result<RevisionMetadata, String> {
    let metadata: RevisionMetadata = read_json(&generation.join("metadata.json"))?;
    if !metadata_matches(&metadata, state) {
        return Err("DRAFT_INVALID_REVISION".into());
    }
    Ok(metadata)
}

fn metadata_matches(metadata: &RevisionMetadata, state: &DraftState) -> bool {
    metadata.version == FORMAT_VERSION
        && metadata.id == state.id
        && metadata.revision == state.revision
        && metadata.updated_at > 0
        && metadata.updated_at <= MAX_REVISION
}

pub(super) fn publish_revision(
    draft: &Path,
    id: &str,
    revision: u64,
    source: &DraftContent,
) -> Result<String, String> {
    if source.content.len() > MAX_SOURCE_BYTES {
        return Err("DRAFT_SIZE_LIMIT".into());
    }
    let revisions = draft.join("revisions");
    directory(&revisions)?;
    let staged = tempfile::Builder::new()
        .prefix(".pending-")
        .tempdir_in(&revisions)
        .map_err(|error| error.to_string())?;
    let source_path = staged.path().join("source.md");
    staged_file(&source_path, source.content.as_bytes())?
        .persist_noclobber(&source_path)
        .map_err(|error| error.to_string())?;
    let metadata = RevisionMetadata {
        version: FORMAT_VERSION,
        id: id.into(),
        revision,
        updated_at: timestamp()?,
        suggested_name: source.suggested_name.clone(),
        suggested_directory: source.suggested_directory.clone(),
    };
    write_json(&staged.path().join("metadata.json"), &metadata)?;
    publish_directory(staged, &revisions)
}

fn timestamp() -> Result<u64, String> {
    let elapsed = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(|error| error.to_string())?;
    let value = u64::try_from(elapsed.as_millis()).map_err(|error| error.to_string())?;
    if value > MAX_REVISION {
        return Err("DRAFT_INVALID_TIMESTAMP".into());
    }
    Ok(value)
}

pub(super) fn prune_revisions(draft: &Path, state: &DraftState) -> Result<(), String> {
    let revisions = draft.join("revisions");
    directory(&revisions)?;
    for entry in fs::read_dir(&revisions).map_err(|error| error.to_string())? {
        let entry = entry.map_err(|error| error.to_string())?;
        prune_generation(&entry.path(), state)?;
    }
    Ok(())
}

fn prune_generation(path: &Path, state: &DraftState) -> Result<(), String> {
    let name = path
        .file_name()
        .and_then(|value| value.to_str())
        .ok_or("DRAFT_INVALID_ID")?;
    if name.starts_with(".pending-") {
        return Ok(());
    }
    valid_id(name)?;
    directory(path)?;
    let metadata = checked_generation_metadata(path, state)?;
    if metadata.revision < state.revision.saturating_sub(1) {
        fs::remove_dir_all(path).map_err(|error| error.to_string())?;
    }
    Ok(())
}

fn checked_generation_metadata(
    path: &Path,
    state: &DraftState,
) -> Result<RevisionMetadata, String> {
    let metadata: RevisionMetadata = read_json(&path.join("metadata.json"))?;
    if metadata.version != FORMAT_VERSION || metadata.id != state.id {
        return Err("DRAFT_INVALID_REVISION".into());
    }
    Ok(metadata)
}

fn publish_directory(staged: tempfile::TempDir, revisions: &Path) -> Result<String, String> {
    let generation = uuid::Uuid::new_v4().to_string();
    let destination: PathBuf = revisions.join(&generation);
    if destination
        .try_exists()
        .map_err(|error| error.to_string())?
    {
        return Err("DRAFT_GENERATION_COLLISION".into());
    }
    sync_directory(staged.path())?;
    fs::rename(staged.path(), destination).map_err(|error| error.to_string())?;
    sync_directory(revisions)?;
    Ok(generation)
}

#[cfg(unix)]
fn sync_directory(path: &Path) -> Result<(), String> {
    File::open(path)
        .and_then(|directory| directory.sync_all())
        .map_err(|error| error.to_string())
}

#[cfg(not(unix))]
fn sync_directory(_path: &Path) -> Result<(), String> {
    // Windows does not support opening a directory through std::fs::File.
    Ok(())
}
