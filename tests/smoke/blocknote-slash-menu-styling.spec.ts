import { test, expect, type Locator, type Page } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRoot, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'
import { initializeFixtureDocuments } from '../helpers/fixtureDocumentInit'

let tempDocumentRoot: string

async function openAlphaProject(page: Page) {
  await openFixtureDocumentRoot(page, tempDocumentRoot)
  await page.getByRole('button', { name: 'alpha-project.md', exact: true }).click()
  await expect(page.locator('.bn-editor')).toBeVisible({ timeout: 10_000 })
}

async function openSlashMenu(page: Page) {
  await page.locator('.bn-editor').click()
  await page.keyboard.type('/')

  const menu = page.locator('.bn-suggestion-menu')
  await expect(menu).toBeVisible({ timeout: 5_000 })
  return menu
}

async function readMenuStyles(menu: Locator) {
  return menu.evaluate((node) => {
    const style = getComputedStyle(node)
    return {
      backgroundColor: style.backgroundColor,
      borderRadius: style.borderRadius,
      boxShadow: style.boxShadow,
      spacing: style.getPropertyValue('--mantine-spacing-sm').trim(),
      radius: style.getPropertyValue('--mantine-radius-default').trim(),
      shadow: style.getPropertyValue('--mantine-shadow-md').trim(),
    }
  })
}

function expectMenuChrome(styles: Awaited<ReturnType<typeof readMenuStyles>>) {
  expect(styles.backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
  expect(styles.borderRadius).not.toBe('0px')
  expect(styles.boxShadow).not.toBe('none')
  expect(styles.spacing).not.toBe('')
  expect(styles.radius).not.toBe('')
  expect(styles.shadow).not.toBe('')
}

async function readSlashMenuItemStyles(item: Locator) {
  return item.evaluate((node) => {
    const item = node as HTMLElement
    const leftSection = item.querySelector<HTMLElement>(
      '.bn-mt-suggestion-menu-item-section[data-position="left"]',
    )!
    const shortcut = item.querySelector<HTMLElement>('.mantine-Badge-root')!
    const shortcutLabel = item.querySelector<HTMLElement>('.mantine-Badge-label')!
    const subtitle = item.querySelector<HTMLElement>('.bn-mt-suggestion-menu-item-subtitle')!
    const regularIcon = item.querySelector<HTMLElement>('.ink-slash-menu-icon__regular')!
    const fillIcon = item.querySelector<HTMLElement>('.ink-slash-menu-icon__fill')!
    const probe = document.createElement('span')
    probe.style.color = getComputedStyle(document.documentElement)
      .getPropertyValue('--text-muted')
      .trim()
    document.body.appendChild(probe)
    const textMuted = getComputedStyle(probe).color
    probe.remove()

    return {
      fillOpacity: getComputedStyle(fillIcon).opacity,
      itemHeight: getComputedStyle(item).height,
      leftBackgroundColor: getComputedStyle(leftSection).backgroundColor,
      leftBorderRadius: getComputedStyle(leftSection).borderRadius,
      leftPadding: getComputedStyle(leftSection).padding,
      regularOpacity: getComputedStyle(regularIcon).opacity,
      shortcutBackgroundColor: getComputedStyle(shortcut).backgroundColor,
      shortcutBorderRadius: getComputedStyle(shortcut).borderRadius,
      shortcutColor: getComputedStyle(shortcutLabel).color,
      shortcutFontSize: getComputedStyle(shortcutLabel).fontSize,
      shortcutPadding: getComputedStyle(shortcut).padding,
      subtitleDisplay: getComputedStyle(subtitle).display,
      subtitleText: subtitle.textContent ?? '',
      textMuted,
    }
  })
}

function expectSimplifiedItemStyles(
  styles: Awaited<ReturnType<typeof readSlashMenuItemStyles>>,
) {
  expect(styles.itemHeight).toBe('34px')
  expect(styles.leftBackgroundColor).toBe('rgba(0, 0, 0, 0)')
  expect(styles.leftBorderRadius).toBe('0px')
  expect(styles.leftPadding).toBe('0px')
  expect(styles.shortcutBackgroundColor).toBe('rgba(0, 0, 0, 0)')
  expect(styles.shortcutBorderRadius).toBe('0px')
  expect(styles.shortcutColor).toBe(styles.textMuted)
  expect(styles.shortcutFontSize).toBe('10px')
  expect(styles.shortcutPadding).toBe('0px')
  expect(styles.subtitleDisplay).toBe('none')
  expect(styles.subtitleText).toBe('')
}

async function readSlashMenuIconOpacities(item: Locator) {
  return item.evaluate((node) => {
    const item = node as HTMLElement
    const regularIcon = item.querySelector<HTMLElement>('.ink-slash-menu-icon__regular')!
    const fillIcon = item.querySelector<HTMLElement>('.ink-slash-menu-icon__fill')!
    return {
      fillOpacity: getComputedStyle(fillIcon).opacity,
      regularOpacity: getComputedStyle(regularIcon).opacity,
    }
  })
}

test('a cold draft has editor focus and slash menu styles before the saved editor loads', async ({ page }) => {
  const savedEditor = Promise.withResolvers<void>()
  await page.route(/\/src\/components\/Editor\.tsx(?:\?|$)/u, async route => {
    await savedEditor.promise
    await route.continue()
  })
  await page.addInitScript(initializeFixtureDocuments, {
    dismissedKey: 'ink:claude-code-onboarding-dismissed',
    fixtureFolders: [],
    fixtureInstalledAiAgents: [],
    initialIsGitRepo: false,
    resolvedDocumentRootPath: '',
  })
  try {
    await page.goto('/')
    await page.getByRole('button', { name: 'New document', exact: true }).click()
    const editor = page.getByTestId(/^draft-editor-/u).locator('.bn-editor')
    await editor.click({ position: { x: 100, y: 30 } })
    await expect(editor).toBeFocused()
    await expect(editor).toHaveCSS('outline-style', 'none')
    await page.keyboard.type('/')
    const menu = page.locator('.bn-suggestion-menu')
    await expect(menu).toBeVisible()
    expectMenuChrome(await readMenuStyles(menu))
    expectSimplifiedItemStyles(await readSlashMenuItemStyles(menu.locator('.bn-suggestion-menu-item').nth(1)))
  } finally {
    savedEditor.resolve()
  }
})

test.describe('BlockNote slash menu styling', () => {
  test.beforeEach(() => {
    tempDocumentRoot = createFixtureDocumentRootCopy()
  })

  test.afterEach(() => {
    removeFixtureDocumentRootCopy(tempDocumentRoot)
  })

  test('slash menu keeps Mantine styling tokens in the editor', async ({ page }) => {
    await openAlphaProject(page)

    const menu = await openSlashMenu(page)
    expectMenuChrome(await readMenuStyles(menu))
    const secondItem = menu.locator('.bn-suggestion-menu-item').nth(1)
    await expect(secondItem.locator('.ink-slash-menu-icon')).toBeVisible()

    const itemStyles = await readSlashMenuItemStyles(secondItem)
    expectSimplifiedItemStyles(itemStyles)
    expect(itemStyles.regularOpacity).toBe('1')
    expect(itemStyles.fillOpacity).toBe('0')

    await secondItem.hover()
    expect(await readSlashMenuIconOpacities(secondItem)).toEqual({
      fillOpacity: '1',
      regularOpacity: '0',
    })
  })
})
