# AI

Source: concepts/ai.md
URL: /concepts/ai

# AI

Ink has two AI paths: coding agents that can use tools to inspect and edit local documents, and direct model targets that answer in chat mode from document context.

## Coding Agents

The AI panel can stream supported local CLI agents through Ink's normalized event layer. Current targets include:

- Claude Code
- Codex
- GitHub Copilot
- OpenCode
- Pi
- Antigravity CLI
- Kiro
- Hermes Agent

Ink detects agents installed on the machine. Each agent still owns its authentication, available tools, and runtime behavior.

Coding agents can run in:

- **Safe** mode, with the tool restrictions supported by the selected agent.
- **Power User** mode, which can allow local shell commands for agents that support shell access. The CLI and operating system determine their effective access.

## Agent Models

Agents that expose a reliable model catalog can show a model selector in the AI panel. Ink currently discovers Codex models and exposes Claude Code's documented aliases. Other agents continue to use their own default model.

Model preferences are stored per agent on the current device. Switching agents restores that agent's previous choice, and selecting **Agent default** lets the CLI decide.

## Direct Models

Direct model targets run in chat mode. They receive document context and conversation history, but they do not receive file-writing tools or shell access.

Supported provider shapes include:

- Local models through Ollama or LM Studio.
- Hosted providers such as OpenAI, Anthropic, Gemini, and OpenRouter.
- Custom OpenAI-compatible endpoints.

## External MCP Setup

Ink exposes an MCP server for external tools. The setup flow can write Ink's MCP entry into Claude Code, Antigravity CLI, Cursor, and a generic MCP config path, and it can also copy the exact JSON snippet for manual setup.

MCP setup is explicit. Closing the dialog leaves third-party config files untouched.

The MCP server exposes `search_documents`, `get_document`, `create_document`, `update_document` and `append_to_document` for authorized content. `update_document` accepts the optional `expectedMtime` returned by `get_document` to reject an update when the file has changed on disk. Updating and appending notify Ink to refresh the affected document.

Read grants and write grants are separate. Reading a file or selecting a folder as AI context does not grant write access. Recent-folder registration does not expand a running tool session's permissions. The modification-time guard checks disk changes; it is not a guarantee that an unsaved editor buffer can be overwritten safely.

## Why Git Matters For AI

AI-generated changes should be inspectable. Git gives you diffs, history, rollback, and a clear boundary between suggestions and committed work.