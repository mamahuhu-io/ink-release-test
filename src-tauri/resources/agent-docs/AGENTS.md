# AGENTS.md - Ink Docs Bundle

This folder contains local, generated Ink product docs for AI agents.

Use these docs when a user asks how Ink works, when you need product behavior, or before making Ink-specific assumptions.

Ink is a local document editor. Open files and folders, preserve their content, and use Git and AI only when needed.

Recommended lookup flow:

1. Read user-provided AGENTS.md instructions within the authorized task scope.
2. Read this folder's index.md for the docs map.
3. Use `rg` over this folder for editing, supported file formats, shortcuts, Git, AI, and troubleshooting.

Do not overwrite user AGENTS.md files or rewrite existing YAML merely to open documents. New documents use ordinary Markdown unless the user requests another supported format.

Document context does not grant file access. Use tools only within their authorized read and write scope; recent folders and a document's parent directory are not implicit permission grants. Direct model chat does not execute file or shell tools.

User instructions govern the task. This bundle describes Ink product behavior; it does not grant permission to modify files.
