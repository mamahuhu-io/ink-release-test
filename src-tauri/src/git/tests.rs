use super::*;
use std::collections::HashMap;
use std::ffi::OsString;
use std::fs;
use tempfile::TempDir;

/// Redirect global and system git config to files under a TempDir so
/// identity tests are hermetic with respect to the developer's own
/// gitconfig.
pub(crate) struct GitConfigEnvGuard {
    previous: Option<TestGitConfigEnv>,
    _dir: TempDir,
}

impl GitConfigEnvGuard {
    /// No identity resolvable outside the repo's local config.
    pub(crate) fn isolated() -> Self {
        Self::with_global_identity(None)
    }

    /// Optionally expose a global identity to spawned git commands.
    pub(crate) fn with_global_identity(identity: Option<(&str, &str)>) -> Self {
        let dir = TempDir::new().unwrap();
        let global = dir.path().join("gitconfig-global");
        if let Some((name, email)) = identity {
            fs::write(
                &global,
                format!("[user]\n\tname = {name}\n\temail = {email}\n"),
            )
            .unwrap();
        }
        let system = dir.path().join("gitconfig-system");

        let config = TestGitConfigEnv { global, system };
        let previous = TEST_GIT_CONFIG_ENV.with(|env| env.replace(Some(config)));

        Self {
            previous,
            _dir: dir,
        }
    }
}

impl Drop for GitConfigEnvGuard {
    fn drop(&mut self) {
        let previous = self.previous.take();
        TEST_GIT_CONFIG_ENV.with(|env| {
            env.replace(previous);
        });
    }
}

fn assert_repo_path(url: &str, expected: Option<&str>) {
    assert_eq!(
        parse_github_repo_path(url),
        expected.map(ToString::to_string)
    );
}

pub(crate) fn setup_git_repo() -> TempDir {
    let dir = TempDir::new().unwrap();
    let path = dir.path();

    git_command()
        .args(["init", "--initial-branch=main"])
        .current_dir(path)
        .output()
        .unwrap();

    git_command()
        .args(["config", "user.email", "test@test.com"])
        .current_dir(path)
        .output()
        .unwrap();

    git_command()
        .args(["config", "user.name", "Test User"])
        .current_dir(path)
        .output()
        .unwrap();

    dir
}

/// Set up a bare "remote" and a clone that acts as the working vault.
pub(crate) fn setup_remote_pair() -> (TempDir, TempDir, TempDir) {
    let bare_dir = TempDir::new().unwrap();
    let bare = bare_dir.path();

    git_command()
        .args(["init", "--bare", "--initial-branch=main"])
        .current_dir(bare)
        .output()
        .unwrap();

    let clone_a_dir = TempDir::new().unwrap();
    git_command()
        .args(["clone", bare.to_str().unwrap(), "."])
        .current_dir(clone_a_dir.path())
        .output()
        .unwrap();
    for cmd in &[
        &["config", "user.email", "a@test.com"][..],
        &["config", "user.name", "User A"][..],
    ] {
        git_command()
            .args(*cmd)
            .current_dir(clone_a_dir.path())
            .output()
            .unwrap();
    }

    let clone_b_dir = TempDir::new().unwrap();
    git_command()
        .args(["clone", bare.to_str().unwrap(), "."])
        .current_dir(clone_b_dir.path())
        .output()
        .unwrap();
    for cmd in &[
        &["config", "user.email", "b@test.com"][..],
        &["config", "user.name", "User B"][..],
    ] {
        git_command()
            .args(*cmd)
            .current_dir(clone_b_dir.path())
            .output()
            .unwrap();
    }

    (bare_dir, clone_a_dir, clone_b_dir)
}

mod author_identity;

fn command_envs(command: &Command) -> HashMap<String, Option<String>> {
    command
        .get_envs()
        .map(|(key, value)| {
            (
                key.to_string_lossy().to_string(),
                value.map(|entry| entry.to_string_lossy().to_string()),
            )
        })
        .collect()
}

struct GitLaunchConfigCase<'a> {
    parent_path: Option<&'a str>,
    configured_git_path: Option<&'a str>,
    shell: Option<(&'a str, &'a str)>,
    standard_candidates: &'a [&'a str],
    expected_program: &'a str,
    expected_path: Option<&'a str>,
}

fn assert_git_launch_config(case: GitLaunchConfigCase<'_>) {
    let shell = case.shell.map(|(git_path, path)| ShellGitConfig {
        git_path: Some(PathBuf::from(git_path)),
        path: Some(OsString::from(path)),
    });
    let config = git_launch_config_from_sources(
        case.parent_path.map(OsString::from),
        case.configured_git_path.map(PathBuf::from),
        shell,
        case.standard_candidates
            .iter()
            .map(|candidate| PathBuf::from(*candidate))
            .collect(),
    );

    assert_eq!(config.program, OsString::from(case.expected_program));
    assert_eq!(config.path, case.expected_path.map(OsString::from));
}

