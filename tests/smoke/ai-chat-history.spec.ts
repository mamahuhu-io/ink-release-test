import { test, expect, type Page } from '@playwright/test'
import { sendShortcut } from './helpers'
import { createFixtureDocumentRootCopy, openFixtureDocumentRoot, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'

let documentRoot: string

function visibleAgentInput(page: Page) {
  return page.locator('[data-testid="agent-input"]:visible')
}

function visibleAgentSend(page: Page) {
  return page.locator('[data-testid="agent-send"]:visible')
}

function visibleAiMessages(page: Page) {
  return page.locator('[data-testid="ai-message"]:visible')
}

test.describe('AI chat conversation history', () => {
  test.beforeEach(async ({ page }) => {
    documentRoot = createFixtureDocumentRootCopy()
    await openFixtureDocumentRoot(page, documentRoot, { installedAiAgents: ['claude_code'] })
    await page.getByRole('button', { name: 'alpha-project.md', exact: true }).click()
    await expect(page.locator('.bn-editor')).toBeVisible()

    // Open AI Chat with the current keyboard shortcut.
    await sendShortcut(page, 'L', ['Meta', 'Shift'])
    await expect(page.getByTestId('ai-panel')).toBeVisible({ timeout: 3000 })
  })

  test.afterEach(() => removeFixtureDocumentRootCopy(documentRoot))

  test('first message renders a mocked AI response', async ({ page }) => {
    // Find the input and send a message
    const input = visibleAgentInput(page)
    await input.fill('Hello')
    await visibleAgentSend(page).click()

    // Wait for mock response to appear
    const response = visibleAiMessages(page).last()
    await expect(response).toBeVisible({ timeout: 5000 })

    await expect(response).toContainText('[mock-claude code]')
    await expect(response).toContainText('You said: "Hello"')
  })

  test('second message appends to the current visible conversation', async ({ page }) => {
    // Send first message
    const input = visibleAgentInput(page)
    await input.fill('What is 2+2?')
    await visibleAgentSend(page).click()

    // Wait for first response to appear
    const firstResponse = visibleAiMessages(page).last()
    await expect(firstResponse).toContainText('[mock-claude code]', { timeout: 5000 })
    await expect(firstResponse).toContainText('[mock-claude code]')

    // Send second message
    await input.fill('What was my previous question?')
    await visibleAgentSend(page).click()

    const messages = visibleAiMessages(page)
    await expect(messages).toHaveCount(2)
    await expect(messages.first()).toContainText('What is 2+2?')
    const secondResponse = page.getByTestId('ai-message').last()
    await expect(secondResponse).toContainText('What was my previous question?', { timeout: 5000 })
  })

  test('history resets after clearing conversation', async ({ page }) => {
    // Send first message
    const input = visibleAgentInput(page)
    await input.fill('Hello')
    await visibleAgentSend(page).click()

    // Wait for response
    const firstResponse = visibleAiMessages(page).last()
    await expect(firstResponse).toBeVisible({ timeout: 5000 })

    // Clear conversation (click the + button)
    await page.getByRole('button', { name: 'New chat', exact: true }).click()

    // Messages should be cleared
    await expect(visibleAiMessages(page)).toHaveCount(0)

    // Send new message — should have no history
    await visibleAgentInput(page).fill('Fresh start')
    await visibleAgentSend(page).click()

    const freshResponse = visibleAiMessages(page).last()
    await expect(freshResponse).toBeVisible({ timeout: 5000 })
    await expect(freshResponse).toContainText('[mock-claude code]')
    await expect(freshResponse).toContainText('You said: "Fresh start"')
  })

  test('closing and reopening restores the titled chat and remains usable', async ({ page }) => {
    const input = visibleAgentInput(page)
    await input.fill('Keep this thread alive')
    await visibleAgentSend(page).click()

    const firstResponse = visibleAiMessages(page).last()
    await expect(firstResponse).toContainText('[mock-claude code]', { timeout: 5000 })

    await page.getByTitle('Close AI workspace').click()
    await expect(page.getByTestId('ai-workspace')).toHaveCount(0)

    await sendShortcut(page, 'L', ['Meta', 'Shift'])
    const panel = page.getByTestId('ai-panel')
    await expect(panel).toBeVisible({ timeout: 3_000 })
    await expect(page.getByRole('button', { name: 'Keep thread alive', exact: true })).toBeVisible()
    await expect(visibleAiMessages(page)).toHaveCount(1)
    await expect(visibleAiMessages(page).last()).toContainText('Keep this thread alive')

    const newChat = page.getByRole('button', { name: 'New chat', exact: true })
    await newChat.focus()
    await expect(newChat).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(visibleAiMessages(page)).toHaveCount(0)
  })
})
