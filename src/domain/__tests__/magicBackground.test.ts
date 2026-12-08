import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  clamp,
  extractMagicGradients,
  extractMagicGradientsFromUrl,
  getCachedMagicGradients,
  hexToRgb,
  hslToHex,
  hslToRgb,
  hueDistance,
  rgbToHex,
  rgbToHsl,
  wrapHue,
  type MagicGradient,
} from '../magicBackground'

const HEX_PATTERN = /^#[0-9a-f]{6}$/

/** Builds a synthetic RGBA pixel buffer by painting horizontal/banded color regions. */
function makeBuffer(width: number, height: number, paint: (x: number, y: number) => [number, number, number, number]) {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = paint(x, y)
      const i = (y * width + x) * 4
      data[i] = r
      data[i + 1] = g
      data[i + 2] = b
      data[i + 3] = a
    }
  }
  return data
}

function assertValidGradients(gradients: MagicGradient[]) {
  expect(gradients).toHaveLength(4)
  const ids = new Set(gradients.map((g) => g.id))
  expect(ids.size).toBe(4)

  const pairs = new Set<string>()
  for (const g of gradients) {
    expect(g.label.length).toBeGreaterThan(0)
    expect(g.from).toMatch(HEX_PATTERN)
    expect(g.to).toMatch(HEX_PATTERN)
    expect(g.from).not.toBe(g.to)
    expect(Number.isFinite(g.angle)).toBe(true)
    expect(g.angle).toBeGreaterThanOrEqual(0)
    expect(g.angle).toBeLessThanOrEqual(360)
    pairs.add(`${g.from}-${g.to}`)
  }
  expect(pairs.size).toBe(4)
}

describe('color conversion helpers', () => {
  it('converts between RGB, hex, and HSL accurately', () => {
    expect(rgbToHex({ r: 37, g: 99, b: 235 })).toBe('#2563eb')
    expect(hexToRgb('#2563eb')).toEqual({ r: 37, g: 99, b: 235 })
    expect(hexToRgb('#f0a')).toEqual({ r: 255, g: 0, b: 170 })

    const hsl = rgbToHsl({ r: 37, g: 99, b: 235 })
    expect(hsl.h).toBeCloseTo(221.2, 0)
    expect(hsl.s).toBeCloseTo(83.2, 0)
    expect(hsl.l).toBeCloseTo(53.3, 0)

    const roundTrip = hslToRgb(hsl)
    expect(Math.abs(roundTrip.r - 37)).toBeLessThanOrEqual(1)
    expect(Math.abs(roundTrip.g - 99)).toBeLessThanOrEqual(1)
    expect(Math.abs(roundTrip.b - 235)).toBeLessThanOrEqual(1)
  })

  it('guards against out-of-range and NaN values', () => {
    expect(clamp(Number.NaN, 10, 20)).toBe(10)
    expect(clamp(500, 0, 255)).toBe(255)
    expect(wrapHue(-30)).toBe(330)
    expect(wrapHue(Number.NaN)).toBe(0)
    expect(hueDistance(350, 10)).toBe(20)
    expect(rgbToHex({ r: Number.NaN, g: -5, b: 999 })).toBe('#0000ff')
    expect(hslToHex({ h: Number.NaN, s: 50, l: 50 })).toMatch(HEX_PATTERN)
  })
})

