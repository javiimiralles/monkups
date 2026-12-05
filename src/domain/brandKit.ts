import { FONTS, newOverlay, type FontId, type LogoOverlay, type Overlay } from './overlays'
import {
  DEFAULT_SETTINGS,
  restoreSettings,
  type MediaSize,
  type ScreenSettings,
  type Settings,
} from './project'
import { GRADIENT_PRESETS, type WatermarkPosition } from './scene'

export type CustomTemplateRecord = {
  id: string
  name: string
  updatedAt: number
  settings: Settings
  /** Uploaded background images live as blobs; remote backgrounds keep their URL in settings. */
  backgroundImage?: Blob
  /** Logo images keyed by the saved overlay id. */
  overlayImages?: Record<string, Blob>
}

export type BrandKitRecord = {
  id: string
  name: string
  updatedAt: number
  colors: { primary: string; secondary: string }
  font: FontId
  watermark: { text: string; position: WatermarkPosition; opacity: number }
  logo?: { blob: Blob; size: MediaSize }
}

export type BrandKitDraft = {
  colors: { primary: string; secondary: string }
  font: FontId
  watermark: { text: string; position: WatermarkPosition; opacity: number }
}

export type ResolvedTemplateAssets = {
  backgroundUrl?: string
  overlayUrls?: Record<string, string>
}

/** Pre-fills a Brand Kit form from the current editor design. */
export function extractBrandKitDraft(settings: Settings): BrandKitDraft {
  const bg = settings.background
  const colors =
    bg.kind === 'gradient'
      ? { primary: bg.from, secondary: bg.to }
      : bg.kind === 'solid'
        ? { primary: bg.color, secondary: bg.color }
        : { primary: GRADIENT_PRESETS[0][0], secondary: GRADIENT_PRESETS[0][1] }

  const textOverlay = settings.overlays.find((o) => o.kind === 'text' || o.kind === 'button')
  const font: FontId = textOverlay ? textOverlay.font : FONTS[0].id

  return {
    colors,
    font,
    watermark: { ...settings.watermark },
  }
}

function resolveLogoSrc(overlay: LogoOverlay, overlayUrls?: Record<string, string>): string {
  const resolved = overlayUrls?.[overlay.id]
  if (resolved !== undefined) return resolved
  return overlay.src.startsWith('blob:') ? '' : overlay.src
}

/**
 * Applies a saved custom template while preserving current screen ids so existing
 * screenshot media stays attached, and assigning fresh UUIDs to template overlays.
 */
export function applyCustomTemplate(
  record: CustomTemplateRecord,
  currentScreens: ScreenSettings[] = [],
  currentOverlays: Overlay[] = [],
  resolvedAssets?: ResolvedTemplateAssets,
): Settings {
  const restored = restoreSettings(record.settings)
  const templateScreens = restored.screens.length ? restored.screens : DEFAULT_SETTINGS.screens
  const count = Math.max(templateScreens.length, currentScreens.length)

  const screens: ScreenSettings[] = Array.from({ length: count }, (_, i) => {
    const src = templateScreens[Math.min(i, templateScreens.length - 1)]
    return { ...src, id: currentScreens[i]?.id ?? crypto.randomUUID() }
  })

  const background =
    restored.background.kind === 'image' && resolvedAssets?.backgroundUrl
      ? { ...restored.background, url: resolvedAssets.backgroundUrl }
      : restored.background

  const overlays: Overlay[] =
    restored.overlays.length > 0
      ? restored.overlays.map((o) => {
          const id = crypto.randomUUID()
          if (o.kind === 'logo') {
            return { ...o, id, src: resolveLogoSrc(o, resolvedAssets?.overlayUrls) }
          }
          return { ...o, id }
        })
      : currentOverlays

  return {
    ...restored,
    screens,
    background,
    overlays,
  }
}

/**
 * Applies a Brand Kit's palette, typography, watermark, and optional logo to the
 * current settings without disturbing screens, layout, or media bindings.
 */
export function applyBrandKit(current: Settings, kit: BrandKitRecord, logoUrl?: string): Settings {
  const angle = current.background.kind === 'gradient' ? current.background.angle : 135

  let overlays: Overlay[] = current.overlays.map((o) => {
    if (o.kind === 'text') return { ...o, font: kit.font }
    if (o.kind === 'button') return { ...o, font: kit.font, fill: kit.colors.primary }
    return o
  })

  if (logoUrl && kit.logo) {
    const logoSize = kit.logo.size
    const existingIndex = overlays.findIndex((o) => o.kind === 'logo')
    if (existingIndex >= 0) {
      overlays = overlays.map((o, i) =>
        i === existingIndex && o.kind === 'logo' ? { ...o, src: logoUrl, size: logoSize } : o,
      )
    } else {
      overlays = [...overlays, { ...newOverlay('logo', { src: logoUrl, size: logoSize }), x: 5, y: 5, width: 12 }]
    }
  }

  return {
    ...current,
    background: {
      kind: 'gradient',
      from: kit.colors.primary,
      to: kit.colors.secondary,
      angle,
    },
    watermark: { ...kit.watermark },
    overlays,
  }
}
