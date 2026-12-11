import { expect, test } from './fixtures'

test('landing page at / renders static SEO content, metadata, JSON-LD, and internal links', async ({ page }) => {
  const response = await page.request.get('/')
  expect(response.status()).toBe(200)
  const rawHtml = await response.text()
  expect(rawHtml).toContain('<h1')
  expect(rawHtml).toContain('application/ld+json')
  expect(rawHtml).toContain('rel="canonical"')
  expect(rawHtml).toContain('og:image')

  await page.goto('/')
  await expect(page).toHaveTitle(/Monkups/)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  const wordCount = await page.evaluate(() => document.body.innerText.trim().split(/\s+/).length)
  expect(wordCount).toBeGreaterThan(300)

  await expect(page.getByRole('link', { name: 'Open editor' }).first()).toHaveAttribute('href', '/app')
  await expect(page.getByRole('link', { name: 'About' }).first()).toHaveAttribute('href', '/about')
  await expect(page.getByRole('link', { name: 'Privacy' }).first()).toHaveAttribute('href', '/privacy')

  const firstFaq = page.locator('#faq details').first()
  await firstFaq.locator('summary').click()
  await expect(firstFaq).toHaveAttribute('open', '')
})

test('/about and /privacy render unique titles, H1s, and links to /app', async ({ page }) => {
  await page.goto('/about')
  await expect(page).toHaveTitle(/About Monkups/)
  await expect(page.getByRole('heading', { level: 1, name: 'About Monkups' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Open editor' }).first()).toHaveAttribute('href', '/app')

  await page.goto('/privacy')
  await expect(page).toHaveTitle(/Privacy Policy/)
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy Policy' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Open editor' }).first()).toHaveAttribute('href', '/app')
})

test('robots.txt, sitemap.xml, and og-image.png are served', async ({ page }) => {
  const robots = await page.request.get('/robots.txt')
  expect(robots.status()).toBe(200)
  expect(await robots.text()).toContain('Sitemap: https://monkups.amplify.app/sitemap.xml')

  const sitemap = await page.request.get('/sitemap.xml')
  expect(sitemap.status()).toBe(200)
  const xml = await sitemap.text()
  expect(xml).toContain('https://monkups.amplify.app/')
  expect(xml).toContain('https://monkups.amplify.app/app')
  expect(xml).toContain('https://monkups.amplify.app/about')
  expect(xml).toContain('https://monkups.amplify.app/privacy')

  const og = await page.request.get('/og-image.png')
  expect(og.status()).toBe(200)
})

test('editor at /app has labeled inputs and no mobile clipping at 375px', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/app')
  await expect(page.getByRole('button', { name: /Add screenshots or videos/ })).toBeVisible()

  const unlabeledCount = await page.evaluate(() => {
    const inputs = [...document.querySelectorAll('input, select, textarea')]
    return inputs.filter((el) => {
      const id = el.getAttribute('id')
      const hasLabel =
        el.hasAttribute('aria-label') ||
        el.hasAttribute('aria-labelledby') ||
        Boolean(el.closest('label')) ||
        (id ? Boolean(document.querySelector(`label[for="${CSS.escape(id)}"]`)) : false)
      return !hasLabel
    }).length
  })
  expect(unlabeledCount).toBe(0)

  const layoutCheck = await page.evaluate(() => {
    const topnav = document.querySelector('.topnav')!
    const navRect = topnav.getBoundingClientRect()
    const navButtons = [...topnav.querySelectorAll('button')]
    const clippedButtons = navButtons.filter((b) => b.getBoundingClientRect().right > window.innerWidth + 1).length
    const empty = document.querySelector('.mat > .empty')!
    const emptyRect = empty.getBoundingClientRect()
    const hint = empty.querySelector('span:not(.empty-icon)')!
    const hintRect = hint.getBoundingClientRect()
    return {
      navFits: navRect.right <= window.innerWidth + 1,
      clippedButtons,
      hintFits: hintRect.left >= emptyRect.left - 1 && hintRect.right <= emptyRect.right + 1,
    }
  })
  expect(layoutCheck).toEqual({ navFits: true, clippedButtons: 0, hintFits: true })
})
