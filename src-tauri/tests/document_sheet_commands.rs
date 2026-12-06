use ink_lib::commands::{
    resolve_sheet_external_formula_inputs, ResolveSheetExternalFormulaInputsRequest,
    SheetDependencyContent, SheetExternalReferenceLink,
};

fn request(content: &str, dependency: &str) -> ResolveSheetExternalFormulaInputsRequest {
    ResolveSheetExternalFormulaInputsRequest {
        content: content.into(),
        current_path: "/documents/current.md".into(),
        dependencies: vec![SheetDependencyContent {
            path: "/documents/data.md".into(),
            content: dependency.into(),
        }],
        links: vec![link("/documents/current.md", "data", "/documents/data.md")],
        max_depth: None,
        timezone: Some("UTC".into()),
    }
}

fn link(source: &str, target: &str, path: &str) -> SheetExternalReferenceLink {
    SheetExternalReferenceLink {
        source_path: source.into(),
        target: target.into(),
        target_path: path.into(),
    }
}

#[tokio::test]
async fn preserves_sheet_literals_and_frontmatter_across_document_references() {
    for (content, expected) in [
        ("---\r\ntype: Sheet\r\n---\r\n\"1,200\"", "=1200"),
        ("25%", "=0.25"),
        ("€12", "=12"),
        ("**42**", "=42"),
        ("\"\"", "=0"),
        ("**=1+1**", "=\"**=1+1**\""),
        (
            "\"Hello \"\"world\"\"\nline\"",
            "=\"Hello \\\"world\\\"\\nline\"",
        ),
    ] {
        let response = resolve_sheet_external_formula_inputs(request("=[[data]].A1", content))
            .await
            .unwrap();
        assert_eq!(response.inputs.len(), 1, "{content}");
        assert_eq!(response.inputs[0].evaluated, expected, "{content}");
        assert_eq!(response.inputs[0].source, "=[[data]].A1");
    }
}

#[tokio::test]
async fn resolves_local_aliases_and_reuses_supplied_dependency_values() {
    let mut local = request("=[[ Current |label]].$b$2", "");
    local.links = vec![link(
        "/documents/current.md",
        "current",
        "/documents/current.md",
    )];
    let response = resolve_sheet_external_formula_inputs(local).await.unwrap();
    assert_eq!(response.inputs[0].evaluated, "=$B$2");
    let repeated =
        resolve_sheet_external_formula_inputs(request("=[[data]].A1+[[data]].B1", "2,3"))
            .await
            .unwrap();
    assert_eq!(repeated.inputs[0].evaluated, "=2+3");
}

#[tokio::test]
async fn leaves_unprovided_and_depth_limited_dependencies_unresolved() {
    let mut missing_link = request("=[[unknown]].A1", "12");
    missing_link.dependencies.clear();
    assert!(resolve_sheet_external_formula_inputs(missing_link)
        .await
        .unwrap()
        .inputs
        .is_empty());
    let mut missing_content = request("=[[data]].A1", "12");
    missing_content.dependencies.clear();
    assert!(resolve_sheet_external_formula_inputs(missing_content)
        .await
        .unwrap()
        .inputs
        .is_empty());
    let mut limited = request("=[[data]].A1", "=[[third]].A1");
    limited.max_depth = Some(1);
    limited.dependencies.push(SheetDependencyContent {
        path: "/documents/third.md".into(),
        content: "20".into(),
    });
    limited
        .links
        .push(link("/documents/data.md", "third", "/documents/third.md"));
    assert!(resolve_sheet_external_formula_inputs(limited)
        .await
        .unwrap()
        .inputs
        .is_empty());
    assert!(
        resolve_sheet_external_formula_inputs(request("=[[data]].Z100", "1"))
            .await
            .unwrap()
            .inputs
            .is_empty()
    );
}

#[tokio::test]
async fn preserves_row_addresses_with_valid_and_unterminated_frontmatter() {
    for (content, cell) in [
        ("---\r\ncustom: value\r\n---\r\n=[[data]].A1", "A1"),
        ("---\ncustom: value\n=[[data]].A1", "A3"),
        ("---not-a-delimiter\n=[[data]].A1", "A2"),
    ] {
        let response = resolve_sheet_external_formula_inputs(request(content, "7"))
            .await
            .unwrap();
        assert_eq!(response.inputs.len(), 1);
        assert_eq!(response.inputs[0].cell, cell);
        assert_eq!(response.inputs[0].evaluated, "=7");
    }
}
