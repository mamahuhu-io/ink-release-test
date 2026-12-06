import assert from 'node:assert/strict'
import test from 'node:test'

import { buildAgentInstructions, buildIndex, normalizeDocPath, sectionForFile } from './build-agent-docs.mjs'

test('normalizes Windows doc paths before section grouping', () => {
  const docPath = normalizeDocPath('concepts\\ai.md')

  assert.equal(docPath, 'concepts/ai.md')
  assert.equal(sectionForFile(docPath), 'concepts')
})

test('bundled instructions describe documents and preserve user guidance', () => {
  const instructions = buildAgentInstructions()
  assert.match(instructions, /local document editor/)
  assert.match(instructions, /Do not overwrite.*AGENTS\.md/)
  assert.match(instructions, /context does not grant/)
  assert.doesNotMatch(instructions, /Portent|knowledge base|active vault|type definitions/i)
})

test('the index links current document guides without template recommendations', () => {
  const index = buildIndex([{
    title: 'Files And Folders', section: 'concepts', path: 'concepts/files-and-folders.md',
  }])
  assert.match(index, /pages\/concepts\/files-and-folders\.md/)
  assert.doesNotMatch(index, /Portent|templates\/portent|Inbox|knowledge base/i)
})
