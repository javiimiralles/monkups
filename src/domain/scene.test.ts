import { describe, expect, it } from 'vitest'
import {
  BATCH_PACKS,
  RATIOS,
  RATIO_GROUPS,
  SCENES,
  backgroundCss,
  frameSize,
  getRatio,
  ratioDisplayLabel,
  sceneLayer,
  shadowCss,
} from './scene'

describe('frameSize', () => {
  it('keeps the Shots default of 1920×1440 for 4:3', () => {
    expect(frameSize('4:3')).toEqual({ width: 1920, height: 1440 })
  })

  it('uses a 1920px long side for portrait and square ratios', () => {
    expect(frameSize('9:16')).toEqual({ width: 1080, height: 1920 })
    expect(frameSize('1:1')).toEqual({ width: 1920, height: 1920 })
    expect(frameSize('4:5')).toEqual({ width: 1536, height: 1920 })
    expect(frameSize('3:4')).toEqual({ width: 1440, height: 1920 })
    expect(frameSize('2:3')).toEqual({ width: 1280, height: 1920 })
    expect(frameSize('16:9')).toEqual({ width: 1920, height: 1080 })
    expect(frameSize('3:2')).toEqual({ width: 1920, height: 1280 })
    expect(frameSize('5:4')).toEqual({ width: 1920, height: 1536 })
  })

  it('returns exact target dimensions for Social and App Store destination presets', () => {
    expect(frameSize('og')).toEqual({ width: 1200, height: 630 })
    expect(frameSize('x-post')).toEqual({ width: 1600, height: 900 })
    expect(frameSize('linkedin')).toEqual({ width: 1200, height: 627 })
    expect(frameSize('product-hunt')).toEqual({ width: 1270, height: 760 })
    expect(frameSize('app-store-iphone')).toEqual({ width: 1290, height: 2796 })
    expect(frameSize('app-store-ipad')).toEqual({ width: 2048, height: 2732 })
  })

  it('returns fresh dimension objects for presets so callers cannot mutate definitions', () => {
    const first = frameSize('og')
    first.width = 999
    expect(frameSize('og')).toEqual({ width: 1200, height: 630 })
  })

  it('keeps all 9 standard ratios in order with 4:3 first, followed by destination presets', () => {
    const standard = RATIOS.filter((r) => r.group === 'standard').map((r) => r.id)
    const social = RATIOS.filter((r) => r.group === 'social').map((r) => r.id)
    const store = RATIOS.filter((r) => r.group === 'store').map((r) => r.id)

    expect(standard).toEqual(['4:3', '1:1', '4:5', '3:4', '2:3', '9:16', '16:9', '3:2', '5:4'])
    expect(social).toEqual(['og', 'x-post', 'linkedin', 'product-hunt'])
    expect(store).toEqual(['app-store-iphone', 'app-store-ipad'])
    expect(RATIOS[0].id).toBe('4:3')
    expect(RATIO_GROUPS.map((g) => g.id)).toEqual(['standard', 'social', 'store'])
  })

  it('includes usage labels on key standard and destination presets', () => {
    expect(getRatio('1:1').usage).toBe('Instagram / Square')
    expect(getRatio('9:16').usage).toBe('Story / Reels')
    expect(getRatio('16:9').usage).toBe('YouTube / Deck')
    expect(getRatio('og').usage).toBe('Meta / Blog / Share')
    expect(getRatio('app-store-iphone').usage).toBe('6.7" display')
    expect(getRatio('app-store-ipad').usage).toBe('12.9" display')
  })

  it('formats display labels cleanly for standard ratios and named destination presets', () => {
    expect(ratioDisplayLabel('4:3')).toBe('4:3')
    expect(ratioDisplayLabel('16:9')).toBe('16:9')
    expect(ratioDisplayLabel('og')).toBe('Open Graph')
    expect(ratioDisplayLabel('x-post')).toBe('X / Twitter')
    expect(ratioDisplayLabel('app-store-iphone')).toBe('App Store iPhone')
  })
})

describe('BATCH_PACKS', () => {
  it('defines Launch, Social, and App Store packs referencing valid ratio ids', () => {
    const validIds = new Set(RATIOS.map((r) => r.id))
    expect(BATCH_PACKS.map((p) => p.id)).toEqual(['launch-pack', 'social-pack', 'app-store-pack'])
    for (const pack of BATCH_PACKS) {
      expect(pack.ratios.length).toBeGreaterThan(0)
      for (const ratioId of pack.ratios) {
        expect(validIds.has(ratioId)).toBe(true)
      }
    }
    expect(BATCH_PACKS.find((p) => p.id === 'launch-pack')?.ratios).toEqual(['og', 'x-post', 'linkedin', 'product-hunt'])
    expect(BATCH_PACKS.find((p) => p.id === 'social-pack')?.ratios).toEqual(['1:1', '4:5', '9:16', '16:9'])
    expect(BATCH_PACKS.find((p) => p.id === 'app-store-pack')?.ratios).toEqual(['app-store-iphone', 'app-store-ipad'])
  })
})

describe('shadowCss', () => {
  it('returns none for the None mode', () => {
    expect(shadowCss('none', 40)).toBe('none')
  })

  it('maps opacity percent into the shadow color', () => {
    expect(shadowCss('spread', 40)).toBe('0 40px 120px rgba(0, 0, 0, 0.4)')
    expect(shadowCss('hug', 100)).toBe('0 6px 18px rgba(0, 0, 0, 1)')
  })
})

describe('backgroundCss', () => {
  it('renders each background kind', () => {
    expect(backgroundCss({ kind: 'transparent' })).toBe('transparent')
    expect(backgroundCss({ kind: 'solid', color: '#ff0000' })).toBe('#ff0000')
    expect(backgroundCss({ kind: 'gradient', from: '#000000', to: '#ffffff', angle: 135 })).toBe(
      'linear-gradient(135deg, #000000, #ffffff)',
    )
  })
})

describe('image backgrounds', () => {
  it('covers the stage with the image, quoting the url safely', () => {
    expect(backgroundCss({ kind: 'image', url: 'blob:http://x/1', blur: 0 })).toBe(
      'center / cover no-repeat url("blob:http://x/1")',
    )
    expect(backgroundCss({ kind: 'image', url: 'a"b', blur: 0 })).toBe('center / cover no-repeat url("a\\"b")')
  })
})

describe('sceneLayer', () => {
  it('has no layer for None', () => {
    expect(sceneLayer('none')).toBeNull()
  })

  it('casts shadow overlays in front of the device and shapes behind it', () => {
    expect(sceneLayer('blinds')?.front).toBe(true)
    expect(sceneLayer('window')?.front).toBe(true)
    expect(sceneLayer('vignette')?.front).toBe(true)
    expect(sceneLayer('shapes')?.front).toBe(false)
  })

  it('lists every scene with None first', () => {
    expect(SCENES.map((s) => s.id)).toEqual(['none', 'blinds', 'window', 'vignette', 'shapes'])
  })
})
