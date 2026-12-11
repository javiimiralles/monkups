import type { Page } from '@playwright/test'
import { addScreens, expect, test } from './fixtures'

// Software-rendered Chromium makes these flows slow, more so with parallel workers.
test.describe.configure({ timeout: 120_000 })

const screensGroup = (page: Page) => page.getByRole('group', { name: 'Screens' })
const thumbs = (page: Page) => screensGroup(page).getByRole('button', { name: /^Screen \d+$/ })
const undoBtn = (page: Page) => page.getByRole('group', { name: 'History' }).getByRole('button', { name: 'Undo' })
const redoBtn = (page: Page) => page.getByRole('group', { name: 'History' }).getByRole('button', { name: 'Redo' })
const library = (page: Page) => page.getByRole('dialog', { name: 'Library' })

const inspector = (page: Page) => page.getByRole('complementary', { name: 'Design settings' })
/** A device family button in the Frame tab; the pressed one is the current device. */
const deviceBtn = (page: Page, name: string) => inspector(page).getByRole('button', { name, exact: true })

/** Switches the device to iPhone, a visible persisted setting, and waits for it to apply. */
async function pickIphone(page: Page) {
  await deviceBtn(page, 'iPhone').click()
  await expect(deviceBtn(page, 'iPhone')).toHaveAttribute('aria-pressed', 'true')
}

/** Device id of the first screen in the autosaved draft, or null when no draft is stored. */
const storedDraftDevice = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<string | null>((resolve) => {
        const open = indexedDB.open('monkups-draft')
        open.onerror = () => resolve(null)
        open.onsuccess = () => {
          const conn = open.result
          if (!conn.objectStoreNames.contains('drafts')) return resolve(null)
          const get = conn.transaction('drafts').objectStore('drafts').get('active')
          get.onsuccess = () => resolve(get.result?.record?.settings?.screens?.[0]?.deviceId?.split('-')[0] ?? null)
          get.onerror = () => resolve(null)
        }
      }),
  )

/** Reads the data URL of the image shown in each screen thumbnail, in order. */
const thumbSources = (page: Page) =>
  thumbs(page).evaluateAll((bs) => bs.map((b) => b.querySelector('img')?.getAttribute('src') ?? ''))

test('draft autosave restores screens and settings after a reload', async ({ page }) => {
  await page.goto('/app')
  await addScreens(page)
  await expect(thumbs(page)).toHaveCount(1)
  await pickIphone(page)

  // Autosave is debounced (AUTOSAVE_DELAY_MS) and the write is async; sync on the stored draft before reloading.
  await expect.poll(() => storedDraftDevice(page), { timeout: 15_000 }).toBe('iphone')
  await page.reload()

  await expect(page.getByText('Draft restored')).toBeVisible()
  await expect(thumbs(page)).toHaveCount(1)
  await expect(thumbs(page).first().locator('img')).toBeVisible()
  await expect(deviceBtn(page, 'iPhone')).toHaveAttribute('aria-pressed', 'true')
})

test('undo and redo work from the buttons and the keyboard', async ({ page }) => {
  await page.goto('/app')
  await expect(undoBtn(page)).toBeDisabled()
  await expect(redoBtn(page)).toBeDisabled()

  await addScreens(page)
  const iphone = deviceBtn(page, 'iPhone')
  const screenshot = deviceBtn(page, 'Screenshot')
  await expect(screenshot).toHaveAttribute('aria-pressed', 'true')
  await pickIphone(page)
  await expect(undoBtn(page)).toBeEnabled()
  await expect(redoBtn(page)).toBeDisabled()

  await undoBtn(page).click()
  await expect(screenshot).toHaveAttribute('aria-pressed', 'true')
  await expect(redoBtn(page)).toBeEnabled()
  await redoBtn(page).click()
  await expect(iphone).toHaveAttribute('aria-pressed', 'true')
  await expect(redoBtn(page)).toBeDisabled()

  // Move focus off the inspector buttons so the shortcut reaches the window handler.
  await page.locator('body').click({ position: { x: 1, y: 1 } })
  await page.keyboard.press('Control+z')
  await expect(screenshot).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Control+Shift+z')
  await expect(iphone).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Control+z')
  await expect(screenshot).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Control+y')
  await expect(iphone).toHaveAttribute('aria-pressed', 'true')
})

test('screens can be added, reordered and removed', async ({ page }) => {
  await page.goto('/app')
  await addScreens(page, ['#ff0000', '#00ff00'])
  await expect(thumbs(page)).toHaveCount(2)
  await expect(thumbs(page)).toHaveText(['', ''])
  const [red, green] = await thumbSources(page)
  expect(red).not.toBe(green)

  await thumbs(page).nth(0).click()
  await expect(page.getByRole('button', { name: 'Move left' })).toBeDisabled()
  await page.getByRole('button', { name: 'Move right' }).click()
  expect(await thumbSources(page)).toEqual([green, red])
  await expect(thumbs(page).nth(1)).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: 'Move left' }).click()
  expect(await thumbSources(page)).toEqual([red, green])

  await thumbs(page).nth(1).click()
  await page.getByRole('button', { name: 'Remove' }).click()
  await expect(thumbs(page)).toHaveCount(1)
  expect(await thumbSources(page)).toEqual([red])
  await expect(screensGroup(page).getByRole('button', { name: 'Screen 2' })).toHaveCount(0)
})

