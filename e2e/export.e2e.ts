import { readFile } from 'node:fs/promises'
import type { Download, Page } from '@playwright/test'
import { addScreens, expect, test } from './fixtures'

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

/** Lists entry names from a ZIP's central directory (stored or deflated, no ZIP64). */
function zipEntryNames(zip: Buffer): string[] {
  const eocd = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  expect(eocd, 'ZIP end-of-central-directory record').toBeGreaterThanOrEqual(0)
  const count = zip.readUInt16LE(eocd + 10)
  let offset = zip.readUInt32LE(eocd + 16)
  const names: string[] = []
  for (let i = 0; i < count; i++) {
    expect(zip.readUInt32LE(offset), 'central directory header').toBe(0x02014b50)
    const nameLength = zip.readUInt16LE(offset + 28)
    const extraLength = zip.readUInt16LE(offset + 30)
    const commentLength = zip.readUInt16LE(offset + 32)
    names.push(zip.toString('utf8', offset + 46, offset + 46 + nameLength))
    offset += 46 + nameLength + extraLength + commentLength
  }
  return names
}

const pngSize = (png: Buffer) => ({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) })

async function downloadBytes(download: Download): Promise<Buffer> {
  const bytes = await readFile((await download.path())!)
  expect(bytes.length).toBeGreaterThan(0)
  return bytes
}

const exportGroup = (page: Page) => page.getByRole('group', { name: 'Export', exact: true })
const exportMenu = (page: Page) => page.getByRole('group', { name: 'Export options' })
const status = (page: Page) => page.locator('.wall-label .status')
/** Export jobs report their outcome only after rendering finishes. */
const expectJob = expect.configure({ timeout: 60_000 })

async function openExportMenu(page: Page) {
  await exportGroup(page).getByRole('button', { name: 'Export', exact: true }).click()
  await expect(exportMenu(page)).toBeVisible()
}

/** Clicks the popover's final Export button and returns the download it triggers. */
async function runExport(page: Page, label: string | RegExp) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    exportMenu(page).getByRole('button', { name: label }).click(),
  ])
  await expectJob(status(page)).toHaveText('Export done')
  return download
}

/** The wall label shows the output size as "W × H" for image formats. */
async function labelSize(page: Page) {
  const text = await page.locator('.wall-label').innerText()
  const [, w, h] = text.match(/(\d+) × (\d+)/)!
  return { width: Number(w), height: Number(h) }
}

test.beforeEach(async ({ page }) => {
  // Rendering the stage (SwiftShader WebGL) at export scale takes seconds per file, and much longer under load.
  test.setTimeout(180_000)
  await page.goto('/app')
  await addScreens(page)
  await expect(page.locator('.stage img').first()).toBeVisible()
})

