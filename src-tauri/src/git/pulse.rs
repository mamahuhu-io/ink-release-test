use serde::Serialize;
use std::path::Path;

use super::{git_command_at, parse_github_repo_path, GitDocumentScope};

#[derive(Debug, Serialize, Clone)]
pub struct PulseFile {
    pub path: String,
    pub status: String,
    pub title: String,
}

#[derive(Debug, Serialize, Clone)]
pub struct PulseCommit {
    pub hash: String,
    #[serde(rename = "shortHash")]
    pub short_hash: String,
    pub message: String,
    pub date: i64,
    #[serde(rename = "githubUrl")]
    pub github_url: Option<String>,
    pub files: Vec<PulseFile>,
    pub added: usize,
    pub modified: usize,
    pub deleted: usize,
}

#[derive(Debug, Serialize, Clone)]
pub struct LastCommitInfo {
    #[serde(rename = "shortHash")]
    pub short_hash: String,
    #[serde(rename = "commitUrl")]
    pub commit_url: Option<String>,
}

#[derive(Clone, Copy)]
struct CommitHash<'a>(&'a str);

#[derive(Clone, Copy)]
struct GitLogLine<'a>(&'a str);

#[derive(Clone, Copy)]
struct GitLogOutput<'a>(&'a str);

#[derive(Clone, Copy)]
struct GitStatusCode<'a>(&'a str);

struct GitHubBaseUrl(String);

#[derive(Clone, Copy, Eq, PartialEq)]
enum FileChangeStatus {
    Added,
    Modified,
    Deleted,
}

#[derive(Clone, Copy)]
struct DocumentRelativePath<'a>(&'a str);

impl<'a> CommitHash<'a> {
    fn as_str(self) -> &'a str {
        self.0
    }
}

impl FileChangeStatus {
    fn as_str(self) -> &'static str {
        match self {
            FileChangeStatus::Added => "added",
            FileChangeStatus::Modified => "modified",
            FileChangeStatus::Deleted => "deleted",
        }
    }
}

impl GitHubBaseUrl {
    fn commit_url(&self, hash: CommitHash<'_>) -> String {
        format!("{}/commit/{}", self.0, hash.as_str())
    }
}

impl<'a> GitLogLine<'a> {
    fn as_str(self) -> &'a str {
        self.0
    }

    fn is_empty(self) -> bool {
        self.0.is_empty()
    }
}

impl<'a> GitLogOutput<'a> {
    fn lines(self) -> impl Iterator<Item = GitLogLine<'a>> {
        self.0.lines().map(GitLogLine)
    }
}

fn title_from_path(path: DocumentRelativePath<'_>) -> String {
    path.0
        .rsplit('/')
        .next()
        .unwrap_or(path.0)
        .strip_suffix(".md")
        .unwrap_or(path.0)
        .replace('-', " ")
}

fn parse_file_status(code: GitStatusCode<'_>) -> FileChangeStatus {
    match code.0 {
        "A" => FileChangeStatus::Added,
        "M" => FileChangeStatus::Modified,
        "D" => FileChangeStatus::Deleted,
        _ => FileChangeStatus::Modified,
    }
}

/// Get the pulse (commit activity feed) for a document root, showing only .md file changes.
/// `skip` offsets into the commit list for pagination; `limit` caps how many to return.
pub fn get_git_activity(
    document_root_path: impl AsRef<Path>,
    limit: usize,
    skip: usize,
) -> Result<Vec<PulseCommit>, String> {
    let document_root = document_root_path.as_ref();
    let scope = GitDocumentScope::resolve(document_root)?
        .ok_or_else(|| "Not a git repository".to_string())?;

    let limit_str = limit.to_string();
    let skip_str = skip.to_string();
    let output = git_command_at(scope.repository_root())
        .and_then(|mut command| {
            command
                .args([
                    "log",
                    "--name-status",
                    "--pretty=format:%H|%h|%s|%aI",
                    "--diff-filter=ADM",
                    "-n",
                    &limit_str,
                    "--skip",
                    &skip_str,
                    "--",
                    scope.document_pathspec(),
                ])
                .output()
        })
        .map_err(|e| format!("Failed to run git log: {e}"))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        if stderr.contains("does not have any commits yet") {
            return Ok(Vec::new());
        }
        return Err(format!("git log failed: {stderr}"));
    }

    let github_base = get_github_base_url(scope.repository_root());
    let stdout = String::from_utf8_lossy(&output.stdout);
    let commits = parse_pulse_output(GitLogOutput(stdout.as_ref()), github_base.as_ref());
    Ok(scope_pulse_to_document_root(commits, &scope))
}

fn scope_pulse_to_document_root(
    commits: Vec<PulseCommit>,
    scope: &GitDocumentScope,
) -> Vec<PulseCommit> {
    commits
        .into_iter()
        .filter_map(|mut commit| {
            commit.files = commit
                .files
                .into_iter()
                .filter_map(|mut file| {
                    let relative_path = scope.document_relative_path(&file.path)?;
                    if !relative_path.ends_with(".md") {
                        return None;
                    }
                    file.title = title_from_path(DocumentRelativePath(&relative_path));
                    file.path = relative_path;
                    Some(file)
                })
                .collect();
            if commit.files.is_empty() {
                return None;
            }
            commit.added = count_file_status(&commit.files, "added");
            commit.modified = count_file_status(&commit.files, "modified");
            commit.deleted = count_file_status(&commit.files, "deleted");
            Some(commit)
        })
        .collect()
}

