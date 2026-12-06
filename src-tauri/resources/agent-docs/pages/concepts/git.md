# Git

Source: concepts/git.md
URL: /concepts/git

# Git

Git is Ink's recommended history and sync layer. Ink can work with plain Markdown folders, and Git unlocks local history, recovery, remote backup, and multi-device workflows when you want them.

Ink acts as a lightweight Git client for your folder. You can review changes, commit, pull, push, and inspect history without leaving the app.

## What Ink Uses Git For

- Whole-folder commit history.
- Current diff for the folder.
- Per-document history.
- Current diff for an individual document.
- Pull and push.
- Conflict detection and resolution.
- Remote connection for local-only folders.

## History And Diffs

Each document can show its own history and current diff, so you can understand how that file changed over time or what differs from the Git version on disk.

Ink also shows a history of the whole folder. Use it when you want to review broader changes across multiple documents before committing or syncing.

## Local Commits

You can commit changes inside Ink without leaving the app. This gives you useful restore points even before a remote is configured.

## Remotes

Connect a compatible Git remote when you want sync or backup. Ink relies on your system Git authentication, so GitHub CLI, SSH keys, credential helpers, and existing Git configuration can continue to work.

## Folders Inside A Parent Repository

A folder can be a folder inside a larger Git repository. Ink discovers the nearest parent work tree but keeps the selected folder as the content boundary:

- status, diffs, history, and app-created commits include only folder files
- files elsewhere in the repository do not appear as Ink documents
- pull, push, branch, merge, and rebase state still belong to the whole repository

The resolved Git root is visible in Settings when it differs from the folder root.