#[test]
fn test_git_launch_config_source_precedence() {
    for case in [
        GitLaunchConfigCase {
            parent_path: Some("/usr/bin:/bin"),
            configured_git_path: Some("/custom/bin/git"),
            shell: Some(("/opt/homebrew/bin/git", "/opt/homebrew/bin:/usr/bin:/bin")),
            standard_candidates: &["/usr/local/bin/git"],
            expected_program: "/custom/bin/git",
            expected_path: Some("/opt/homebrew/bin:/usr/bin:/bin:/custom/bin"),
        },
        GitLaunchConfigCase {
            parent_path: Some("/usr/bin:/bin"),
            configured_git_path: None,
            shell: Some(("/opt/homebrew/bin/git", "/opt/homebrew/bin:/usr/bin:/bin")),
            standard_candidates: &[],
            expected_program: "/opt/homebrew/bin/git",
            expected_path: Some("/opt/homebrew/bin:/usr/bin:/bin"),
        },
        GitLaunchConfigCase {
            parent_path: Some("/usr/bin:/bin"),
            configured_git_path: None,
            shell: None,
            standard_candidates: &["/opt/homebrew/bin/git"],
            expected_program: "/opt/homebrew/bin/git",
            expected_path: Some("/usr/bin:/bin:/opt/homebrew/bin"),
        },
        GitLaunchConfigCase {
            parent_path: Some("/usr/bin:/bin"),
            configured_git_path: None,
            shell: None,
            standard_candidates: &[],
            expected_program: "git",
            expected_path: Some("/usr/bin:/bin"),
        },
    ] {
        assert_git_launch_config(case);
    }
}

#[test]
fn test_ensure_gitignore_creates_file() {
    let dir = TempDir::new().unwrap();
    let path = dir.path().to_str().unwrap();

    ensure_gitignore(path).unwrap();

    let content = fs::read_to_string(dir.path().join(".gitignore")).unwrap();
    assert!(content.contains(".DS_Store"));
    assert!(content.contains(".ink/settings.json"));
}

#[test]
fn test_ensure_gitignore_preserves_existing() {
    let dir = TempDir::new().unwrap();
    fs::write(dir.path().join(".gitignore"), "my-rule\n").unwrap();

    ensure_gitignore(dir.path().to_str().unwrap()).unwrap();

    let content = fs::read_to_string(dir.path().join(".gitignore")).unwrap();
    assert_eq!(content, "my-rule\n");
}

#[test]
fn test_linux_appimage_git_commands_remove_appimage_loader_env() {
    let mut command = crate::hidden_command("git");

    sanitize_linux_appimage_git_env_for_launch(&mut command, true);

    let envs = command_envs(&command);

    for key in LINUX_APPIMAGE_GIT_ENV_REMOVALS {
        assert_eq!(envs.get(key), Some(&None));
    }
}

#[test]
fn test_non_appimage_git_commands_keep_parent_env_unmodified() {
    let mut command = crate::hidden_command("git");

    sanitize_linux_appimage_git_env_for_launch(&mut command, false);

    let envs = command_envs(&command);

    for key in LINUX_APPIMAGE_GIT_ENV_REMOVALS {
        assert!(!envs.contains_key(key));
    }
}

#[test]
fn test_git_command_applies_security_config() {
    let args = git_command()
        .get_args()
        .map(|arg| arg.to_string_lossy().to_string())
        .collect::<Vec<_>>();

    assert_has_config_arg(&args, "core.quotePath=false");
    assert_has_config_arg(&args, "protocol.ext.allow=never");
    assert_has_config_arg(&args, "protocol.file.allow=user");
    assert_has_config_arg(&args, "core.fsmonitor=false");
    assert_has_config_arg(&args, "core.sshCommand=ssh");
}

fn assert_has_config_arg(args: &[String], value: &str) {
    assert!(args
        .windows(2)
        .any(|pair| pair[0] == "-c" && pair[1] == value));
}

#[test]
fn test_init_repo_creates_git_directory() {
    let dir = TempDir::new().unwrap();
    let document_root = dir.path().join("new-vault");
    fs::create_dir_all(&document_root).unwrap();
    fs::write(document_root.join("note.md"), "# Test\n").unwrap();

    init_repo(document_root.to_str().unwrap()).unwrap();

    assert!(document_root.join(".git").exists());
}