describe('extractMagicGradients', () => {
  it('extracts matching blue and orange gradients from a blue/orange synthetic image', () => {
    const width = 32
    const height = 32
    // 60% royal blue (#2563eb), 40% warm orange (#f97316)
    const rgba = makeBuffer(width, height, (x) =>
      x < 19 ? [37, 99, 235, 255] : [249, 115, 22, 255],
    )

    const gradients = extractMagicGradients(rgba, width, height)
    assertValidGradients(gradients)

    const vibrant = gradients[0]
    const fromHsl = rgbToHsl(hexToRgb(vibrant.from))
    const toHsl = rgbToHsl(hexToRgb(vibrant.to))
    // Dominant colors belong to the blue (~221°) and orange (~25°) families
    const hues = [fromHsl.h, toHsl.h]
    expect(hues.some((h) => hueDistance(h, 221) < 20)).toBe(true)
    expect(hues.some((h) => hueDistance(h, 25) < 20)).toBe(true)
  })

  it('extracts green/teal gradients from a green and teal image', () => {
    const width = 32
    const height = 32
    // Emerald green (#10b981, h~160) + teal/cyan (#06b6d4, h~189)
    const rgba = makeBuffer(width, height, (_x, y) =>
      y < 20 ? [16, 185, 129, 255] : [6, 182, 212, 255],
    )

    const gradients = extractMagicGradients(rgba, width, height)
    assertValidGradients(gradients)

    const vibrant = gradients[0]
    const fromHsl = rgbToHsl(hexToRgb(vibrant.from))
    const toHsl = rgbToHsl(hexToRgb(vibrant.to))
    expect(hueDistance(fromHsl.h, 160)).toBeLessThan(20)
    expect(hueDistance(toHsl.h, 189)).toBeLessThan(25)
  })

  it('ignores predominantly white UI chrome and picks up a colored header accent', () => {
    const width = 50
    const height = 50
    // 90% pure white + 4% light gray chrome + 6% indigo header (#6366f1, h~239)
    const rgba = makeBuffer(width, height, (_x, y) => {
      if (y < 3) return [99, 102, 241, 255] // indigo header (6%)
      if (y < 5) return [241, 245, 249, 255] // subtle gray bar (4%)
      return [255, 255, 255, 255] // white page body (90%)
    })

    const gradients = extractMagicGradients(rgba, width, height)
    assertValidGradients(gradients)

    const vibrant = gradients[0]
    const fromHsl = rgbToHsl(hexToRgb(vibrant.from))
    expect(hueDistance(fromHsl.h, 239)).toBeLessThan(15)
    expect(fromHsl.s).toBeGreaterThanOrEqual(50)
  })

  it('ignores dark slate UI chrome and picks up a bright accent CTA color', () => {
    const width = 50
    const height = 50
    // 94% dark slate (#0f172a) + 6% emerald accent (#22c55e, h~142)
    const rgba = makeBuffer(width, height, (_x, y) =>
      y < 3 ? [34, 197, 94, 255] : [15, 23, 42, 255],
    )

    const gradients = extractMagicGradients(rgba, width, height)
    assertValidGradients(gradients)

    const vibrant = gradients[0]
    const fromHsl = rgbToHsl(hexToRgb(vibrant.from))
    expect(hueDistance(fromHsl.h, 142)).toBeLessThan(18)
  })

  it('returns tasteful neutral fallback gradients for pure monochrome, white, black, and grayscale images', () => {
    const cases: [string, [number, number, number, number]][] = [
      ['all-white', [255, 255, 255, 255]],
      ['all-black', [0, 0, 0, 255]],
      ['mid-gray', [128, 128, 128, 255]],
    ]

    for (const [, color] of cases) {
      const rgba = makeBuffer(16, 16, () => color)
      const gradients = extractMagicGradients(rgba, 16, 16)
      assertValidGradients(gradients)
    }

    // Multi-shade grayscale image
    const grayscale = makeBuffer(20, 20, (x) => {
      const v = Math.round((x / 19) * 255)
      return [v, v, v, 255]
    })
    assertValidGradients(extractMagicGradients(grayscale, 20, 20))
  })

  it('handles fully transparent and empty buffers safely without crashing or NaN', () => {
    const transparent = makeBuffer(16, 16, () => [255, 0, 0, 0])
    assertValidGradients(extractMagicGradients(transparent, 16, 16))

    assertValidGradients(extractMagicGradients(new Uint8ClampedArray(0), 0, 0))
    assertValidGradients(extractMagicGradients(new Uint8ClampedArray(16), -4, 4))
  })

  it('synthesizes analogous harmony for single-hue images', () => {
    const rgba = makeBuffer(20, 20, () => [239, 68, 68, 255]) // crimson red
    const gradients = extractMagicGradients(rgba, 20, 20)
    assertValidGradients(gradients)

    const fromHsl = rgbToHsl(hexToRgb(gradients[0].from))
    expect(hueDistance(fromHsl.h, 0)).toBeLessThan(12)
  })
})

