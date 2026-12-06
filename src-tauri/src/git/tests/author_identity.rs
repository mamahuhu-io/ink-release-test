use super::*;

fn init_plain_repo() -> TempDir {
    let dir = TempDir::new().unwrap();
    git_command()
        .args(["init", "--initial-branch=main"])
        .current_dir(dir.path())
        .output()
        .unwrap();
    dir
}

fn set_local_identity(dir: &Path, name: &str, email: &str) {
    for (key, value) in [("user.name", name), ("user.email", email)] {
        git_command()
            .args(["config", "--local", key, value])
            .current_dir(dir)
            .output()
            .unwrap();
    }
}

fn assert_local_identity(dir: &Path, name: Option<&str>, email: Option<&str>) {
    assert_eq!(
        local_config_value(dir, AuthorConfigKey::Name)
            .unwrap()
            .as_deref(),
        name
    );
    assert_eq!(
        local_config_value(dir, AuthorConfigKey::Email)
            .unwrap()
            .as_deref(),
        email
    );
}

#[test]
fn test_ensure_author_config_respects_existing_global_identity() {
    let _env = GitConfigEnvGuard::with_global_identity(Some(("Global User", "global@test.com")));

    let dir = init_plain_repo();

    ensure_author_config(dir.path()).unwrap();

    // The globally configured identity resolves, so no local override
    // should be written.
    assert_local_identity(dir.path(), None, None);
}

#[test]
fn test_ensure_author_config_sets_fallback_without_any_identity() {
    let _env = GitConfigEnvGuard::isolated();

    let dir = init_plain_repo();

    ensure_author_config(dir.path()).unwrap();

    assert_local_identity(
        dir.path(),
        Some(FALLBACK_AUTHOR_NAME),
        Some(FALLBACK_AUTHOR_EMAIL),
    );
    assert_eq!(FALLBACK_AUTHOR_EMAIL, "ink@ink.default");
    fs::write(dir.path().join("document.md"), "# New document\n").unwrap();
    git_commit(dir.path().to_str().unwrap(), "QA fallback author").unwrap();
    let author = git_command()
        .args(["log", "-1", "--format=%an <%ae>"])
        .current_dir(dir.path())
        .output()
        .unwrap();
    assert_eq!(
        String::from_utf8_lossy(&author.stdout).trim(),
        "Ink <ink@ink.default>"
    );
}

#[test]
fn test_ensure_author_config_preserves_explicit_local_identity_with_global() {
    let _env = GitConfigEnvGuard::with_global_identity(Some(("Global User", "global@test.com")));
    for email in ["vault@ink.md", "vault@ink.default"] {
        let dir = init_plain_repo();
        set_local_identity(dir.path(), "Ink", email);
        ensure_author_config(dir.path()).unwrap();
        assert_local_identity(dir.path(), Some("Ink"), Some(email));
        let identity = git_author_identity(dir.path().to_str().unwrap()).unwrap();
        assert_eq!(identity.source, "repository");
        assert_eq!(identity.warning.as_deref(), Some("local_overrides_global"));
    }
}

#[test]
fn test_ensure_author_config_preserves_explicit_local_identity_without_global() {
    let _env = GitConfigEnvGuard::isolated();
    for email in ["vault@ink.md", "vault@ink.default"] {
        let dir = init_plain_repo();
        set_local_identity(dir.path(), "Ink", email);
        ensure_author_config(dir.path()).unwrap();
        assert_local_identity(dir.path(), Some("Ink"), Some(email));
        let identity = git_author_identity(dir.path().to_str().unwrap()).unwrap();
        assert_eq!(identity.source, "repository");
        assert_eq!(identity.warning, None);
    }
}

#[test]
fn test_ensure_author_config_keeps_user_set_local_identity() {
    let _env = GitConfigEnvGuard::isolated();

    let dir = init_plain_repo();
    set_local_identity(dir.path(), "Vault Owner", "owner@example.com");

    ensure_author_config(dir.path()).unwrap();

    // A local identity the user set themselves is never touched.
    assert_local_identity(dir.path(), Some("Vault Owner"), Some("owner@example.com"));
}

#[test]
fn test_git_author_identity_warns_when_local_identity_shadows_global_identity() {
    let _env = GitConfigEnvGuard::with_global_identity(Some(("Vault Owner", "owner@example.com")));

    let dir = init_plain_repo();
    set_local_identity(dir.path(), "Unexpected User", "unexpected@example.com");

    let identity = git_author_identity(dir.path().to_str().unwrap()).unwrap();

    assert_eq!(identity.name, "Unexpected User");
    assert_eq!(identity.email, "unexpected@example.com");
    assert_eq!(identity.source, "repository");
    assert_eq!(identity.warning.as_deref(), Some("local_overrides_global"));
}

#[test]
fn test_ensure_author_config_preserves_user_name_and_explicit_email() {
    let _env = GitConfigEnvGuard::isolated();
    for email in ["vault@ink.md", "vault@ink.default"] {
        let dir = init_plain_repo();
        set_local_identity(dir.path(), "Vault Owner", email);
        ensure_author_config(dir.path()).unwrap();
        assert_local_identity(dir.path(), Some("Vault Owner"), Some(email));
    }
}

#[test]
fn test_ensure_author_config_preserves_explicit_global_email() {
    for email in ["vault@ink.md", "vault@ink.default"] {
        let _env = GitConfigEnvGuard::with_global_identity(Some(("Someone", email)));
        let dir = init_plain_repo();
        ensure_author_config(dir.path()).unwrap();
        assert_local_identity(dir.path(), None, None);
        let identity = git_author_identity(dir.path().to_str().unwrap()).unwrap();
        assert_eq!(identity.email, email);
        assert_eq!(identity.source, "global");
    }
}

#[test]
fn test_init_repo_respects_global_author_identity_for_initial_commit() {
    let _env = GitConfigEnvGuard::with_global_identity(Some(("Global User", "global@test.com")));

    let dir = TempDir::new().unwrap();
    fs::write(dir.path().join("note.md"), "# Note\n").unwrap();

    init_repo(dir.path()).unwrap();

    assert_local_identity(dir.path(), None, None);

    let author = git_command()
        .args(["log", "-1", "--format=%an <%ae>"])
        .current_dir(dir.path())
        .output()
        .unwrap();
    assert_eq!(
        String::from_utf8_lossy(&author.stdout).trim(),
        "Global User <global@test.com>"
    );
}