test('Export PNG at the default scale downloads a PNG at the labelled size', async ({ page }) => {
  await openExportMenu(page)
  await expect(exportMenu(page).getByRole('group', { name: 'Format' }).getByRole('button', { name: 'PNG' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  const expected = await labelSize(page)
  const download = await runExport(page, /^Export PNG · \dx$/)
  expect(download.suggestedFilename()).toMatch(/^monkups-\d+\.png$/)
  const png = await downloadBytes(download)
  expect(png.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true)
  expect(pngSize(png)).toEqual(expected)
})

test('switching to JPEG at 1x relabels the button and downloads a .jpg', async ({ page }) => {
  await openExportMenu(page)
  const menu = exportMenu(page)
  await menu.getByRole('group', { name: 'Format' }).getByRole('button', { name: 'JPEG' }).click()
  await menu.getByRole('group', { name: 'Scale' }).getByRole('button', { name: '1x' }).click()
  await expect(menu.getByRole('button', { name: 'Export JPEG · 1x' })).toBeVisible()
  const jpegDownload = await runExport(page, 'Export JPEG · 1x')
  expect(jpegDownload.suggestedFilename()).toMatch(/\.jpg$/)
  const jpeg = await downloadBytes(jpegDownload)
  expect([...jpeg.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff])
})

test('switching to WebP downloads a .webp', async ({ page }) => {
  await openExportMenu(page)
  const menu = exportMenu(page)
  await menu.getByRole('group', { name: 'Format' }).getByRole('button', { name: 'WebP' }).click()
  await menu.getByRole('group', { name: 'Scale' }).getByRole('button', { name: '1x' }).click()
  const webpDownload = await runExport(page, 'Export WEBP · 1x')
  expect(webpDownload.suggestedFilename()).toMatch(/\.webp$/)
  const webp = await downloadBytes(webpDownload)
  expect(webp.toString('ascii', 0, 4)).toBe('RIFF')
  expect(webp.toString('ascii', 8, 12)).toBe('WEBP')
})

// App bug (src/App.tsx, final Export button in #export-menu): its onClick sets `busy`, React re-renders the
// button as disabled during the click, so the browser skips the popovertargetaction="hide" activation and the
// menu stays open over the stage during and after the export.
test('the final Export button closes the export menu', async ({ page }) => {
  await openExportMenu(page)
  await runExport(page, /^Export PNG/)
  await expect(exportMenu(page)).toBeHidden()
})

test('video formats are disabled without a video or animation', async ({ page }) => {
  await openExportMenu(page)
  const formats = exportMenu(page).getByRole('group', { name: 'Format' })
  for (const name of ['MP4', 'WebM', 'GIF']) await expect(formats.getByRole('button', { name })).toBeDisabled()
  for (const name of ['PNG', 'JPEG', 'WebP']) await expect(formats.getByRole('button', { name })).toBeEnabled()
  await expect(exportGroup(page).getByRole('button', { name: 'Preview' })).toHaveCount(0)
})

test('a multi-panel set exports a ZIP with one image per panel', async ({ page }) => {
  await page.getByRole('slider', { name: 'Panels' }).fill('3')
  await expect(page.locator('.wall-label')).toContainText('3 panels')
  await openExportMenu(page)
  await exportMenu(page).getByRole('group', { name: 'Scale' }).getByRole('button', { name: '1x' }).click()
  const download = await runExport(page, 'Export PNG · 1x')
  expect(download.suggestedFilename()).toMatch(/^monkups-batch-\d+\.zip$/)
  const zip = await downloadBytes(download)
  expect(zipEntryNames(zip)).toEqual(['monkups-01.png', 'monkups-02.png', 'monkups-03.png'])
})

test('Batch modal exports the selected sizes as a ZIP and closes', async ({ page }) => {
  await exportGroup(page).getByRole('button', { name: 'Batch' }).click()
  const dialog = page.getByRole('dialog', { name: 'Batch export' })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Clear' }).click()
  await dialog.getByRole('group', { name: 'Export scale' }).getByRole('button', { name: '1x' }).click()
  const boxes = dialog.getByRole('checkbox')
  await boxes.nth(0).check()
  await boxes.nth(1).check()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', { name: 'Export 2 files (.zip)' }).click(),
  ])
  await expectJob(dialog).toBeHidden()
  expect(download.suggestedFilename()).toMatch(/^monkups-batch-\d+\.zip$/)
  const names = zipEntryNames(await downloadBytes(download))
  expect(names).toHaveLength(2)
  for (const name of names) expect(name).toMatch(/^monkups-.+-\d+x\d+\.png$/)
  await expectJob(status(page)).toHaveText(`Batch exported 2 files (${download.suggestedFilename()})`)
})

test('Batch modal closes with Cancel without exporting', async ({ page }) => {
  await exportGroup(page).getByRole('button', { name: 'Batch' }).click()
  const dialog = page.getByRole('dialog', { name: 'Batch export' })
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
  await expect(status(page)).toHaveCount(0)
})

test('Copy puts the image on the clipboard', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await exportGroup(page).getByRole('button', { name: 'Copy' }).click()
  await expectJob(status(page)).toHaveText('Copy done')
  const types = await page.evaluate(async () => (await navigator.clipboard.read()).flatMap((item) => item.types))
  expect(types).toContain('image/png')
})