describe('extractMagicGradientsFromUrl', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('scales down images to max 64px, skips crossOrigin for blob URLs, and caches results', async () => {
    const createdImages: { crossOrigin: string | null; src: string }[] = []
    const canvasDims: { width: number; height: number }[] = []

    class FakeImage {
      naturalWidth = 1280
      naturalHeight = 640
      crossOrigin: string | null = null
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      private _src = ''
      get src() {
        return this._src
      }
      set src(value: string) {
        this._src = value
        createdImages.push({ crossOrigin: this.crossOrigin, src: value })
        queueMicrotask(() => this.onload?.())
      }
    }

    vi.stubGlobal('Image', FakeImage)
    vi.stubGlobal('document', {
      createElement: () => {
        const canvas = {
          width: 0,
          height: 0,
          getContext: () => ({
            drawImage: (_img: unknown, _x: number, _y: number, w: number, h: number) => {
              canvasDims.push({ width: w, height: h })
            },
            getImageData: (_x: number, _y: number, w: number, h: number) => ({
              data: makeBuffer(w, h, () => [37, 99, 235, 255]),
            }),
          }),
        }
        return canvas
      },
    })

    const blobUrl = 'blob:http://localhost/test-screenshot-1'
    const first = await extractMagicGradientsFromUrl(blobUrl)
    assertValidGradients(first)
    expect(createdImages[0].crossOrigin).toBeNull()
    expect(canvasDims[0]).toEqual({ width: 64, height: 32 })
    expect(getCachedMagicGradients(blobUrl)).toEqual(first)

    // Second call hits cache without creating another Image
    const second = await extractMagicGradientsFromUrl(blobUrl)
    expect(second).toBe(first)
    expect(createdImages).toHaveLength(1)

    // Remote URL sets crossOrigin = 'anonymous'
    const remoteUrl = 'https://example.com/screenshot.png'
    const remote = await extractMagicGradientsFromUrl(remoteUrl)
    assertValidGradients(remote)
    expect(createdImages[1].crossOrigin).toBe('anonymous')
  })

  it('extracts gradients from a video frame and caches them by URL', async () => {
    const canvasDims: { width: number; height: number }[] = []
    let videosCreated = 0

    vi.stubGlobal('document', {
      createElement: (tag: string) => {
        if (tag === 'video') {
          videosCreated++
          const video = {
            videoWidth: 1920,
            videoHeight: 1080,
            muted: false,
            playsInline: false,
            preload: '',
            crossOrigin: null as string | null,
            onloadeddata: null as (() => void) | null,
            onerror: null as (() => void) | null,
            removeAttribute: () => {},
            load: () => {},
            set src(_value: string) {
              queueMicrotask(() => video.onloadeddata?.())
            },
          }
          return video
        }
        return {
          width: 0,
          height: 0,
          getContext: () => ({
            drawImage: (_source: unknown, _x: number, _y: number, w: number, h: number) => {
              canvasDims.push({ width: w, height: h })
            },
            getImageData: (_x: number, _y: number, w: number, h: number) => ({
              data: makeBuffer(w, h, () => [16, 185, 129, 255]),
            }),
          }),
        }
      },
    })

    const videoUrl = 'blob:http://localhost/test-video-1'
    const first = await extractMagicGradientsFromUrl(videoUrl, 'video')
    assertValidGradients(first)
    expect(canvasDims[0]).toEqual({ width: 64, height: 36 })
    expect(videosCreated).toBe(1)

    const cached = await extractMagicGradientsFromUrl(videoUrl, 'video')
    expect(cached).toBe(first)
    expect(videosCreated).toBe(1)
  })
})
