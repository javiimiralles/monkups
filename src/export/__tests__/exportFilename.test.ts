import { describe, expect, it } from 'vitest'
import { batchArchiveFilename, batchEntryFilename, exportFilename, setEntryNames } from '../exportFilename'

describe('exportFilename', () => {
  const now = 1_700_000_000_000

  it('slugifies a project name and appends the extension', () => {
    expect(exportFilename('Launch Hero', 'png', now)).toBe('launch-hero.png')
    expect(exportFilename('Pricing Page v2', 'webp', now)).toBe('pricing-page-v2.webp')
    expect(exportFilename('App Walkthrough', 'mp4', now)).toBe('app-walkthrough.mp4')
    expect(exportFilename('Demo Loop', 'webm', now)).toBe('demo-loop.webm')
    expect(exportFilename('Hero Motion', 'gif', now)).toBe('hero-motion.gif')
  })

  it('strips accents and collapses punctuation into single hyphens', () => {
    expect(exportFilename('Café Crème & Piñata!', 'webp', now)).toBe('cafe-creme-pinata.webp')
    expect(exportFilename('  ---Hero / v2.0 (Final)!!!  ', 'jpg', now)).toBe('hero-v2-0-final.jpg')
    expect(exportFilename('Über_Design__2026', 'png', now)).toBe('uber-design-2026.png')
  })

  it('caps long slugs to 64 characters without trailing hyphens', () => {
    const longName = `${'launch-hero-'.repeat(8)}end`
    const name = exportFilename(longName, 'webp', now)
    const slug = name.replace(/\.webp$/, '')
    expect(slug.length).toBeLessThanOrEqual(64)
    expect(slug.endsWith('-')).toBe(false)
    expect(name).toMatch(/\.webp$/)
  })

  it('falls back to timestamped monkups filename when name is missing, empty, or Untitled', () => {
    expect(exportFilename(null, 'png', now)).toBe(`monkups-${now}.png`)
    expect(exportFilename(undefined, 'webp', now)).toBe(`monkups-${now}.webp`)
    expect(exportFilename('', 'jpg', now)).toBe(`monkups-${now}.jpg`)
    expect(exportFilename('   ', 'mp4', now)).toBe(`monkups-${now}.mp4`)
    expect(exportFilename('Untitled', 'png', now)).toBe(`monkups-${now}.png`)
    expect(exportFilename('  untitled  ', 'webp', now)).toBe(`monkups-${now}.webp`)
  })

  it('falls back when the project name reduces to an empty slug', () => {
    expect(exportFilename('🚀🔥✨', 'webp', now)).toBe(`monkups-${now}.webp`)
    expect(exportFilename('--- !!! ---', 'gif', now)).toBe(`monkups-${now}.gif`)
  })

  it('keeps distinct names that merely contain the word untitled', () => {
    expect(exportFilename('Untitled Hero', 'webp', now)).toBe('untitled-hero.webp')
  })

  it('handles extensions with a leading dot', () => {
    expect(exportFilename('Landing Shot', '.webp', now)).toBe('landing-shot.webp')
  })
})

describe('batchEntryFilename', () => {
  it('combines project slug, destination preset id, dimensions, and extension', () => {
    expect(batchEntryFilename('My App', 'og', { width: 1200, height: 630 }, 'png')).toBe('my-app-og-1200x630.png')
    expect(batchEntryFilename('Launch Hero', 'x-post', { width: 3200, height: 1800 }, 'jpg')).toBe(
      'launch-hero-x-post-3200x1800.jpg',
    )
    expect(batchEntryFilename('My App', 'app-store-iphone', { width: 1290, height: 2796 }, '.webp')).toBe(
      'my-app-app-store-iphone-1290x2796.webp',
    )
  })

  it('replaces colons in standard ratios with filesystem-safe x', () => {
    expect(batchEntryFilename('My App', '1:1', { width: 1920, height: 1920 }, 'png')).toBe('my-app-1x1-1920x1920.png')
    expect(batchEntryFilename('My App', '16:9', { width: 1920, height: 1080 }, 'png')).toBe('my-app-16x9-1920x1080.png')
    expect(batchEntryFilename('My App', '9:16', { width: 2160, height: 3840 }, 'jpg')).toBe('my-app-9x16-2160x3840.jpg')
  })

  it('falls back to monkups prefix when project name is missing, empty, or Untitled', () => {
    expect(batchEntryFilename(null, '1:1', { width: 1920, height: 1920 }, 'png')).toBe('monkups-1x1-1920x1920.png')
    expect(batchEntryFilename(undefined, 'og', { width: 1200, height: 630 }, 'png')).toBe('monkups-og-1200x630.png')
    expect(batchEntryFilename('Untitled', '4:3', { width: 1920, height: 1440 }, 'webp')).toBe(
      'monkups-4x3-1920x1440.webp',
    )
    expect(batchEntryFilename('🚀✨', 'linkedin', { width: 1200, height: 627 }, 'png')).toBe(
      'monkups-linkedin-1200x627.png',
    )
  })
})

describe('batchArchiveFilename', () => {
  const now = 1_700_000_000_000

  it('builds a slugified zip filename for named projects', () => {
    expect(batchArchiveFilename('My App', now)).toBe('my-app-batch.zip')
    expect(batchArchiveFilename('Café Launch v2!', now)).toBe('cafe-launch-v2-batch.zip')
  })

  it('falls back to timestamped monkups-batch zip when unnamed or Untitled', () => {
    expect(batchArchiveFilename(null, now)).toBe(`monkups-batch-${now}.zip`)
    expect(batchArchiveFilename('', now)).toBe(`monkups-batch-${now}.zip`)
    expect(batchArchiveFilename('Untitled', now)).toBe(`monkups-batch-${now}.zip`)
  })
})

describe('setEntryNames', () => {
  it('names one plain file per panel when there are no locales', () => {
    expect(setEntryNames('My App', 'png', 3, 'default', [])).toEqual([
      { locale: null, names: ['my-app-01.png', 'my-app-02.png', 'my-app-03.png'] },
    ])
  })

  it('puts every locale in its own folder, the base texts under the base code', () => {
    expect(setEntryNames('My App', 'jpg', 2, 'en', ['es', 'fr'])).toEqual([
      { locale: null, names: ['en/my-app-01.jpg', 'en/my-app-02.jpg'] },
      { locale: 'es', names: ['es/my-app-01.jpg', 'es/my-app-02.jpg'] },
      { locale: 'fr', names: ['fr/my-app-01.jpg', 'fr/my-app-02.jpg'] },
    ])
  })

  it('uses one unnumbered file per locale with a single panel, and the default base folder', () => {
    expect(setEntryNames('', 'png', 1, '', ['es'])).toEqual([
      { locale: null, names: ['default/monkups.png'] },
      { locale: 'es', names: ['es/monkups.png'] },
    ])
  })

  it('never writes two groups into the same folder when a locale repeats or equals the base', () => {
    expect(setEntryNames('', 'png', 1, 'en', ['en', 'es', 'es'])).toEqual([
      { locale: null, names: ['en/monkups.png'] },
      { locale: 'es', names: ['es/monkups.png'] },
    ])
  })
})
