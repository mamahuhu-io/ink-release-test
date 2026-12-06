import { describe, expect, it } from 'vitest'

import { buildAgentSystemPrompt } from './ai-agent'

// --- buildAgentSystemPrompt ---

describe('buildAgentSystemPrompt', () => {
  it('returns preamble when no document context', () => {
    const prompt = buildAgentSystemPrompt()
    expect(prompt).toContain('working inside Ink')
    expect(prompt).toContain('Document context and navigation do not grant tool access')
    expect(prompt).toContain('Read AGENTS.md only when')
    expect(prompt).toContain('Safe mode is active')
    expect(prompt).toContain('not available in Safe')
    expect(prompt).not.toContain('full shell access')
    expect(prompt).not.toContain('Document context:\n')
  })

  it('appends document context when provided', () => {
    const prompt = buildAgentSystemPrompt('Recent notes: foo, bar')
    expect(prompt).toContain('working inside Ink')
    expect(prompt).toContain('Document context:')
    expect(prompt).toContain('Recent notes: foo, bar')
  })

  it('points safe-mode agents to bundled Ink docs without shell commands', () => {
    const prompt = buildAgentSystemPrompt({ agentDocsPath: '/app/agent-docs' })

    expect(prompt).toContain('/app/agent-docs/index.md')
    expect(prompt).not.toContain("Portent as Ink's default best-practice model")
    expect(prompt).not.toContain('ripgrep')
    expect(prompt).toContain('Prefer bundled docs over guesses')
  })

  it('keeps ripgrep guidance for bundled docs in shell-capable power user mode', () => {
    const prompt = buildAgentSystemPrompt({
      agent: 'codex',
      agentDocsPath: '/app/agent-docs',
      permissionMode: 'power_user',
    })

    expect(prompt).toContain('ripgrep')
    expect(prompt).toContain('Power User mode is active')
  })

  it('allows shell commands in power user mode where supported', () => {
    const prompt = buildAgentSystemPrompt({ agent: 'codex', permissionMode: 'power_user' })
    expect(prompt).toContain('Power User mode is active')
    expect(prompt).toContain('Local shell commands are available')
    expect(prompt).not.toContain('not available in Safe')
  })

  it('does not promise shell execution for Pi power user mode', () => {
    const prompt = buildAgentSystemPrompt({ agent: 'pi', permissionMode: 'power_user' })
    expect(prompt).toContain('Pi currently uses the same conservative Ink MCP configuration')
    expect(prompt).not.toContain('Local shell commands are available')
  })

  it('instructs AI to use standard Markdown links', () => {
    const prompt = buildAgentSystemPrompt()
    expect(prompt).toContain('standard Markdown links')
  })
  it('distinguishes exact-file reads from writes and never grants the parent', () => {
    const prompt = buildAgentSystemPrompt({ allowedRoots: ['/docs/read.md', '/docs/edit.md'], writableRoots: ['/docs/edit.md'] })
    expect(prompt).toContain('Readable paths:\n- /docs/read.md\n- /docs/edit.md')
    expect(prompt).toContain('Writable paths:\n- /docs/edit.md')
    expect(prompt).toContain('not siblings or its parent directory')
    expect(prompt).not.toContain('vault')
  })

  it('does not claim file access when only document context is supplied', () => {
    const prompt = buildAgentSystemPrompt({ documentContext: 'Selected /docs/read.md' })
    expect(prompt).toContain('None. Do not inspect files.')
    expect(prompt).toContain('None. Do not modify files.')
    expect(prompt).toContain('Selected /docs/read.md')
  })
})


it('uses document instructions while preserving explicit grants and user context', () => {
  const context = 'The title of my file is Note.'
  const prompt = buildAgentSystemPrompt({ documentContext: context, permissionMode: 'power_user', agent: 'codex', allowedRoots: ['/read'], writableRoots: ['/write'] })
  expect(prompt).toContain('Prefer file edit tools for document changes.')
  expect(prompt).toContain('parsed document reading (get_document)')
  expect(prompt).not.toMatch(/note changes|opening notes|Markdown notes|edit a note|expose note content/)
  expect(prompt).toContain('Readable paths:\n- /read')
  expect(prompt).toContain('Writable paths:\n- /write')
  expect(prompt).toContain('Read access does not imply write access.')
  expect(prompt).toContain(context)
})
