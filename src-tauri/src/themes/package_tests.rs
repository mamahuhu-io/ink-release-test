use super::package::*;
use std::collections::BTreeMap;
use std::fs;

fn fixture() -> ThemePackageData {
    ThemePackageData {
        manifest: r##"{"schemaVersion":2,"id":"vue","name":"Vue","variants":{"light":{"colors":{}}},"styles":{"editor":"editor.css"},"fonts":[]}"##.into(),
        assets: BTreeMap::from([("editor.css".into(), "Lmluay1jb250ZW50IHsgY29sb3I6ICMzNDQ5NWU7IH0=".into())]),
    }
}

#[test]
fn installs_updates_and_keeps_previous_package() {
    let dir = tempfile::tempdir().unwrap();
    let data = fixture();
    install_at(dir.path(), &data, false).unwrap();
    assert_eq!(load_at(dir.path(), "vue").unwrap().manifest, data.manifest);
    assert!(install_at(dir.path(), &data, false).is_err());
    install_at(dir.path(), &data, true).unwrap();
    assert!(dir.path().join(".vue.backup/theme.json").is_file());
}

#[test]
fn missing_resources_do_not_replace_current_theme() {
    let dir = tempfile::tempdir().unwrap();
    let data = fixture();
    install_at(dir.path(), &data, false).unwrap();
    let mut broken = data.clone();
    broken.assets.clear();
    assert!(install_at(dir.path(), &broken, true).is_err());
    assert_eq!(load_at(dir.path(), "vue").unwrap().assets, data.assets);
}

#[test]
fn rejects_undeclared_resources_and_traversal() {
    let dir = tempfile::tempdir().unwrap();
    let mut data = fixture();
    data.assets.insert("../outside.css".into(), "".into());
    assert!(install_at(dir.path(), &data, false).is_err());
    assert!(load_at(dir.path(), "../outside").is_err());
}

#[cfg(unix)]
#[test]
fn rejects_symlinked_assets() {
    let dir = tempfile::tempdir().unwrap();
    fs::write(dir.path().join("theme.json"), fixture().manifest).unwrap();
    let outside = tempfile::NamedTempFile::new().unwrap();
    std::os::unix::fs::symlink(outside.path(), dir.path().join("editor.css")).unwrap();
    assert!(read_directory(dir.path()).is_err());
}