test('a saved project appears in the library and loads back after New', async ({ page }) => {
  page.on('dialog', (d) => d.accept())
  await page.goto('/app')
  await addScreens(page)
  await pickIphone(page)

  await page.getByRole('button', { name: 'Projects' }).click()
  await library(page).getByLabel('Project name').fill('E2E Project')
  await library(page).getByRole('button', { name: 'Save project' }).click()
  // The thumbnail capture takes ~10 s under headless software rendering.
  await expect(library(page).getByText('Saved “E2E Project”')).toBeVisible({ timeout: 60_000 })
  await expect(library(page).locator('.card-title', { hasText: 'E2E Project' })).toBeVisible()
  await library(page).getByRole('button', { name: 'Close' }).click()
  await expect(page.locator('.topbar .project')).toHaveText('E2E Project')

  await page.getByRole('button', { name: 'New' }).click()
  await expect(page.getByRole('button', { name: /Add screenshots or videos/ })).toBeVisible()
  await expect(page.locator('.topbar .project')).toHaveCount(0)

  await page.getByRole('button', { name: 'Projects' }).click()
  const card = library(page).locator('.card', { hasText: 'E2E Project' })
  await card.getByRole('button', { name: 'Actions for E2E Project' }).click()
  await card.locator('.project-menu-item', { hasText: 'Open' }).click()
  await expect(library(page)).toBeHidden()
  await expect(page.locator('.topbar .project')).toHaveText('E2E Project')
  await expect(thumbs(page)).toHaveCount(1)
  await expect(thumbs(page).first().locator('img')).toBeVisible()
  await expect(deviceBtn(page, 'iPhone')).toHaveAttribute('aria-pressed', 'true')
})

test('built-in templates apply, and custom templates can be saved and deleted', async ({ page }) => {
  page.on('dialog', (d) => d.accept())
  await page.goto('/app')
  await addScreens(page)
  await expect(deviceBtn(page, 'Screenshot')).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: 'Templates' }).click()
  await library(page).getByRole('region', { name: 'Built-in templates' }).getByRole('button', { name: /Dark Browser/ }).click()
  await expect(library(page)).toBeHidden()
  await expect(deviceBtn(page, 'Browser')).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: 'Templates' }).click()
  await library(page).getByLabel('Template name').fill('E2E Template')
  await library(page).getByRole('button', { name: 'Save current as template' }).click()
  await expect(library(page).getByRole('status')).toHaveText('Saved “E2E Template”')
  const mine = library(page).getByRole('region', { name: 'My templates' })
  await expect(mine.getByText('E2E Template')).toBeVisible()

  await mine.getByRole('button', { name: 'Delete' }).click()
  await expect(library(page).getByRole('status')).toHaveText('Deleted “E2E Template”')
  await expect(library(page).getByRole('region', { name: 'My templates' })).toHaveCount(0)
})

test('brand kits can be created and applied', async ({ page }) => {
  await page.goto('/app')
  await addScreens(page)
  await page.getByRole('button', { name: 'Brand Kits' }).click()
  await expect(library(page).getByText(/No brand kits yet/)).toBeVisible()

  await library(page).getByLabel('Kit name').fill('E2E Kit')
  await library(page).getByLabel('Watermark text').fill('e2e.test')
  await library(page).getByRole('button', { name: 'Save brand kit' }).click()
  const card = library(page).locator('.card', { hasText: 'E2E Kit' })
  await expect(card).toBeVisible()
  await expect(card.getByText('Watermark')).toBeVisible()

  await card.getByRole('button', { name: 'Apply' }).click()
  await expect(library(page)).toBeHidden()
  await page.getByRole('tab', { name: 'Extras' }).click()
  await expect(page.getByRole('tabpanel').getByLabel('Watermark text')).toHaveValue('e2e.test')
})

test('New asks before discarding unsaved work', async ({ page }) => {
  await page.goto('/app')
  await addScreens(page)
  await expect(thumbs(page)).toHaveCount(1)

  const messages: string[] = []
  page.once('dialog', (d) => {
    messages.push(d.message())
    void d.dismiss()
  })
  await page.getByRole('button', { name: 'New' }).click()
  await expect.poll(() => messages.length).toBe(1)
  expect(messages[0]).toContain('Discard the current design?')
  await expect(thumbs(page).first().locator('img')).toBeVisible()

  page.once('dialog', (d) => void d.accept())
  await page.getByRole('button', { name: 'New' }).click()
  await expect(page.getByRole('button', { name: /Add screenshots or videos/ })).toBeVisible()
  await expect(thumbs(page).first().locator('img')).toHaveCount(0)
})
