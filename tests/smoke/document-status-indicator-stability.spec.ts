import { expect, test } from '@playwright/test'
import { createPlainDocument, openDocumentFixture, readDocumentSource, removeFixtureDocumentRootCopy } from '../helpers/currentDocumentFlows'

let directory: string
test.afterEach(() => { if (directory) removeFixtureDocumentRootCopy(directory) })

test('the current tab dirty marker remains mounted through typing and autosave', async ({ page, request }) => {
  directory = await openDocumentFixture(page)
  const filename = await createPlainDocument(page)
  const selector = '.document-tabs__label[aria-selected="true"] .document-tabs__dirty'
  await expect(page.locator(selector)).toBeAttached()
  await page.evaluate((selector) => {
    const samples: Array<{ mounted: boolean; dirty: boolean; pulsing: boolean }> = []
    const timer = window.setInterval(() => {
      const marker = document.querySelector(selector)
      samples.push({ mounted: Boolean(marker), dirty: marker?.getAttribute('data-dirty') === 'true', pulsing: marker?.className.includes('pulse') ?? false })
    }, 50)
    Reflect.set(window, '__inkTabStatusProbe', { samples, timer })
  }, selector)
  await page.keyboard.type('Current document tab status remains stable while typing.', { delay: 25 })
  await expect.poll(() => readDocumentSource(request, directory, filename)).toContain('Current document tab status remains stable while typing.')
  await expect(page.locator(selector)).toHaveAttribute('data-dirty', 'false')
  const samples = await page.evaluate(() => {
    const probe = Reflect.get(window, '__inkTabStatusProbe') as { samples: Array<{ mounted: boolean; dirty: boolean; pulsing: boolean }>; timer: number }
    window.clearInterval(probe.timer)
    return probe.samples
  })
  expect(samples.some(sample => sample.dirty)).toBe(true)
  expect(samples.every(sample => sample.mounted && !sample.pulsing)).toBe(true)
})
