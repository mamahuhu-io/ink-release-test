# Connect External AI Tools

## Before You Connect

MCP lets a compatible external AI client use Ink's document tools. It is optional: reading and writing in Ink does not require external AI setup. This guide describes the current desktop implementation, not mobile support or a guarantee of compatibility with every client release.

Install and authenticate your chosen external client separately. Ink's setup flow checks for Node.js 18+ or Bun 1+ on PATH before generating registration. Open the document folder you intend to authorize. Start with a disposable folder containing non-sensitive sample Markdown files.

## Connect From Ink

1. With a folder selected, use the command palette's **Set Up External AI Tools…** or **Manage External AI Tools…** action. When not configured, the MCP status-bar warning is another setup entry. The setup dialog shows the selected scope and configuration destinations.
2. Review the generated configuration and paths. The standard desktop setup grants read and write access to the selected directory; do not assume it is a read-only connection.
3. Choose **Connect External AI Tools** to write Ink's entry. Closing the dialog without connecting leaves third-party configuration untouched.
4. Restart or reload the external client as required by that client so it launches the newly configured server.

The registration flow covers Claude Code, Antigravity CLI, Cursor and a generic MCP configuration path. OpenCode uses a separate top-level `mcp` format. Registration in the generic path does not mean every client reads that file. A configured status in Ink is not an end-to-end health check of an external client or its authentication.

## Manual Setup

Use the dialog's exact generated standard or OpenCode configuration, with its actual runtime, server path and grants. Open a folder first if the configuration is unavailable. Follow the target client's own configuration format; do not paste a standard JSON snippet into an incompatible format. Codex and other clients may require manual adaptation; automatic registration for them is not promised here.

Do not copy another machine's absolute paths. Configuration can contain local folder paths, so redact those before sharing diagnostics. This website neither connects clients nor changes their configuration.

## Verify With A Small Task

Ask the client to list its Ink tools and use `list_document_roots`, then search for a known phrase in the sample folder with `search_documents`. Read the matching file with `get_document` before trying a write. To verify writing, create a new test document at an unused path with `create_document`, then inspect the resulting Markdown in Ink. These are verification steps to perform, not a claim that your client has already been tested.

Keep Ink open for UI actions such as opening a document or observing refresh notifications. File-tool success and a visible UI update are separate checks. Prefer narrow tasks, inspect changes, and use Git history where appropriate.

## Reconnect Or Disconnect

To change the authorized folder, select the intended folder, explicitly reconnect, then restart the external client/server. Switching Ink's current folder alone does not change the grants of an already running server.

**Disconnect** removes Ink's entries from the third-party configuration files managed by setup. Remove separately maintained manual entries yourself. Already running processes may retain their startup configuration until stopped; disconnect is not a promise to revoke every live process instantly.

Read [tools and permissions](/docs/reference/mcp/) for access boundaries or [connection troubleshooting](/docs/troubleshooting/mcp-connection/) if the client cannot use the service. Return to [AI concepts](/docs/concepts/ai/) to compare external connections with the AI panel.
