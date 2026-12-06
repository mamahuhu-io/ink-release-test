# Folder Or File Not Loading

Source: troubleshooting/file-or-folder-not-loading.md
URL: /troubleshooting/file-or-folder-not-loading

# Folder Or File Not Loading

Confirm the path still exists and the current user can read it. If it moved, use **Open file…** or **Open folder** to select its new location. Grant the application access through the operating system when required.

Try a small local folder to distinguish a path/permission problem from a content problem. The Files tree is scoped to the selected root; a file outside that root need not appear in the tree even if it is open in a tab.

If changes from another editor are not visible, save your pending edits and use the reload action available in the command palette. Preserve any unsaved buffer before changing folders or restarting.

Git is optional. For a Git-specific failure, inspect `git status` in the repository and see [Sync Conflicts](/troubleshooting/sync-conflicts) or [Git Authentication](/troubleshooting/git-auth).