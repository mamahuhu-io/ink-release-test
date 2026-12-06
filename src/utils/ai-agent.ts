import type { AiAgentId } from '../lib/aiAgents'
import type { AiAgentPermissionMode } from '../lib/aiAgentPermissionMode'

/**
 * AI Agent utilities for app-managed CLI agent sessions.
 *
 * App-managed sessions use explicit document grants with Ink-specific
 * MCP tools (search_documents, get_document_context, get_document, open_document).
 * The frontend receives streaming events for text, tool calls, and completion.
 */

// --- Agent system prompt ---

interface AgentSystemPromptOptions {
  documentContext?: string
  agentDocsPath?: string
  permissionMode?: AiAgentPermissionMode
  agent?: AiAgentId
  allowedRoots?: readonly string[]
  writableRoots?: readonly string[]
}

function normalizePromptOptions(
  options?: string | AgentSystemPromptOptions,
): AgentSystemPromptOptions {
  return typeof options === 'string' ? { documentContext: options } : options ?? {}
}

function permissionModeInstructions(
  mode: AiAgentPermissionMode = 'safe',
  agent?: AiAgentId,
): string {
  if (mode === 'power_user') {
    if (agent === 'pi') {
      return `Power User mode is selected, but Pi currently uses the same conservative Ink MCP configuration in both modes. Do not promise shell execution unless the Pi CLI exposes it directly in this run.`
    }

    return `Power User mode is active. Local shell commands are available only where the selected CLI agent exposes and authorizes them. Keep commands scoped to the explicit document grants, avoid destructive commands unless explicitly requested, and do not expose document content unnecessarily.`
  }

  return `Safe mode is active. Do not use shell, terminal, Bash, Python/Node script execution, git, or command-line tools. If the user asks whether shell commands are available, say they are not available in Safe. Use file/search/edit tools and Ink MCP tools instead.`
}

function agentDocsInstructions(
  agentDocsPath: string | undefined,
  canUseShell: boolean,
): string {
  if (!agentDocsPath) {
    return `Read AGENTS.md only when that file is inside an explicit readable grant. An exact-file grant does not include parent-directory guidance.`
  }

  const searchInstruction = canUseShell
    ? `Start with ${agentDocsPath}/index.md, then use ripgrep over that folder for specific concepts.`
    : `Start with ${agentDocsPath}/index.md, then use the available file and search tools for specific concepts.`

  return `Read AGENTS.md only when that file is inside an explicit readable grant. An exact-file grant does not include parent-directory guidance.
For Ink product behavior, workflows, and user questions about how Ink works, search the bundled local docs at:
${agentDocsPath}

${searchInstruction} Prefer bundled docs over guesses for Ink behavior.

This edition is a document editor. Legacy knowledge-base documentation does not authorize creating types, relationships, Inbox state, templates, or metadata. Preserve the user's existing document conventions.`
}

function documentScopeInstructions(allowedRoots: readonly string[] = [], writableRoots: readonly string[] = []): string {
  return [
    'Document context and navigation do not grant tool access. Use only the explicit read/write scope below.',
    'Readable paths:',
    allowedRoots.length ? allowedRoots.map(path => `- ${path}`).join('\n') : '- None. Do not inspect files.',
    'Writable paths:',
    writableRoots.length ? writableRoots.map(path => `- ${path}`).join('\n') : '- None. Do not modify files.',
    'A file path grants only that file, not siblings or its parent directory. Read access does not imply write access.',
    'For ambiguous relative MCP paths, pass documentRootPath. That field is context only and cannot expand grants.',
  ].join('\n')
}

const AGENT_SYSTEM_PREAMBLE = `You are working inside Ink, a local-first Markdown document editor.

Documents are ordinary Markdown files organized in folders. YAML frontmatter is optional user content: preserve it verbatim and never inject application metadata, types, or relationships. Keep filenames independent from document headings.
Prefer file edit tools for document changes.
Use the provided MCP tools for: full-text search (search_documents), document context (get_document_context), parsed document reading (get_document), and opening documents in the UI (open_document).
Use create_document(path, content, documentRootPath?) for new Markdown documents when shell writes are unavailable.

When you create or edit a document, call open_document(path) so the user sees it in Ink.
Use standard Markdown links with relative file paths. Read the complete original source before editing; preserve untouched formatting and check for external changes before writing.
Be concise and helpful. When you've completed a task, briefly summarize what you did.`

export function buildAgentSystemPrompt(options?: string | AgentSystemPromptOptions): string {
  const { documentContext, agentDocsPath, permissionMode, agent, allowedRoots, writableRoots } = normalizePromptOptions(options)
  const canUseShell = permissionMode === 'power_user' && agent !== 'pi'
  const prompt = [
    AGENT_SYSTEM_PREAMBLE,
    documentScopeInstructions(allowedRoots, writableRoots),
    agentDocsInstructions(agentDocsPath, canUseShell),
    permissionModeInstructions(permissionMode, agent),
  ].join('\n\n')

  if (!documentContext) return prompt
  return `${prompt}\n\nDocument context:\n${documentContext}`
}