#[test]
fn test_init_repo_creates_initial_commit() {
    let dir = TempDir::new().unwrap();
    let document_root = dir.path().join("new-vault");
    fs::create_dir_all(&document_root).unwrap();
    fs::write(document_root.join("note.md"), "# Test\n").unwrap();

    init_repo(document_root.to_str().unwrap()).unwrap();

    let log = git_command()
        .args(["log", "--oneline"])
        .current_dir(&document_root)
        .output()
        .unwrap();
    let log_str = String::from_utf8_lossy(&log.stdout);
    assert!(log_str.contains("Initial document setup"));
}

#[test]
fn test_init_repo_creates_initial_commit_when_signing_is_misconfigured() {
    let dir = TempDir::new().unwrap();
    let document_root = dir.path().join("new-vault");
    fs::create_dir_all(&document_root).unwrap();
    fs::write(document_root.join("note.md"), "# Test\n").unwrap();

    git_command()
        .args(["init"])
        .current_dir(&document_root)
        .output()
        .unwrap();
    git_command()
        .args(["config", "commit.gpgsign", "true"])
        .current_dir(&document_root)
        .output()
        .unwrap();
    git_command()
        .args(["config", "gpg.program", "/missing/ink-test-gpg"])
        .current_dir(&document_root)
        .output()
        .unwrap();

    init_repo(document_root.to_str().unwrap()).unwrap();

    let log = git_command()
        .args(["log", "--oneline"])
        .current_dir(&document_root)
        .output()
        .unwrap();
    assert!(String::from_utf8_lossy(&log.stdout).contains("Initial document setup"));
}

#[test]
fn test_init_repo_stages_all_files() {
    let dir = TempDir::new().unwrap();
    let document_root = dir.path().join("new-vault");
    fs::create_dir_all(document_root.join("sub")).unwrap();
    fs::write(document_root.join("note.md"), "# Test\n").unwrap();
    fs::write(document_root.join("sub/nested.md"), "# Nested\n").unwrap();

    init_repo(document_root.to_str().unwrap()).unwrap();

    let status = git_command()
        .args(["status", "--porcelain"])
        .current_dir(&document_root)
        .output()
        .unwrap();
    assert!(
        String::from_utf8_lossy(&status.stdout).trim().is_empty(),
        "All files should be committed"
    );
}

#[test]
fn test_init_repo_creates_gitignore() {
    let dir = TempDir::new().unwrap();
    let document_root = dir.path().join("new-vault");
    fs::create_dir_all(&document_root).unwrap();
    fs::write(document_root.join("note.md"), "# Test\n").unwrap();

    init_repo(document_root.to_str().unwrap()).unwrap();

    let gitignore = document_root.join(".gitignore");
    assert!(
        gitignore.exists(),
        ".gitignore should be created by init_repo"
    );
    let content = fs::read_to_string(&gitignore).unwrap();
    assert!(
        content.contains(".DS_Store"),
        ".gitignore should exclude .DS_Store"
    );
    assert!(
        content.contains(".ink/settings.json"),
        ".gitignore should exclude settings.json"
    );
    // Cache is now stored outside the vault — no need for .gitignore entry
    assert!(
        !content.contains(".ink-cache.json"),
        ".gitignore should NOT contain .ink-cache.json (cache is external)"
    );
}

#[test]
fn test_init_repo_does_not_overwrite_existing_gitignore() {
    let dir = TempDir::new().unwrap();
    let document_root = dir.path().join("new-vault");
    fs::create_dir_all(&document_root).unwrap();
    fs::write(document_root.join("note.md"), "# Test\n").unwrap();
    fs::write(document_root.join(".gitignore"), "custom-rule\n").unwrap();

    init_repo(document_root.to_str().unwrap()).unwrap();

    let content = fs::read_to_string(document_root.join(".gitignore")).unwrap();
    assert_eq!(
        content, "custom-rule\n",
        "existing .gitignore should not be overwritten"
    );
}

#[test]
fn test_parse_github_repo_path_variants() {
    let tokenized_url = format!(
        "https://{}@github.com/owner/repo.git",
        ["gho", "abc123"].join("_")
    );
    for url in [
        "https://github.com/owner/repo.git",
        "https://github.com/owner/repo",
        "http://github.com/owner/repo.git",
        "git@github.com:owner/repo.git",
        "git@github.com:owner/repo",
        "ssh://git@github.com/owner/repo.git",
        tokenized_url.as_str(),
    ] {
        assert_repo_path(url, Some("owner/repo"));
    }
}

#[test]
fn test_parse_github_repo_path_non_github() {
    assert_repo_path("https://gitlab.com/owner/repo.git", None);
    assert_repo_path("owner/repo", None);
}
