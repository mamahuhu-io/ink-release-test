use super::*;
use std::path::Path;

#[derive(Clone, Copy, Debug, Default)]
struct FrontmatterExpectations {
    has_type_with_value: bool,
    has_organized_true: bool,
}

fn frontmatter_block(content: &str) -> Option<&str> {
    if !content.starts_with("---\n") {
        return None;
    }

    let end = content[4..].find("\n---")?;
    Some(&content[4..end + 4])
}

fn frontmatter_expectations(content: &str) -> Option<FrontmatterExpectations> {
    let block = frontmatter_block(content)?;
    let has_type_with_value = block.lines().any(|line| {
        let trimmed = line.trim();
        ["type:", "Is A:", "is_a:"]
            .iter()
            .find_map(|prefix| trimmed.strip_prefix(prefix))
            .is_some_and(|rest| !rest.trim().is_empty())
    });
    let has_organized_true = block.lines().any(|line| {
        matches!(
            line.trim(),
            "_organized: true" | "_organized: True" | "_organized: yes" | "_organized: Yes"
        )
    });

    if !has_type_with_value && !has_organized_true {
        return None;
    }

    Some(FrontmatterExpectations {
        has_type_with_value,
        has_organized_true,
    })
}

fn mismatch_messages(
    path: &Path,
    expectations: FrontmatterExpectations,
    parsed: &FileEntry,
) -> Vec<String> {
    let mut mismatches = Vec::new();
    if expectations.has_type_with_value && parsed.is_a.is_none() {
        mismatches.push(format!(
            "TYPE MISSING: {} (raw has type with value but parsed isA=None)",
            path.display()
        ));
    }
    if expectations.has_organized_true && !parsed.organized {
        mismatches.push(format!(
            "ORGANIZED MISSING: {} (raw has _organized: true but parsed organized=false)",
            path.display()
        ));
    }
    mismatches
}

fn parse_existing_document_mismatches(document_root_path: &Path) -> Vec<String> {
    let mut mismatches = Vec::new();
    let walker = walkdir::WalkDir::new(document_root_path)
        .into_iter()
        .filter_entry(|entry| !entry.file_name().to_string_lossy().starts_with('.'));

    for dir_entry in walker.filter_map(|entry| entry.ok()) {
        let path = dir_entry.path();
        if !path.is_file() || path.extension().is_none_or(|ext| ext != "md") {
            continue;
        }

        let Ok(content) = std::fs::read_to_string(path) else {
            continue;
        };
        let Some(expectations) = frontmatter_expectations(&content) else {
            continue;
        };

        match parse_md_file(path, None) {
            Ok(parsed) => mismatches.extend(mismatch_messages(path, expectations, &parsed)),
            Err(error) => mismatches.push(format!("PARSE ERROR: {} -> {}", path.display(), error)),
        }
    }

    mismatches
}

#[test]
fn test_fixture_type_and_organized_consistency() {
    let temporary = tempfile::tempdir().unwrap();
    let root = temporary.path().join("documents");
    std::fs::create_dir_all(root.join("nested")).unwrap();
    let sources = [
        (
            "typed.md",
            "---\ntype: Note\n_organized: true\n---\n# Typed\n",
        ),
        ("nested/legacy.md", "---\nIs A: Note\n---\n# Legacy\n"),
        ("plain.md", "# Plain document\n"),
        ("empty.md", "---\ntitle: Untyped\n---\n# Untyped\n"),
        ("attachment.txt", "not a Markdown document"),
        (".hidden.md", "---\ntype: [invalid\n---\n"),
    ];
    for (name, content) in sources {
        std::fs::write(root.join(name), content).unwrap();
    }
    let mismatches = parse_existing_document_mismatches(&root);
    assert!(mismatches.is_empty(), "{}", mismatches.join("\n"));
    for (name, content) in sources {
        assert_eq!(std::fs::read_to_string(root.join(name)).unwrap(), content);
    }
}
