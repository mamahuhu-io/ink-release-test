import path from 'node:path'
import * as documents from './documents.js'

export async function readAgentInstructions(documentRootPath) {
  const instructionsPath = path.join(documentRootPath, 'AGENTS.md')
  try {
    return {
      path: instructionsPath,
      content: (await documents.getDocument(documentRootPath, instructionsPath)).content,
    }
  } catch (error) {
    if (error?.code === 'ENOENT') return null
    throw error
  }
}

export async function documentContextWithInstructions(documentRootPath) {
  return Object.assign(await documents.documentContext(documentRootPath), {
    agentInstructions: await readAgentInstructions(documentRootPath),
  })
}
