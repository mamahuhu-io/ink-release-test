import path from 'node:path'
import { test, expect } from '@playwright/test'
import { openCommandPalette, findCommand } from './helpers'

test('AI guidance restore command recovers missing managed guidance', async ({ page }) => {
  const folder = path.resolve('demo-documents')
  await page.addInitScript((root: string) => {
    localStorage.clear()
    localStorage.setItem('ink:ai-agents-onboarding-dismissed', '1')
    localStorage.setItem('ink:claude-code-onboarding-dismissed', '1')
    Object.defineProperty(window, 'prompt', {
      configurable: true,
      value: () => root,
    })

    let ref: Record<string, unknown> | null = null
    let guidanceStatus = {
      agents_state: 'missing',
      claude_state: 'managed',
      gemini_state: 'managed',
      can_restore: true,
    }

    Object.defineProperty(window, '__mockHandlers', {
      configurable: true,
      set(value) {
        ref = value as Record<string, unknown>

        const originalGetSettings = ref.get_settings as () => Record<string, unknown>
        ref.get_settings = () => ({
          ...originalGetSettings(),
          default_ai_agent: 'codex',
          ai_enabled: true,
          ui_language: 'en',
          telemetry_consent: false,
        })

        ref.check_document_root_exists = (args: { path: string }) => args.path === root
        ref.get_ai_agents_status = () => ({
          claude_code: { installed: false, version: null },
          codex: { installed: true, version: '1.2.3' },
          copilot: { installed: false, version: null },
          opencode: { installed: false, version: null },
          pi: { installed: false, version: null },
          antigravity: { installed: false, version: null },
          kiro: { installed: false, version: null },
          hermes: { installed: false, version: null },
        })
        ref.get_ai_guidance_status = () => ({ ...guidanceStatus })
        ref.restore_ai_guidance = () => {
          guidanceStatus = {
            agents_state: 'managed',
            claude_state: 'managed',
            gemini_state: 'managed',
            can_restore: false,
          }
          return { ...guidanceStatus }
        }
      },
      get() {
        return ref
      },
    })
  }, folder)

  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('welcome-screen')).toBeVisible()
  await page.getByRole('button', { name: 'Open folder', exact: true }).click()
  await expect(page.getByTestId('status-folder-trigger')).toHaveText('demo-documents')
  await expect(page.getByRole('button', { name: '24q4.md', exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Open the AI panel', exact: true }).click()
  const workspace = page.getByTestId('ai-workspace')
  const guidanceWarning = workspace.getByText(/Ink guidance missing or broken/)
  await expect(guidanceWarning).toBeVisible()
  await expect(workspace.getByRole('button', { name: 'Restore', exact: true })).toBeVisible()

  await openCommandPalette(page)
  expect(await findCommand(page, 'Restore Ink AI Guidance')).toBe(true)
  await page.keyboard.press('Enter')

  await expect(page.getByText('Ink AI guidance restored')).toBeVisible()

  await expect(guidanceWarning).toHaveCount(0)
  await expect(workspace.getByRole('button', { name: 'Restore', exact: true })).toHaveCount(0)

  await openCommandPalette(page)
  expect(await findCommand(page, 'Restore Ink AI Guidance')).toBe(false)
})
