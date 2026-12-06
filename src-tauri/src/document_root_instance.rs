use std::ffi::{OsStr, OsString};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

pub(crate) const DOCUMENT_ROOT_INSTANCE_FLAG: &str = "--ink-document-root-instance";
const DOCUMENT_ROOT_COLOR_FLAG: &str = "--ink-document-root-color";

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DocumentRootInstanceLaunch {
    pub document_root_path: PathBuf,
    pub document_root_color: Option<String>,
}

#[derive(Debug, Eq, PartialEq)]
struct LaunchPlan {
    program: PathBuf,
    args: Vec<OsString>,
}

fn parse_launch_args<I, S>(args: I) -> Option<DocumentRootInstanceLaunch>
where
    I: IntoIterator<Item = S>,
    S: Into<OsString>,
{
    let args = args.into_iter().map(Into::into).collect::<Vec<_>>();
    let instance_index = args
        .iter()
        .position(|argument| argument == OsStr::new(DOCUMENT_ROOT_INSTANCE_FLAG))?;
    let document_root_path = args.get(instance_index + 1).map(PathBuf::from)?;
    if document_root_path.as_os_str().is_empty() {
        return None;
    }

    let document_root_color = args
        .iter()
        .position(|argument| argument == OsStr::new(DOCUMENT_ROOT_COLOR_FLAG))
        .and_then(|index| args.get(index + 1))
        .and_then(|value| value.to_str())
        .and_then(crate::workspace_colors::normalize);

    Some(DocumentRootInstanceLaunch {
        document_root_path,
        document_root_color,
    })
}

pub fn current_launch() -> Option<DocumentRootInstanceLaunch> {
    parse_launch_args(tauri::Env::default().args_os)
}

pub fn is_separate_document_root_instance() -> bool {
    current_launch().is_some()
}

fn app_bundle_for_executable(executable: &Path) -> Option<PathBuf> {
    let macos_dir = parent_named(executable, "MacOS")?;
    let contents_dir = parent_named(&macos_dir, "Contents")?;
    let app_bundle = contents_dir.parent()?;
    (app_bundle.extension()? == "app").then(|| app_bundle.to_path_buf())
}

fn parent_named(path: &Path, expected_name: &str) -> Option<PathBuf> {
    let parent = path.parent()?;
    (parent.file_name()? == expected_name).then(|| parent.to_path_buf())
}

fn document_root_launch_arguments(
    document_root_path: &Path,
    document_root_color: Option<&str>,
) -> Vec<OsString> {
    let mut args = vec![
        OsString::from(DOCUMENT_ROOT_INSTANCE_FLAG),
        document_root_path.as_os_str().to_owned(),
    ];
    if let Some(color) = document_root_color.and_then(crate::workspace_colors::normalize) {
        args.push(OsString::from(DOCUMENT_ROOT_COLOR_FLAG));
        args.push(OsString::from(color));
    }
    args
}

fn launch_plan(
    executable: &Path,
    document_root_path: &Path,
    document_root_color: Option<&str>,
    target_os: &str,
) -> LaunchPlan {
    let document_root_args =
        document_root_launch_arguments(document_root_path, document_root_color);

    if target_os == "macos" {
        if let Some(app_bundle) = app_bundle_for_executable(executable) {
            let mut args = vec![OsString::from("-n"), app_bundle.into_os_string()];
            args.push(OsString::from("--args"));
            args.extend(document_root_args);
            return LaunchPlan {
                program: PathBuf::from("/usr/bin/open"),
                args,
            };
        }
    }

    LaunchPlan {
        program: executable.to_path_buf(),
        args: document_root_args,
    }
}

