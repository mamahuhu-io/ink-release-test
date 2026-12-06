use super::*;

#[test]
fn mcp_server_dir_candidates_prefer_resource_root_before_linux_packages() {
    let dev_path = Path::new("/repo/mcp-server");
    let resource_roots = vec![PathBuf::from("/Applications/Ink.app/Contents/Resources")];
    let candidates = mcp_server_dir_candidates(dev_path, &resource_roots);

    let resource_dir = PathBuf::from("/Applications/Ink.app/Contents/Resources/mcp-server");
    let linux_pos = candidates
        .iter()
        .position(|path| path == &PathBuf::from("/usr/local/Ink/mcp-server"))
        .unwrap();

    assert_eq!(candidates[0], dev_path);
    assert_eq!(candidates[1], resource_dir);
    assert!(1 < linux_pos);
}

#[test]
fn mcp_server_dir_candidates_include_linux_package_resource_roots() {
    let dev_path = Path::new("/repo/mcp-server");
    let resource_roots = vec![PathBuf::from("/opt/ink")];
    let candidates = mcp_server_dir_candidates(dev_path, &resource_roots);
    let expected = vec![
        PathBuf::from("/opt/ink/Ink/mcp-server"),
        PathBuf::from("/opt/ink/Ink/resources/mcp-server"),
        PathBuf::from("/opt/ink/lib/Ink/mcp-server"),
        PathBuf::from("/opt/ink/lib/Ink/resources/mcp-server"),
        PathBuf::from("/opt/ink/lib/ink/mcp-server"),
        PathBuf::from("/opt/ink/lib/ink/resources/mcp-server"),
        PathBuf::from("/usr/local/Ink/mcp-server"),
        PathBuf::from("/usr/local/Ink/resources/mcp-server"),
        PathBuf::from("/usr/local/lib/Ink/mcp-server"),
        PathBuf::from("/usr/local/lib/Ink/resources/mcp-server"),
        PathBuf::from("/usr/local/lib/ink/mcp-server"),
        PathBuf::from("/usr/local/lib/ink/resources/mcp-server"),
        PathBuf::from("/usr/lib/Ink/mcp-server"),
        PathBuf::from("/usr/lib/Ink/resources/mcp-server"),
        PathBuf::from("/usr/lib/ink/mcp-server"),
        PathBuf::from("/usr/lib/ink/resources/mcp-server"),
    ];

    assert_candidates_include(&candidates, &expected);
}

#[test]
fn mcp_server_dir_candidates_include_deb_capitalized_lib_root() {
    let dev_path = Path::new("/repo/mcp-server");
    let candidates = mcp_server_dir_candidates(dev_path, &[]);

    assert!(candidates.contains(&PathBuf::from("/usr/lib/Ink/mcp-server")));
}

#[test]
fn mcp_server_dir_candidates_include_linux_appimage_resource_root() {
    let dev_path = Path::new("/repo/mcp-server");
    let resource_roots = vec![PathBuf::from("/tmp/.mount_ink/usr")];
    let candidates = mcp_server_dir_candidates(dev_path, &resource_roots);

    assert_candidates_include(
        &candidates,
        &[PathBuf::from(
            "/tmp/.mount_ink/usr/lib/ink/resources/mcp-server",
        )],
    );
}

#[test]
fn mcp_server_dir_candidates_include_runtime_dev_roots_when_build_path_is_stale() {
    let stale_dev_path = Path::new("/Users/runner/work/ink/ink/mcp-server");
    let current_dir = Path::new("/Users/luca/Workspace/ink");
    let candidates = mcp_server_dir_candidates_for(stale_dev_path, &[], Some(current_dir));

    assert!(candidates.contains(&PathBuf::from("/Users/luca/Workspace/ink/mcp-server")));
    assert!(candidates.contains(&PathBuf::from(
        "/Users/luca/Workspace/ink/src-tauri/resources/mcp-server"
    )));
}

#[test]
fn mcp_server_dir_candidates_include_macos_bundle_resources() {
    let dev_path = Path::new("/repo/mcp-server");
    let resource_roots = vec![PathBuf::from("/Applications/Ink.app/Contents/Resources")];
    let candidates = mcp_server_dir_candidates_for(dev_path, &resource_roots, None);

    assert_candidates_include(
        &candidates,
        &[PathBuf::from(
            "/Applications/Ink.app/Contents/Resources/mcp-server",
        )],
    );
}

#[test]
fn mcp_server_dir_resolves_in_dev() {
    let dir = mcp_server_dir().unwrap();
    assert!(dir.join("ws-bridge.js").exists());
    assert!(dir.join("index.js").exists());
    assert!(dir.join("documents.js").exists());
}
