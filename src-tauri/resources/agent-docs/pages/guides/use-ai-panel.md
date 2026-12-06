# Use The AI

Source: guides/use-ai-panel.md
URL: /guides/use-ai-panel

# Use The AI

Open AI through **View** or `Cmd/Ctrl+Shift+L`. The workspace supports conversations alongside your documents, with docking and separate-window controls where available. Use its prompt composer to send a request.

## Choose A Target

Open Settings and choose the default AI target:

- **Coding agent** for tool-backed document editing through Claude Code, Codex, GitHub Copilot, OpenCode, Pi, Antigravity CLI, Kiro, or Hermes Agent.
- **Local model** for Ollama or LM Studio chat over document context.
- **API model** for OpenAI, Anthropic, Gemini, OpenRouter, or an OpenAI-compatible endpoint.

If a coding agent is missing, install it and reopen Ink or switch to another target.

## Choose An Agent Model

Some coding agents expose a model picker in the AI panel. Choose **Agent default** to let the CLI decide, or select one of the models reported by the installed agent.

Ink remembers the choice separately for each agent. If an agent removes a previously selected model, Ink falls back to **Agent default** instead of sending an obsolete model ID.

## Permission Mode

Coding agents offer permission modes:

- **Safe** uses the restrictions supported by the selected agent.
- **Power User** can allow shell commands for agents that support them.

Direct model targets always stay in chat mode. They can use document context, but they cannot edit files through tools.

## Good Requests

- "Find documents relevant to this draft."
- "Summarize what changed in this document."
- "Draft a summary from these documents."
- "Update this checklist based on the current project status."

## Review Changes

AI edits are file edits. Review them with Ink's diff and Git history before committing.

Use the stop control when a request is no longer useful or an agent is taking the wrong direction. Stopping ends the active stream without changing the target for your next request.