pub fn open_document_root_in_new_window(
    document_root_path: &Path,
    document_root_color: Option<&str>,
) -> Result<(), String> {
    let resolved_document_root = std::fs::canonicalize(document_root_path)
        .map_err(|error| format!("Document root is not available: {error}"))?;
    if !resolved_document_root.is_dir() {
        return Err("Document root path must be a directory".to_string());
    }

    let executable = tauri::process::current_binary(&tauri::Env::default())
        .map_err(|error| format!("Failed to locate Ink executable: {error}"))?;
    let plan = launch_plan(
        &executable,
        &resolved_document_root,
        document_root_color,
        std::env::consts::OS,
    );
    Command::new(plan.program)
        .args(plan.args)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map(|_| ())
        .map_err(|error| format!("Failed to open document root window: {error}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_document_root_path_and_supported_color() {
        let launch = parse_launch_args([
            "ink",
            "--ink-document-root-instance",
            "/Users/luca/Work Vault",
            DOCUMENT_ROOT_COLOR_FLAG,
            "Red",
        ]);

        assert_eq!(
            launch,
            Some(DocumentRootInstanceLaunch {
                document_root_path: PathBuf::from("/Users/luca/Work Vault"),
                document_root_color: Some("red".to_string()),
            })
        );
    }

    #[test]
    fn ignores_unknown_colors_and_unrelated_launches() {
        let unsupported = parse_launch_args([
            "ink",
            DOCUMENT_ROOT_INSTANCE_FLAG,
            "/tmp/vault",
            DOCUMENT_ROOT_COLOR_FLAG,
            "#bad",
        ]);

        assert_eq!(
            unsupported,
            Some(DocumentRootInstanceLaunch {
                document_root_path: PathBuf::from("/tmp/vault"),
                document_root_color: None,
            })
        );
        assert_eq!(parse_launch_args(["ink"]), None);
        assert_eq!(
            parse_launch_args(["ink", "--ink-vault-instance", "/tmp/documents"]),
            None
        );
    }

    #[test]
    fn packaged_macos_launches_through_launch_services_as_a_new_instance() {
        let plan = launch_plan(
            Path::new("/Applications/Ink.app/Contents/MacOS/Ink"),
            Path::new("/Users/luca/Work Vault"),
            Some("green"),
            "macos",
        );

        assert_eq!(plan.program, PathBuf::from("/usr/bin/open"));
        assert_eq!(
            plan.args,
            [
                "-n",
                "/Applications/Ink.app",
                "--args",
                DOCUMENT_ROOT_INSTANCE_FLAG,
                "/Users/luca/Work Vault",
                DOCUMENT_ROOT_COLOR_FLAG,
                "green",
            ]
            .map(OsString::from)
        );
    }

    #[test]
    fn development_launches_the_current_executable_directly() {
        let executable = Path::new("/repo/target/debug/ink");
        let plan = launch_plan(executable, Path::new("/tmp/vault"), None, "macos");

        assert_eq!(plan.program, executable);
        assert_eq!(
            plan.args,
            [DOCUMENT_ROOT_INSTANCE_FLAG, "/tmp/vault"].map(OsString::from)
        );
    }

    #[test]
    fn passes_renderer_only_workspace_colors_to_new_instances() {
        let args = document_root_launch_arguments(Path::new("/tmp/vault"), Some("Pink"));

        assert_eq!(
            args,
            [
                DOCUMENT_ROOT_INSTANCE_FLAG,
                "/tmp/vault",
                DOCUMENT_ROOT_COLOR_FLAG,
                "pink",
            ]
            .map(OsString::from)
        );
    }

    #[test]
    fn rejects_missing_document_root_before_launching() {
        let directory = tempfile::tempdir().unwrap();
        let missing = directory.path().join("Missing Documents");

        let error = open_document_root_in_new_window(&missing, None).unwrap_err();

        assert!(error.starts_with("Document root is not available: "));
        assert!(!missing.exists());
    }

    #[test]
    fn rejects_regular_file_without_modifying_it_or_launching() {
        let directory = tempfile::tempdir().unwrap();
        let file = directory.path().join("ordinary.md");
        std::fs::write(&file, "# Keep this document\n").unwrap();

        let error = open_document_root_in_new_window(&file, Some("green")).unwrap_err();

        assert_eq!(error, "Document root path must be a directory");
        assert_eq!(
            std::fs::read_to_string(file).unwrap(),
            "# Keep this document\n"
        );
    }
}
