import { addScreens, expect, test } from './fixtures'

test('app loads with the empty stage and editor chrome', async ({ page }) => {
  await page.goto('/app')
  await expect(page.getByRole('button', { name: /Add screenshots or videos/ })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Frame' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Redo' })).toBeDisabled()
})

test('adding a screenshot renders it on the stage', async ({ page }) => {
  await page.goto('/app')
  await addScreens(page)
  await expect(page.getByRole('button', { name: /Add screenshots or videos/ })).toBeHidden()
  await expect(page.getByRole('group', { name: 'Screens' }).getByRole('button', { name: 'Screen 1' })).toBeVisible()
  await expect(page.locator('.stage img').first()).toBeVisible()
})

test('every inspector tab opens without errors', async ({ page }) => {
  await page.goto('/app')
  await addScreens(page)
  for (const name of ['Background', 'Text', 'Extras', 'Frame']) {
    await page.getByRole('tab', { name }).click()
    await expect(page.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('tabpanel')).toBeVisible()
  }
})
