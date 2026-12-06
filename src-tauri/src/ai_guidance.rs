use serde::Serialize;
use std::fs::{self, OpenOptions};
use std::io::{ErrorKind, Write};
use std::path::Path;

const AGENTS_MD: &str = "# Document editing instructions\n\n\
Ink is a local document editor. Work only with the files and folders explicitly authorized for this conversation. Context and recent-folder history do not grant file access.\n\n\
Preserve existing text, YAML, filenames, relative links, attachments and user instructions. Read the complete source before editing and check for external changes before saving. Do not inject application metadata or organize documents into a knowledge model.\n\n\
Use standard Markdown links with relative paths. Keep filenames independent from headings. For Ink behavior, consult the bundled product documentation supplied by the app.\n\n\
Modify this file only when the user explicitly requests instruction changes.\n";
const CLAUDE_MD: &str = "@AGENTS.md\n\nFollow the document editing instructions in AGENTS.md.\n";
const GEMINI_MD: &str = "@AGENTS.md\n\nFollow the document editing instructions in AGENTS.md.\n";
const GUIDANCE_FILES: [(&str, &str); 3] = [
    ("AGENTS.md", AGENTS_MD),
    ("CLAUDE.md", CLAUDE_MD),
    ("GEMINI.md", GEMINI_MD),
];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum AiGuidanceFileState {
    Managed,
    Missing,
    Custom,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct AiGuidanceStatus {
    pub agents_state: AiGuidanceFileState,
    pub claude_state: AiGuidanceFileState,
    pub gemini_state: AiGuidanceFileState,
    pub can_restore: bool,
}

fn document_directory(path: &str) -> Result<&Path, String> {
    let directory = Path::new(path);
    if !directory.is_dir() {
        return Err("Document directory does not exist".into());
    }
    Ok(directory)
}

fn guidance_state(path: &Path, managed: &str) -> Result<AiGuidanceFileState, String> {
    let metadata = match fs::symlink_metadata(path) {
        Ok(metadata) => metadata,
        Err(error) if error.kind() == ErrorKind::NotFound => {
            return Ok(AiGuidanceFileState::Missing);
        }
        Err(error) => return Err(format!("Cannot inspect {}: {error}", path.display())),
    };
    if !metadata.is_file() {
        return Ok(AiGuidanceFileState::Custom);
    }
    let bytes =
        fs::read(path).map_err(|error| format!("Cannot read {}: {error}", path.display()))?;
    Ok(if bytes == managed.as_bytes() {
        AiGuidanceFileState::Managed
    } else {
        AiGuidanceFileState::Custom
    })
}

pub fn get_ai_guidance_status(directory: impl AsRef<str>) -> Result<AiGuidanceStatus, String> {
    let directory = document_directory(directory.as_ref())?;
    let agents_state = guidance_state(&directory.join("AGENTS.md"), AGENTS_MD)?;
    let claude_state = guidance_state(&directory.join("CLAUDE.md"), CLAUDE_MD)?;
    let gemini_state = guidance_state(&directory.join("GEMINI.md"), GEMINI_MD)?;
    Ok(AiGuidanceStatus {
        agents_state,
        claude_state,
        gemini_state,
        can_restore: [agents_state, claude_state, gemini_state]
            .contains(&AiGuidanceFileState::Missing),
    })
}

fn create_missing_guidance(path: &Path, content: &str) -> Result<(), String> {
    let mut file = match OpenOptions::new().write(true).create_new(true).open(path) {
        Ok(file) => file,
        Err(error) if error.kind() == ErrorKind::AlreadyExists => return Ok(()),
        Err(error) => return Err(format!("Cannot create {}: {error}", path.display())),
    };
    file.write_all(content.as_bytes())
        .and_then(|_| file.sync_all())
        .map_err(|error| format!("Cannot write {}: {error}", path.display()))
}

/// Explicit user action: create missing guidance files without replacing any existing entry.
pub fn restore_ai_guidance_files(directory: impl AsRef<str>) -> Result<AiGuidanceStatus, String> {
    let directory_text = directory.as_ref();
    let directory = document_directory(directory_text)?;
    for (name, content) in GUIDANCE_FILES {
        create_missing_guidance(&directory.join(name), content)?;
    }
    get_ai_guidance_status(directory_text)
}

#[cfg(test)]
mod tests;
