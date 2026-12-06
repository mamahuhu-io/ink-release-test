use std::collections::{HashMap, HashSet};
use std::error::Error;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::utils::resources::ResourcePaths;

fn guide_files(directory: &Path, files: &mut Vec<PathBuf>) -> Result<(), Box<dyn Error>> {
    for entry in fs::read_dir(directory)? {
        let entry = entry?;
        let kind = entry.file_type()?;
        if kind.is_dir() {
            guide_files(&entry.path(), files)?;
        } else if kind.is_file() {
            files.push(entry.path());
        }
    }
    Ok(())
}

fn guide_mapping(root: &Path) -> Result<HashMap<String, String>, Box<dyn Error>> {
    let config: serde_json::Value =
        serde_json::from_slice(&fs::read(root.join("tauri.conf.json"))?)?;
    let mapping: HashMap<String, String> =
        serde_json::from_value(config["bundle"]["resources"].clone())?;
    Ok(mapping
        .into_iter()
        .filter(|(source, _)| Path::new(source).starts_with("resources/agent-docs"))
        .map(|(source, target)| (root.join(source).to_string_lossy().into_owned(), target))
        .collect())
}

#[test]
fn packaged_agent_guides_preserve_relative_paths_without_collisions() -> Result<(), Box<dyn Error>>
{
    let root = Path::new(env!("CARGO_MANIFEST_DIR"));
    let guides = root.join("resources/agent-docs");
    let mapping = guide_mapping(root)?;
    assert!(!mapping.is_empty(), "Generated guides must be packaged");
    let resources = ResourcePaths::from_map(&mapping, true)
        .iter()
        .collect::<Result<Vec<_>, _>>()?;
    let targets: HashSet<_> = resources.iter().map(|item| item.target()).collect();
    assert_eq!(
        targets.len(),
        resources.len(),
        "Guide files must not overwrite one another"
    );
    let mut files = Vec::new();
    guide_files(&guides, &mut files)?;
    assert!(
        !files.is_empty(),
        "Generated guide fixtures must be available"
    );
    for source in files {
        let expected = Path::new("agent-docs").join(source.strip_prefix(&guides)?);
        assert!(
            resources
                .iter()
                .any(|item| item.path() == source && item.target() == expected),
            "Generated guide must retain its relative path: {}",
            source.display()
        );
    }
    Ok(())
}
