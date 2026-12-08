import { describe, expect, it } from 'vitest'
import { newOverlay } from '../overlays'
import { DEFAULT_SETTINGS, newScreen, type ProjectRecord } from '../project'
import {
  ARCHIVE_FORMAT,
  ARCHIVE_VERSION,
  archiveFilename,
  parseProjectArchive,
  serializeProjectArchive,
} from '../projectArchive'

async function bytesOf(blob: Blob | undefined): Promise<number[]> {
  expect(blob).toBeInstanceOf(Blob)
  return Array.from(new Uint8Array(await blob!.arrayBuffer()))
}

describe('archiveFilename', () => {
  it('slugs project names into .monkups.json filenames', () => {
    expect(archiveFilename('My Landing Page')).toBe('my-landing-page.monkups.json')
    expect(archiveFilename('  Launch v2.0 (Copy)! ')).toBe('launch-v2-0-copy.monkups.json')
    expect(archiveFilename('Café & Résumé')).toBe('cafe-resume.monkups.json')
  })

  it('falls back to untitled when the name has no alphanumeric characters', () => {
    expect(archiveFilename('')).toBe('untitled.monkups.json')
    expect(archiveFilename('   ')).toBe('untitled.monkups.json')
    expect(archiveFilename('!!! — ✨')).toBe('untitled.monkups.json')
  })
})

