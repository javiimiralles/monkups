import { test as base, expect, type Page } from '@playwright/test'

/** Renders a solid-colour PNG in the page so specs need no binary fixtures. */
export async function makePng(page: Page, color = '#3366ff', width = 390, height = 844): Promise<Buffer> {
  const dataUrl = await page.evaluate(
    ([c, w, h]) => {
      const canvas = document.createElement('canvas')
      canvas.width = w as number
      canvas.height = h as number
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = c as string
      ctx.fillRect(0, 0, w as number, h as number)
      return canvas.toDataURL('image/png')
    },
    [color, width, height] as const,
  )
  return Buffer.from(dataUrl.split(',')[1], 'base64')
}

/** Adds screenshots through the empty-state / "Add screens" file input on the stage. */
export async function addScreens(page: Page, colors: string[] = ['#3366ff']) {
  const files = await Promise.all(
    colors.map(async (c, i) => ({ name: `screen-${i + 1}.png`, mimeType: 'image/png', buffer: await makePng(page, c) })),
  )
  await page.locator('.stage-area input[type="file"]').setInputFiles(files)
}

/** Fails the test on any uncaught page error or console.error. */
export const test = base.extend<{ errors: string[] }>({
  errors: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
      page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`))
      await use(errors)
      expect(errors, 'unexpected browser errors').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }
