# MCP Tools And Permissions

## Current Tool Inventory

Ink's current server exposes these tools. Names and parameters can evolve with the application; inspect the tools offered by your installed server rather than relying on an old client cache.

| Tool | Purpose and boundary |
| --- | --- |
| `search_documents` | Search titles/content within read grants; returns matching paths and snippets. |
| `get_document_context` | Inspect authorized context, document counts and in-scope directory guidance. |
| `list_document_roots` | List the canonical file/directory read grants captured for this session. |
| `get_document` | Read document content/frontmatter and its modification time. |
| `create_document` | Create a Markdown document within writable grants without overwriting an existing file. |
| `update_document` | Replace an existing document's full content; supports an optional modification-time guard. |
| `append_to_document` | Append content to an existing document. |
| `register_folder` | Add an already authorized folder to recent locations; does not expand grants. |
| `clone_repository` | Clone into an authorized writable destination that does not already exist; requires Git/network access as applicable. |
| `open_document` | Request that Ink opens an authorized document in a tab. |
| `highlight_editor` | Request a temporary highlight in a supported Ink UI area. |
| `refresh_documents` | Request a document refresh in Ink. |

The last three are UI requests; a functioning desktop bridge is needed to observe their effect. Write operations also emit file-change notifications, and creation requests opening the new document. Successful disk operations do not by themselves prove UI delivery.

## Read And Write Grants

Each server captures canonical read/write grants at startup. A writable root must be inside a readable root. Read-only grants permit reads but not document writes. The normal connection dialog generates directory read/write grants; it is not a read-only toggle UI.

The generated configuration uses `INK_ALLOWED_ROOTS` for explicit read paths, `INK_WRITABLE_ROOTS` for write paths, and `INK_DOCUMENT_ROOT_PATH` for context. Context alone grants no access. Exact-file grants do not include siblings or parent instructions. Recent-folder records, registering an already authorized folder and selecting another folder do not expand a running server's grants. Configure the intended scope and restart the external server when it changes.

These checks constrain Ink MCP tools, not an external client's independent filesystem tools, shell, provider policies or operating-system permissions. A narrow MCP grant is not a sandbox for the whole AI process. External model providers may receive content used in tool-assisted conversations.

## Safer Document Updates

Read with `get_document` before replacing content. Its `mtimeMs` can be passed as `expectedMtime` to `update_document`; a changed file then causes the update to fail rather than silently overwrite the newer version. The guard is optional, not an automatic lock or merge system.

An update replaces the complete supplied content, including frontmatter and body. Preserve content you intend to keep. Use `append_to_document` when a task only adds an entry, and `create_document` for new files. No deletion, arbitrary shell execution, Git commit or Git push tool is exposed by this inventory. Cloning is a separate, network-capable operation.

## Runtime And UI Scope

This integration runs as a local desktop MCP subprocess. Stdio carries client tool calls; the desktop bridge carries UI notifications. It is not a public web API or a mobile Node service. Keep Ink open and its document interface available for UI-linked workflows.

The setup dialog generates installation-specific runtime/server paths and client configuration. Standard `mcpServers` JSON and OpenCode's top-level `mcp` format differ. Use [the connection guide](/docs/guides/connect-external-ai/) rather than copying machine-specific paths from another device. For failures, see [MCP troubleshooting](/docs/troubleshooting/mcp-connection/).