describe('serializeProjectArchive and parseProjectArchive', () => {
  it('round-trips settings, multi-screen media, background, overlay images, and thumbnail blobs', async () => {
    const screen1 = newScreen('iphone-17-pro', 'scr-1')
    const screen2 = { ...newScreen('macbook-pro-14', 'scr-2'), dx: 12, dy: -4, scale: 0.9 }
    const logo = { ...newOverlay('logo', { src: 'blob:dead-url', size: { width: 120, height: 40 } }), id: 'logo-1' }
    const headline = { ...newOverlay('text'), id: 'text-1', text: 'Ship faster' }

    const media1Bytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 255, 42])
    // Larger than CHUNK_SIZE (32KB) to exercise chunked base64 encoding.
    const bgBytes = new Uint8Array(40_000)
    for (let i = 0; i < bgBytes.length; i++) bgBytes[i] = i % 256
    const logoBytes = new Uint8Array([60, 115, 118, 103, 62])
    const thumbBytes = new Uint8Array([255, 216, 255, 224])

    const original: ProjectRecord = {
      id: 'original-project-id',
      name: 'Hero Launch',
      updatedAt: 1_730_000_000_000,
      settings: {
        ...DEFAULT_SETTINGS,
        ratio: '16:9',
        radius: 28,
        screens: [screen1, screen2],
        background: { kind: 'image', url: 'blob:dead-bg', blur: 6 },
        overlays: [headline, logo],
        animation: { preset: 'focus-zoom', duration: 5, focus: { x: 50, y: 50 }, focusPoint: { x: 0.7, y: 0.2 }, focusZoom: 2.5 },
      },
      screens: [
        { id: 'scr-1', media: new Blob([media1Bytes], { type: 'image/png' }), mediaSize: { width: 1179, height: 2556 } },
        { id: 'scr-2' },
      ],
      backgroundImage: new Blob([bgBytes], { type: 'image/webp' }),
      overlayImages: {
        'logo-1': new Blob([logoBytes], { type: 'image/svg+xml' }),
      },
      thumbnail: new Blob([thumbBytes], { type: 'image/jpeg' }),
    }

    const json = await serializeProjectArchive(original)
    const raw = JSON.parse(json)

    expect(raw.format).toBe(ARCHIVE_FORMAT)
    expect(raw.version).toBe(ARCHIVE_VERSION)
    expect(raw.project.screens[0].media).toMatch(/^data:image\/png;base64,/)
    expect(raw.project.backgroundImage).toMatch(/^data:image\/webp;base64,/)
    expect(raw.project.overlayImages['logo-1']).toMatch(/^data:image\/svg\+xml;base64,/)
    expect(raw.project.thumbnail).toMatch(/^data:image\/jpeg;base64,/)

    const restored = await parseProjectArchive(json)

    expect(restored.id).not.toBe(original.id)
    expect(restored.id).toBeTruthy()
    expect(restored.name).toBe('Hero Launch')
    expect(restored.updatedAt).toBe(original.updatedAt)
    expect(restored.settings).toEqual(original.settings)

    expect(restored.screens).toHaveLength(2)
    expect(restored.screens![0].id).toBe('scr-1')
    expect(restored.screens![0].mediaSize).toEqual({ width: 1179, height: 2556 })
    expect(restored.screens![0].media?.type).toBe('image/png')
    expect(await bytesOf(restored.screens![0].media)).toEqual(Array.from(media1Bytes))
    expect(restored.screens![1]).toEqual({ id: 'scr-2' })

    expect(restored.backgroundImage?.type).toBe('image/webp')
    expect(await bytesOf(restored.backgroundImage)).toEqual(Array.from(bgBytes))

    expect(restored.overlayImages?.['logo-1']?.type).toBe('image/svg+xml')
    expect(await bytesOf(restored.overlayImages?.['logo-1'])).toEqual(Array.from(logoBytes))

    expect(restored.thumbnail?.type).toBe('image/jpeg')
    expect(await bytesOf(restored.thumbnail)).toEqual(Array.from(thumbBytes))
  })

  it('always assigns a fresh UUID on every import', async () => {
    const record: ProjectRecord = {
      id: 'existing-id',
      name: 'Simple',
      updatedAt: 1_700_000_000_000,
      settings: DEFAULT_SETTINGS,
    }
    const json = await serializeProjectArchive(record)
    const first = await parseProjectArchive(json)
    const second = await parseProjectArchive(json)

    expect(first.id).not.toBe('existing-id')
    expect(second.id).not.toBe('existing-id')
    expect(first.id).not.toBe(second.id)
  })

  it('restores legacy settings and legacy single media fields, and defaults missing name/updatedAt', async () => {
    const legacyArchive = JSON.stringify({
      format: ARCHIVE_FORMAT,
      version: ARCHIVE_VERSION,
      project: {
        name: '   ',
        settings: { deviceId: 'macbook-pro-14', radius: 12 },
        media: 'data:image/png;base64,AQID',
        mediaSize: { width: 800, height: 600 },
      },
    })

    const before = Date.now()
    const restored = await parseProjectArchive(legacyArchive)
    const after = Date.now()

    expect(restored.name).toBe('Untitled')
    expect(restored.updatedAt).toBeGreaterThanOrEqual(before)
    expect(restored.updatedAt).toBeLessThanOrEqual(after)
    expect(restored.settings.radius).toBe(12)
    expect(restored.settings.screens).toHaveLength(1)
    expect(restored.settings.screens[0].deviceId).toBe('macbook-pro-14')
    expect(restored.settings.layout).toEqual(DEFAULT_SETTINGS.layout)
    expect(restored.media?.type).toBe('image/png')
    expect(await bytesOf(restored.media)).toEqual([1, 2, 3])
    expect(restored.mediaSize).toEqual({ width: 800, height: 600 })
  })

  it('throws clear errors on invalid JSON, wrong format, or unsupported version', async () => {
    await expect(parseProjectArchive('{not valid json')).rejects.toThrow(/valid JSON/i)
    await expect(parseProjectArchive('[]')).rejects.toThrow(/JSON object/i)
    await expect(
      parseProjectArchive(JSON.stringify({ format: 'other-app', version: 1, project: { name: 'A', settings: {} } })),
    ).rejects.toThrow(/unsupported format/i)
    await expect(
      parseProjectArchive(
        JSON.stringify({ format: ARCHIVE_FORMAT, version: 2, project: { name: 'A', settings: {} } }),
      ),
    ).rejects.toThrow(/version/i)
  })

  it('throws clear errors on missing required fields or corrupted blobs', async () => {
    const validBase = { format: ARCHIVE_FORMAT, version: ARCHIVE_VERSION }

    await expect(parseProjectArchive(JSON.stringify({ ...validBase }))).rejects.toThrow(/project/i)
    await expect(parseProjectArchive(JSON.stringify({ ...validBase, project: { settings: {} } }))).rejects.toThrow(
      /name/i,
    )
    await expect(parseProjectArchive(JSON.stringify({ ...validBase, project: { name: 'X' } }))).rejects.toThrow(
      /settings/i,
    )
    await expect(
      parseProjectArchive(
        JSON.stringify({ ...validBase, project: { name: 'X', settings: {}, thumbnail: 'https://not-a-data-url' } }),
      ),
    ).rejects.toThrow(/thumbnail.*data URL/i)
    await expect(
      parseProjectArchive(
        JSON.stringify({
          ...validBase,
          project: { name: 'X', settings: {}, backgroundImage: 'data:image/png;base64,a' },
        }),
      ),
    ).rejects.toThrow(/malformed base64/i)
    await expect(
      parseProjectArchive(
        JSON.stringify({ ...validBase, project: { name: 'X', settings: {}, overlayImages: 'nope' } }),
      ),
    ).rejects.toThrow(/overlayImages/i)
    await expect(
      parseProjectArchive(
        JSON.stringify({
          ...validBase,
          project: { name: 'X', settings: {}, screens: [{ id: 's1', mediaDuration: -3 }] },
        }),
      ),
    ).rejects.toThrow(/mediaDuration/i)
  })

  it('round-trips video screen blobs with their MIME type and mediaDuration', async () => {
    const videoBytes = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112])
    const original: ProjectRecord = {
      id: 'vid-proj',
      name: 'Demo Reel',
      updatedAt: 1_730_000_000_000,
      settings: {
        ...DEFAULT_SETTINGS,
        screens: [{ ...newScreen('iphone-17-pro', 'vid-1'), trimStart: 1.5, trimEnd: 6 }],
      },
      screens: [
        {
          id: 'vid-1',
          media: new Blob([videoBytes], { type: 'video/mp4' }),
          mediaSize: { width: 1080, height: 1920 },
          mediaDuration: 8.4,
        },
      ],
    }

    const json = await serializeProjectArchive(original)
    const raw = JSON.parse(json)
    expect(raw.project.screens[0].media).toMatch(/^data:video\/mp4;base64,/)
    expect(raw.project.screens[0].mediaDuration).toBe(8.4)

    const restored = await parseProjectArchive(json)
    expect(restored.screens![0].media?.type).toBe('video/mp4')
    expect(restored.screens![0].mediaDuration).toBe(8.4)
    expect(restored.settings.screens[0]).toMatchObject({ trimStart: 1.5, trimEnd: 6 })
    expect(restored.screens![0].mediaSize).toEqual({ width: 1080, height: 1920 })
    expect(await bytesOf(restored.screens![0].media)).toEqual(Array.from(videoBytes))
  })
})

describe('App Store set archive', () => {
  it('round-trips panels, locales and text translations', async () => {
    const headline = { ...newOverlay('text'), id: 't', text: 'Hi', translations: { es: 'Hola' } }
    const settings = { ...DEFAULT_SETTINGS, panels: 5, locales: ['es'], baseLocale: 'en', overlays: [headline] }
    const json = await serializeProjectArchive({ id: 'p', name: 'Set', updatedAt: 1, settings })
    const restored = await parseProjectArchive(json)
    expect(restored.settings).toMatchObject({ panels: 5, locales: ['es'], baseLocale: 'en' })
    expect(restored.settings.overlays[0]).toMatchObject({ text: 'Hi', translations: { es: 'Hola' } })
  })
})