fn count_file_status(files: &[PulseFile], status: &str) -> usize {
    files.iter().filter(|file| file.status == status).count()
}

fn get_github_base_url(repository_root: &Path) -> Option<GitHubBaseUrl> {
    let output = git_command_at(repository_root)
        .and_then(|mut command| command.args(["remote", "get-url", "origin"]).output())
        .ok()?;

    if !output.status.success() {
        return None;
    }

    let url = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let repo_path = parse_github_repo_path(&url)?;
    Some(GitHubBaseUrl(format!("https://github.com/{repo_path}")))
}

fn parse_pulse_output(
    stdout: GitLogOutput<'_>,
    github_base: Option<&GitHubBaseUrl>,
) -> Vec<PulseCommit> {
    let mut commits: Vec<PulseCommit> = Vec::new();
    let mut current: Option<PulseCommit> = None;

    for line in stdout.lines() {
        if line.is_empty() {
            continue;
        }

        if is_commit_header(line) {
            push_current_commit(&mut commits, &mut current);
            current = parse_commit_header(line, github_base);
            continue;
        }

        if let Some(ref mut commit) = current {
            add_file_change(commit, line);
        }
    }

    push_current_commit(&mut commits, &mut current);

    commits
}

fn is_git_status_line(line: GitLogLine<'_>) -> bool {
    let line = line.as_str();
    line.starts_with(|c: char| {
        c.is_ascii_uppercase() && line.len() > 1 && line.as_bytes().get(1) == Some(&b'\t')
    })
}

fn is_commit_header(line: GitLogLine<'_>) -> bool {
    line.as_str().contains('|') && !is_git_status_line(line)
}

fn push_current_commit(commits: &mut Vec<PulseCommit>, current: &mut Option<PulseCommit>) {
    if let Some(commit) = current.take() {
        commits.push(commit);
    }
}

fn parse_commit_header(
    line: GitLogLine<'_>,
    github_base: Option<&GitHubBaseUrl>,
) -> Option<PulseCommit> {
    let parts: Vec<&str> = line.as_str().splitn(4, '|').collect();
    if parts.len() != 4 {
        return None;
    }

    let hash = CommitHash(parts[0]);
    let date = chrono::DateTime::parse_from_rfc3339(parts[3])
        .map(|dt| dt.timestamp())
        .unwrap_or(0);
    let github_url = github_base.map(|base| base.commit_url(hash));

    Some(PulseCommit {
        hash: hash.as_str().to_string(),
        short_hash: parts[1].to_string(),
        message: parts[2].to_string(),
        date,
        github_url,
        files: Vec::new(),
        added: 0,
        modified: 0,
        deleted: 0,
    })
}

fn add_file_change(commit: &mut PulseCommit, line: GitLogLine<'_>) {
    let file_parts: Vec<&str> = line.as_str().splitn(2, '\t').collect();
    if file_parts.len() != 2 {
        return;
    }

    let status = parse_file_status(GitStatusCode(file_parts[0].trim()));
    let path = file_parts[1].trim();
    match status {
        FileChangeStatus::Added => commit.added += 1,
        FileChangeStatus::Deleted => commit.deleted += 1,
        _ => commit.modified += 1,
    }
    commit.files.push(PulseFile {
        path: path.to_string(),
        status: status.as_str().to_string(),
        title: title_from_path(DocumentRelativePath(path)),
    });
}

/// Get the last commit's short hash and a GitHub URL (if remote is GitHub).
pub fn get_last_commit_info(
    document_root_path: impl AsRef<Path>,
) -> Result<Option<LastCommitInfo>, String> {
    let document_root = document_root_path.as_ref();
    let scope = GitDocumentScope::resolve(document_root)?
        .ok_or_else(|| "Not a git repository".to_string())?;

    let output = git_command_at(scope.repository_root())
        .and_then(|mut command| {
            command
                .args(["log", "-1", "--format=%H|%h", "--"])
                .arg(scope.document_pathspec())
                .output()
        })
        .map_err(|e| format!("Failed to run git log: {e}"))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        if stderr.contains("does not have any commits yet") {
            return Ok(None);
        }
        return Err(format!("git log failed: {stderr}"));
    }

    Ok(last_commit_from_output(
        scope.repository_root(),
        &output.stdout,
    ))
}

fn last_commit_from_output(repository_root: &Path, stdout: &[u8]) -> Option<LastCommitInfo> {
    let output = String::from_utf8_lossy(stdout);
    let (full_hash, short_hash) = output.trim().split_once('|')?;
    Some(LastCommitInfo {
        short_hash: short_hash.to_string(),
        commit_url: get_github_commit_url(repository_root, CommitHash(full_hash)),
    })
}

/// Try to build a GitHub commit URL from the origin remote URL.
fn get_github_commit_url(repository_root: &Path, full_hash: CommitHash<'_>) -> Option<String> {
    get_github_base_url(repository_root).map(|base| base.commit_url(full_hash))
}

#[cfg(test)]
mod tests;
