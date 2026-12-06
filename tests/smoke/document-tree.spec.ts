import path from 'node:path'
import { test, expect } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'
import { triggerMenuCommand } from './testBridge'

let folder: string

test.beforeEach(async ({ page, request }) => {
  folder = createFixtureDocumentRootCopy()
  for (const [relativePath, content] of [
    ['root.md', '# Root\n\nRoot document.\n'],
    ['projects/overview.md', '# Overview\n\nProject overview.\n'],
    ['projects/specs/design.md', '# Design\n\nNested design document.\n'],
  ]) {
    const response = await request.post('/api/documents/save', { data: { path: path.join(folder, relativePath), content } })
    expect(response.ok()).toBe(true)
  }
  await openFixtureDocumentRootDesktopHarness(page, folder, { expectedReadyTitle: 'root.md', folders: [
    { path: 'projects', name: 'projects', children: [{ path: 'projects/specs', name: 'specs', children: [] }] },
    { path: 'empty', name: 'empty', children: [] },
  ] })
})

test.afterEach(() => removeFixtureDocumentRootCopy(folder))

test('@smoke nested document tree expands in place, searches, restores and saves', async ({ page, request }) => {
  const sidebar = page.locator('aside').filter({ has: page.getByRole('textbox', { name: 'Search files', exact: true }) })
  await expect(sidebar.getByRole('button', { name: 'design.md', exact: true })).toHaveCount(0)
  await sidebar.getByRole('button', { name: 'projects', exact: true }).click()
  await expect(sidebar.getByRole('button', { name: 'overview.md', exact: true })).toHaveCount(0)
  await sidebar.getByRole('button', { name: 'Expand projects', exact: true }).click()
  await sidebar.getByRole('button', { name: 'specs', exact: true }).dblclick()
  await sidebar.getByRole('button', { name: 'design.md', exact: true }).click()
  await expect(page.locator('.bn-editor[contenteditable="true"]')).toContainText('Nested design document.')
  await expect(sidebar.getByRole('button', { name: 'design.md', exact: true })).toHaveAttribute('aria-current', 'page')
  await sidebar.getByRole('button', { name: 'Collapse projects', exact: true }).click()
  const search = sidebar.getByRole('textbox', { name: 'Search files', exact: true })
  await search.fill('overview')
  await expect(sidebar.getByText('projects/overview.md', { exact: true })).toBeVisible()
  await sidebar.getByRole('button', { name: 'overview.md', exact: true }).click()
  await search.clear()
  await expect(sidebar.getByRole('button', { name: 'overview.md', exact: true })).toHaveAttribute('aria-current', 'page')
  const editor = page.locator('.bn-editor[contenteditable="true"]')
  await editor.click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.insertText(' Saved from unified tree.')
  await sidebar.getByRole('button', { name: 'root.md', exact: true }).click()
  await expect.poll(async () => {
    const response = await request.get('/api/documents/content', { params: { path: path.join(folder, 'projects/overview.md') } })
    return (await response.json()).content
  }).toContain('Saved from unified tree.')
})

test('@smoke keyboard navigation and quick open reveal a nested file', async ({ page }) => {
  const tree = page.getByRole('tree')
  const project = tree.getByRole('button', { name: 'projects', exact: true })
  await project.focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(tree.getByRole('button', { name: 'specs', exact: true })).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(project).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await triggerMenuCommand(page, 'file-quick-open')
  const palette = page.getByTestId('quick-open-palette')
  await palette.getByPlaceholder('Search files').fill('design')
  await palette.getByText('design.md', { exact: true }).click()
  await expect(tree.getByRole('button', { name: 'design.md', exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(tree.getByRole('button', { name: 'Collapse projects', exact: true })).toBeVisible()
  await expect(tree.getByRole('button', { name: 'Collapse specs', exact: true })).toBeVisible()
})

test('@smoke large folders stay virtualized and quick open scrolls to a distant document', async ({ page, request }) => {
  for (let batch = 0; batch < 6; batch += 1) {
    await Promise.all(Array.from({ length: 100 }, async (_, index) => {
      const filename = `file-${String(batch * 100 + index).padStart(4, '0')}.md`
      const response = await request.post('/api/documents/save', { data: { path: path.join(folder, 'large', filename), content: '# Large folder document\n' } })
      expect(response.ok()).toBe(true)
    }))
  }
  await page.reload()
  await page.getByRole('button', { name: 'Expand large', exact: true }).click()
  const tree = page.getByRole('tree')
  await expect(tree.getByRole('button', { name: 'file-0000.md', exact: true })).toBeVisible()
  expect(await tree.getByRole('treeitem').count()).toBeLessThan(200)
  await triggerMenuCommand(page, 'file-quick-open')
  const palette = page.getByTestId('quick-open-palette')
  await palette.getByPlaceholder('Search files').fill('file-0599')
  await palette.getByText('file-0599.md', { exact: true }).click()
  await expect(tree.getByRole('button', { name: 'file-0599.md', exact: true })).toBeVisible()
  await expect(tree.getByRole('button', { name: 'file-0599.md', exact: true })).toHaveAttribute('aria-current', 'page')
  expect(await tree.getByRole('treeitem').count()).toBeLessThan(200)
})
