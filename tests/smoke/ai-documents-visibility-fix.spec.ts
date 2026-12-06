import { test, expect } from '@playwright/test'
import { writeFileSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { WebSocketServer } from 'ws'
import {
  createFixtureDocumentRootCopy,
  openFixtureDocumentRoot,
  removeFixtureDocumentRootCopy,
} from '../helpers/fixtureDocumentRoot'

const NEW_DOCUMENT_FILENAME = 'ai-created-document.md'
const NEW_DOCUMENT_CONTENT = '# AI Created Document\n\nThis document was created by the AI agent.\n'

function broadcast(wss: WebSocketServer, action: string, documentPath: string) {
  const message = JSON.stringify({ type: 'ui_action', action, path: documentPath })
  for (const client of wss.clients) {
    if (client.readyState === 1) client.send(message)
  }
}

test.describe('AI-created document visibility', () => {
  let wss: WebSocketServer
  let documentRoot: string

  test.beforeEach(async () => {
    documentRoot = createFixtureDocumentRootCopy()
    wss = new WebSocketServer({ port: 9711, host: '127.0.0.1' })
    await new Promise<void>(resolve => wss.once('listening', resolve))
  })

  test.afterEach(async () => {
    for (const client of wss.clients) client.terminate()
    await new Promise<void>(resolve => wss.close(() => resolve()))
    removeFixtureDocumentRootCopy(documentRoot)
  })

  test('MCP file change refreshes the tree and opens the created document tab', async ({ page }) => {
    await openFixtureDocumentRoot(page, documentRoot, { expectedReadyTitle: 'alpha-project.md' })
    const tree = page.getByRole('tree')
    const file = tree.getByRole('button', { name: NEW_DOCUMENT_FILENAME, exact: true })
    await expect(tree).toBeVisible()
    await expect(file).toHaveCount(0)
    await expect.poll(() => wss.clients.size).toBeGreaterThan(0)

    const documentPath = path.join(documentRoot, NEW_DOCUMENT_FILENAME)
    writeFileSync(documentPath, NEW_DOCUMENT_CONTENT)
    broadcast(wss, 'document_files_changed', documentPath)
    await expect(file).toHaveCount(1)
    await expect(file).toBeVisible()

    broadcast(wss, 'open_document_tab', documentPath)
    await expect(page.getByRole('tab', { name: NEW_DOCUMENT_FILENAME, exact: true })).toHaveAttribute('aria-selected', 'true')
    await expect(page.locator('.bn-editor[contenteditable="true"]')).toContainText('This document was created by the AI agent.')
    expect(readFileSync(documentPath, 'utf8')).toBe(NEW_DOCUMENT_CONTENT)
  })
})
