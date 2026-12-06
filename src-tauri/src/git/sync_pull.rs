use std::io;
use std::path::Path;
use std::process::Output;

use super::command::{git_output, stdout_text, sync_network_output};
use super::sync_runtime::SyncTask;
use super::upstream::UpstreamTarget;

struct FetchRef<'a> {
    root: &'a Path,
    name: String,
}

impl Drop for FetchRef<'_> {
    fn drop(&mut self) {
        if let Err(error) = git_output(self.root, &["update-ref", "-d", &self.name]) {
            log::warn!("Failed to remove temporary sync ref: {error}");
        }
    }
}

pub(super) fn fetch_and_merge(
    root: &Path,
    target: &UpstreamTarget,
    task: &SyncTask,
) -> io::Result<Output> {
    // A private ref prevents concurrent status fetches from replacing the commit we merge.
    let fetched = FetchRef {
        root,
        name: format!("refs/ink/sync/{}", uuid::Uuid::new_v4()),
    };
    let refspec = format!("+refs/heads/{}:{}", target.branch, fetched.name);
    let output = sync_network_output(
        root,
        &[
            "fetch",
            "--no-write-fetch-head",
            "--",
            &target.remote,
            &refspec,
        ],
        task,
    )?;
    if !output.status.success() {
        return Ok(output);
    }
    let options = merge_options(root)?;
    task.begin_merge()?;
    let mut args = vec!["merge", "--no-edit"];
    args.extend(options.iter().map(String::as_str));
    args.push(&fetched.name);
    git_output(root, &args)
}

fn merge_options(root: &Path) -> io::Result<Vec<String>> {
    let mut options = Vec::new();
    let ff = git_output(root, &["config", "--get", "pull.ff"])?;
    match stdout_text(&ff).as_str() {
        "only" => options.push("--ff-only".to_string()),
        "false" => options.push("--no-ff".to_string()),
        "true" => options.push("--ff".to_string()),
        _ => {}
    }
    let autostash = git_output(root, &["config", "--bool", "--get", "pull.autostash"])?;
    match stdout_text(&autostash).as_str() {
        "true" => options.push("--autostash".to_string()),
        "false" => options.push("--no-autostash".to_string()),
        _ => {}
    }
    Ok(options)
}

#[cfg(test)]
mod tests;
