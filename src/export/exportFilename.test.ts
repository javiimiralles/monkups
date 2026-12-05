import { describe, expect, it } from 'vitest'
import { exportFilename } from './exportFilename'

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
