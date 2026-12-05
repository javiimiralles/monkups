export type Rgb = { r: number; g: number; b: number }
export type Hsl = { h: number; s: number; l: number }

export type MagicGradient = {
  id: string
  label: string
  from: string
  to: string
  angle: number
}

type Bucket = {
  count: number
  weightSum: number
  rSum: number
  gSum: number
  bSum: number
}

const MAX_SAMPLE_SIDE = 64
const MAX_CACHE_ENTRIES = 24
const gradientCache = new Map<string, MagicGradient[]>()

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, value))
}

export function wrapHue(hue: number): number {
  if (!Number.isFinite(hue)) return 0
  return ((hue % 360) + 360) % 360
}

export function hueDistance(a: number, b: number): number {
  const diff = Math.abs(wrapHue(a) - wrapHue(b))
  return diff > 180 ? 360 - diff : diff
}

export function rgbToHex({ r, g, b }: Rgb): string {
  const toByte = (v: number) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`
}

export function hexToRgb(hex: string): Rgb {
  const clean = hex.trim().replace(/^#/, '')
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean
  const num = Number.parseInt(full, 16)
  if (!Number.isFinite(num) || full.length !== 6) return { r: 0, g: 0, b: 0 }
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 }
}

export function rgbToHsl({ r, g, b }: Rgb): Hsl {
  const rn = clamp(r, 0, 255) / 255
  const gn = clamp(g, 0, 255) / 255
  const bn = clamp(b, 0, 255) / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const delta = max - min
  const l = (max + min) / 2

  if (delta === 0) return { h: 0, s: 0, l: l * 100 }

  const s = delta / (1 - Math.abs(2 * l - 1))
  let h = 0
  if (max === rn) h = ((gn - bn) / delta) % 6
  else if (max === gn) h = (bn - rn) / delta + 2
  else h = (rn - gn) / delta + 4

  return { h: wrapHue(h * 60), s: clamp(s * 100, 0, 100), l: clamp(l * 100, 0, 100) }
}

export function hslToRgb({ h, s, l }: Hsl): Rgb {
  const hn = wrapHue(h)
  const sn = clamp(s, 0, 100) / 100
  const ln = clamp(l, 0, 100) / 100

  const c = (1 - Math.abs(2 * ln - 1)) * sn
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1))
  const m = ln - c / 2

  let r = 0
  let g = 0
  let b = 0
  if (hn < 60) [r, g, b] = [c, x, 0]
  else if (hn < 120) [r, g, b] = [x, c, 0]
  else if (hn < 180) [r, g, b] = [0, c, x]
  else if (hn < 240) [r, g, b] = [0, x, c]
  else if (hn < 300) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]

  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255),
  }
}

export function hslToHex(hsl: Hsl): string {
  return rgbToHex(hslToRgb(hsl))
}

function neutralFallbackGradients(avgLightness: number): MagicGradient[] {
  if (avgLightness > 70) {
    return [
      { id: 'vibrant', label: 'Slate', from: '#475569', to: '#1e293b', angle: 135 },
      { id: 'soft', label: 'Mist', from: '#e2e8f0', to: '#cbd5e1', angle: 145 },
      { id: 'deep', label: 'Obsidian', from: '#1e293b', to: '#0f172a', angle: 150 },
      { id: 'harmonic', label: 'Stone', from: '#94a3b8', to: '#475569', angle: 120 },
    ]
  }
  if (avgLightness < 35) {
    return [
      { id: 'vibrant', label: 'Mist', from: '#e2e8f0', to: '#94a3b8', angle: 135 },
      { id: 'soft', label: 'Silver', from: '#f1f5f9', to: '#cbd5e1', angle: 145 },
      { id: 'deep', label: 'Graphite', from: '#334155', to: '#0f172a', angle: 150 },
      { id: 'harmonic', label: 'Stone', from: '#78716c', to: '#44403c', angle: 120 },
    ]
  }
  return [
    { id: 'vibrant', label: 'Slate', from: '#334155', to: '#0f172a', angle: 135 },
    { id: 'soft', label: 'Mist', from: '#e2e8f0', to: '#cbd5e1', angle: 145 },
    { id: 'deep', label: 'Obsidian', from: '#1f2937', to: '#111827', angle: 150 },
    { id: 'harmonic', label: 'Stone', from: '#78716c', to: '#44403c', angle: 120 },
  ]
}

function buildHarmonicGradients(primary: Hsl, secondary: Hsl | null): MagicGradient[] {
  const baseSat = clamp(primary.s, 44, 86)
  const partnerHue = secondary ? secondary.h : wrapHue(primary.h + 34)
  const partnerSat = secondary ? clamp(secondary.s, 44, 86) : clamp(baseSat + 6, 48, 86)

  const vibrantFrom: Hsl = {
    h: primary.h,
    s: clamp(baseSat + 6, 56, 86),
    l: clamp(primary.l, 44, 58),
  }
  const vibrantTo: Hsl = secondary
    ? {
        h: partnerHue,
        s: clamp(partnerSat + 4, 54, 86),
        l: clamp(secondary.l, 34, 50),
      }
    : {
        h: partnerHue,
        s: clamp(baseSat + 8, 56, 86),
        l: clamp(vibrantFrom.l - 12, 30, 46),
      }

  const softFrom: Hsl = {
    h: primary.h,
    s: clamp(baseSat * 0.72, 34, 66),
    l: clamp(76 + (primary.l - 50) * 0.12, 72, 82),
  }
  const softTo: Hsl = {
    h: secondary ? partnerHue : wrapHue(primary.h + 28),
    s: clamp(partnerSat * 0.68, 32, 64),
    l: clamp(86 + (primary.l - 50) * 0.08, 84, 91),
  }

  const deepFrom: Hsl = {
    h: primary.h,
    s: clamp(baseSat * 0.78, 36, 68),
    l: clamp(24 + (primary.l - 50) * 0.1, 20, 30),
  }
  const deepTo: Hsl = {
    h: secondary ? partnerHue : wrapHue(primary.h - 28),
    s: clamp(partnerSat * 0.72, 32, 62),
    l: clamp(13 + (primary.l - 50) * 0.06, 10, 17),
  }

  const harmonicFrom: Hsl = {
    h: wrapHue(primary.h - 32),
    s: clamp(baseSat, 50, 82),
    l: 58,
  }
  const harmonicTo: Hsl = {
    h: secondary ? wrapHue(secondary.h + 24) : wrapHue(primary.h + 32),
    s: clamp(partnerSat * 0.94, 48, 80),
    l: 40,
  }

  const pair = (id: string, label: string, fromHsl: Hsl, toHsl: Hsl, angle: number): MagicGradient => {
    const from = hslToHex(fromHsl)
    let to = hslToHex(toHsl)
    if (to === from) {
      to = hslToHex({ ...toHsl, h: wrapHue(toHsl.h + 28), l: clamp(toHsl.l - 12, 12, 88) })
    }
    return { id, label, from, to, angle }
  }

  return [
    pair('vibrant', 'Vibrant', vibrantFrom, vibrantTo, 135),
    pair('soft', 'Soft', softFrom, softTo, 145),
    pair('deep', 'Deep', deepFrom, deepTo, 150),
    pair('harmonic', 'Harmonic', harmonicFrom, harmonicTo, 120),
  ]
}

/**
 * Extracts 4 balanced, aesthetically polished backdrop gradients from raw RGBA pixel data.
 * Pure and DOM-free so it runs identically in browser canvases and unit tests.
 */
export function extractMagicGradients(rgba: Uint8ClampedArray, width: number, height: number): MagicGradient[] {
  const pixelCount = Math.min(
    Math.max(0, Math.floor(width)) * Math.max(0, Math.floor(height)),
    Math.floor(rgba.length / 4),
  )
  if (pixelCount <= 0) return neutralFallbackGradients(50)

  const chromaticBuckets = new Map<number, Bucket>()
  let opaqueCount = 0
  let chromaticCount = 0
  let lightnessSum = 0

  for (let i = 0; i < pixelCount; i++) {
    const offset = i * 4
    const a = rgba[offset + 3]
    if (a < 128) continue

    const r = rgba[offset]
    const g = rgba[offset + 1]
    const b = rgba[offset + 2]
    opaqueCount++

    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    const chroma = (max - min) / 255
    const hsl = rgbToHsl({ r, g, b })
    lightnessSum += hsl.l

    // Down-weight / exclude near-white, near-black, and low-saturation UI chrome grays
    // so screenshot backgrounds do not wash out brand accent colors.
    if (chroma < 0.08 || hsl.s < 12 || hsl.l < 10 || hsl.l > 92) continue

    chromaticCount++
    const chromaWeight = Math.pow(chroma, 1.5)
    const satWeight = 0.25 + (hsl.s / 100) * 1.5
    const lightWeight = Math.max(0.15, 1 - Math.pow((hsl.l - 50) / 48, 2))
    const weight = chromaWeight * satWeight * lightWeight

    // Quantize to 4 bits per channel (4096 buckets) while averaging exact RGB values per bucket.
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
    const existing = chromaticBuckets.get(key)
    if (existing) {
      existing.count++
      existing.weightSum += weight
      existing.rSum += r
      existing.gSum += g
      existing.bSum += b
    } else {
      chromaticBuckets.set(key, { count: 1, weightSum: weight, rSum: r, gSum: g, bSum: b })
    }
  }

  if (opaqueCount === 0) return neutralFallbackGradients(50)

  const avgLightness = lightnessSum / opaqueCount
  const minChromatic = Math.max(1, Math.floor(opaqueCount * 0.003))
  if (chromaticCount < minChromatic || chromaticBuckets.size === 0) {
    return neutralFallbackGradients(avgLightness)
  }

  const ranked = [...chromaticBuckets.values()]
    .sort((a, b) => b.weightSum - a.weightSum)
    .map((bucket) => ({
      weightSum: bucket.weightSum,
      hsl: rgbToHsl({
        r: bucket.rSum / bucket.count,
        g: bucket.gSum / bucket.count,
        b: bucket.bSum / bucket.count,
      }),
    }))

  const primary = ranked[0]
  const minSecondaryWeight = primary.weightSum * 0.12
  const secondary =
    ranked.slice(1).find((candidate) => {
      if (candidate.weightSum < minSecondaryWeight) return false
      const hDist = hueDistance(candidate.hsl.h, primary.hsl.h)
      return hDist >= 28 || (hDist >= 16 && Math.abs(candidate.hsl.l - primary.hsl.l) >= 18)
    })?.hsl ?? null

  return buildHarmonicGradients(primary.hsl, secondary)
}

/** Returns cached magic gradients for a previously sampled image URL, if available. */
export function getCachedMagicGradients(imageUrl: string): MagicGradient[] | undefined {
  return gradientCache.get(imageUrl)
}

function setCachedMagicGradients(imageUrl: string, gradients: MagicGradient[]) {
  if (gradientCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = gradientCache.keys().next().value
    if (oldestKey !== undefined) gradientCache.delete(oldestKey)
  }
  gradientCache.set(imageUrl, gradients)
}

function loadImageElement(imageUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    if (!imageUrl.startsWith('blob:') && !imageUrl.startsWith('data:')) {
      img.crossOrigin = 'anonymous'
    }
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Failed to load screenshot for color extraction'))
    img.src = imageUrl
  })
}

function loadVideoFrameElement(videoUrl: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.preload = 'auto'
    if (!videoUrl.startsWith('blob:') && !videoUrl.startsWith('data:')) {
      video.crossOrigin = 'anonymous'
    }
    let settled = false
    const cleanup = () => {
      clearTimeout(timer)
      video.onloadeddata = null
      video.onerror = null
    }
    const fail = () => {
      if (settled) return
      settled = true
      cleanup()
      video.removeAttribute?.('src')
      video.load?.()
      reject(new Error('Failed to load video frame for color extraction'))
    }
    const timer = setTimeout(fail, 3000)
    video.onloadeddata = () => {
      if (settled) return
      settled = true
      cleanup()
      resolve(video)
    }
    video.onerror = fail
    video.src = videoUrl
  })
}

/**
 * Samples an image or video URL on a small offscreen canvas (max 64x64) and returns 4 harmonic gradients.
 * Results are cached per media URL for instant reuse.
 */
export async function extractMagicGradientsFromUrl(
  mediaUrl: string,
  mediaKind: 'image' | 'video' = 'image',
): Promise<MagicGradient[]> {
  const cached = gradientCache.get(mediaUrl)
  if (cached) return cached

  let source: HTMLImageElement | HTMLVideoElement
  let srcWidth: number
  let srcHeight: number
  let releaseVideo: (() => void) | null = null

  if (mediaKind === 'video') {
    const video = await loadVideoFrameElement(mediaUrl)
    source = video
    srcWidth = video.videoWidth || 1
    srcHeight = video.videoHeight || 1
    releaseVideo = () => {
      video.removeAttribute?.('src')
      video.load?.()
    }
  } else {
    const img = await loadImageElement(mediaUrl)
    source = img
    srcWidth = img.naturalWidth || img.width || 1
    srcHeight = img.naturalHeight || img.height || 1
  }

  try {
    const scale = Math.min(1, MAX_SAMPLE_SIDE / Math.max(srcWidth, srcHeight))
    const width = Math.max(1, Math.round(srcWidth * scale))
    const height = Math.max(1, Math.round(srcHeight * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) {
      const fallback = neutralFallbackGradients(50)
      setCachedMagicGradients(mediaUrl, fallback)
      return fallback
    }

    ctx.drawImage(source, 0, 0, width, height)
    try {
      const { data } = ctx.getImageData(0, 0, width, height)
      const gradients = extractMagicGradients(data, width, height)
      setCachedMagicGradients(mediaUrl, gradients)
      return gradients
    } catch {
      const fallback = neutralFallbackGradients(50)
      setCachedMagicGradients(mediaUrl, fallback)
      return fallback
    }
  } finally {
    releaseVideo?.()
  }
}
