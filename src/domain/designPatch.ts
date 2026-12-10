import { z } from 'zod'
import { ANIMATION_PRESETS, MAX_FOCUS_ZOOM, MIN_FOCUS_ZOOM } from './animation.ts'
import { DEVICES } from './devices.ts'
import { LAYOUT_PRESETS } from './layout.ts'
import { FONTS, newOverlay, type Overlay } from './overlays.ts'
import { MAX_SCREENS, newScreen, type MediaSize, type Settings } from './project.ts'
import { MAX_PANELS, PATTERNS, RATIOS, SCENES } from './scene.ts'
import { FRAME_STYLES } from './styles.ts'
import { ANGLE_PRESETS, DEVICE_COLORS } from '../render3d/angles.ts'

const oneOf = <T extends string>(values: readonly T[]) => z.enum(values as [T, ...T[]])
const ids = <T extends string>(list: readonly { id: T }[]) => oneOf(list.map((x) => x.id))

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'a #rrggbb colour')
const percent = z.number().min(0).max(100)
const localeCode = z
  .string()
  .min(1)
  .max(16)
  .regex(/^[A-Za-z0-9_-]+$/, 'letters, digits, - and _')

const screen = z.strictObject({
  deviceId: ids(DEVICES).describe('Device frame; *-3d are realistic 3D models that use angle, color, camera and lidAngle'),
  dx: z.number().min(-60).max(60).optional().describe('Offset from the layout slot, % of stage width'),
  dy: z.number().min(-60).max(60).optional().describe('Offset from the layout slot, % of stage height'),
  scale: z.number().min(0.2).max(2).optional().describe('Size relative to the layout slot'),
  angle: oneOf(ANGLE_PRESETS).optional(),
  color: oneOf(DEVICE_COLORS).optional(),
  orientation: z
    .enum(['portrait', 'landscape'])
    .optional()
    .describe('Orientation of phone, tablet, and 3D phone frames (portrait default)'),
  camera: z
    .strictObject({
      azimuth: z.number().min(-180).max(180),
      elevation: z.number().min(-80).max(85),
    })
    .optional()
    .describe('Custom 3D camera orbit angles in degrees; overrides the angle preset'),
  lidAngle: z
    .number()
    .min(0)
    .max(140)
    .optional()
    .describe('Laptop 3D lid opening angle in degrees (0 = closed, 90 = upright, 106 = default)'),
  browserUrl: z.string().max(120).optional().describe('URL shown in the address bar of browser frames'),
  browserTitle: z
    .string()
    .max(80)
    .optional()
    .describe('Tab title shown in Chrome browser frames or window title in macOS/Windows desktop frames'),
  mediaFit: z.enum(['cover', 'contain']).optional().describe('How the screenshot fills the screen: cover or contain'),
  mediaPosX: percent.optional().describe('Horizontal focal position of the screenshot, 0-100%'),
  mediaPosY: percent.optional().describe('Vertical focal position of the screenshot, 0-100%'),
  mediaZoom: z.number().min(1).max(3).optional().describe('Screenshot zoom factor, 1-3x'),
  trimStart: z.number().min(0).optional().describe('Video screens: trim start in seconds (default 0)'),
  trimEnd: z.number().min(0).optional().describe('Video screens: trim end in seconds (default full clip)'),
})

const overlayPlacement = {
  /** Existing overlay to update; omit to add a new one. */
  id: z.string().optional().describe('Id of an existing overlay to update; omit to add a new one'),
  x: percent.optional().describe('Left edge, % of stage width'),
  y: percent.optional().describe('Top edge, % of stage height'),
  width: z.number().min(1).max(100).optional().describe('% of stage width'),
  rotation: z.number().min(-180).max(180).optional(),
  opacity: percent.optional(),
}

const textStyle = {
  ...overlayPlacement,
  text: z.string().max(200).optional(),
  font: ids(FONTS).optional(),
  size: z.number().min(0.5).max(20).optional().describe('Font size, % of stage width'),
  weight: z.number().int().min(100).max(900).optional(),
  italic: z.boolean().optional(),
  color: color.optional(),
  align: z.enum(['left', 'center', 'right']).optional(),
  lineHeight: z.number().min(0.6).max(3).optional(),
  letterSpacing: z.number().min(-0.2).max(1).optional().describe('In em'),
  uppercase: z.boolean().optional(),
  translations: z
    .record(localeCode, z.string().max(200))
    .optional()
    .describe('Localized text overrides keyed by locale code (e.g. { "es": "Descarga ya" })'),
}

const overlay = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('text'), ...textStyle }),
  z.strictObject({
    kind: z.literal('button'),
    ...textStyle,
    fill: color.optional(),
    radius: z.number().min(0).max(10).optional().describe('In em'),
    padX: z.number().min(0).max(6).optional().describe('In em'),
    padY: z.number().min(0).max(6).optional().describe('In em'),
    border: z.number().min(0).max(1).optional().describe('In em'),
  }),
  z.strictObject({
    kind: z.literal('redact'),
    ...overlayPlacement,
    height: z.number().min(1).max(100).optional().describe('% of stage height'),
    mode: z.enum(['blur', 'pixelate', 'solid']).optional(),
    intensity: z.number().min(1).max(30).optional().describe('Blur or mosaic strength'),
    color: color.optional().describe('Solid fill or tint colour'),
    radius: z.number().min(0).max(120).optional().describe('Corner radius in stage pixels'),
  }),
  z.strictObject({
    kind: z.literal('arrow'),
    ...overlayPlacement,
    height: z.number().min(1).max(100).optional().describe('% of stage height'),
    color: color.optional(),
    strokeWidth: z.number().min(1).max(12).optional(),
    curve: z.number().min(-50).max(50).optional().describe('Quadratic curve bend (-50..50)'),
    head: z.enum(['end', 'both', 'none']).optional(),
  }),
  z.strictObject({
    kind: z.literal('callout'),
    ...overlayPlacement,
    height: z.number().min(1).max(100).optional().describe('% of stage height'),
    shape: z.enum(['rect', 'ellipse']).optional(),
    color: color.optional().describe('Stroke colour'),
    strokeWidth: z.number().min(1).max(12).optional(),
    fill: color.optional(),
    fillOpacity: percent.optional(),
    radius: z.number().min(0).max(120).optional().describe('Corner radius in stage pixels for rectangles'),
  }),
  z.strictObject({
    kind: z.literal('step'),
    ...overlayPlacement,
    step: z.number().int().min(1).max(99).optional().describe('Step number displayed inside the circular badge'),
    fill: color.optional().describe('Badge background colour'),
    color: color.optional().describe('Badge number colour'),
  }),
  z.strictObject({
    kind: z.literal('highlight'),
    ...overlayPlacement,
    height: z.number().min(1).max(100).optional().describe('% of stage height'),
    color: color.optional().describe('Highlighter fill colour'),
    radius: z.number().min(0).max(120).optional().describe('Corner radius in stage pixels'),
  }),
])

/** What an assistant may change in a design. Images (screens' media, image backgrounds, logos) stay with the user. */
export const DesignPatchSchema = z.strictObject({
  screens: z
    .array(screen)
    .min(1)
    .max(MAX_SCREENS)
    .optional()
    .describe('All screens in order; screen i keeps the image of current screen i, extra current screens are removed'),
  layout: z.strictObject({ preset: ids(LAYOUT_PRESETS), gap: z.number().min(0).max(20) }).optional(),
  ratio: ids(RATIOS).optional(),
  panels: z
    .number()
    .int()
    .min(1)
    .max(MAX_PANELS)
    .optional()
    .describe(
      'Number of side-by-side panoramic panels (1-10) sharing one continuous canvas; image export slices them into separate frames (ideal for multi-panel App Store screenshot sets)',
    ),
  locales: z
    .array(localeCode)
    .max(20)
    .refine((list) => new Set(list).size === list.length, 'Each locale may appear once')
    .optional()
    .describe('Extra text language codes (e.g. ["es", "fr"]); empty array disables localized texts'),
  baseLocale: localeCode
    .optional()
    .describe('Folder/label name for the base language when exporting localized sets (default "default")'),
  radius: z.number().min(0).max(120).optional().describe('Corner radius of screenshot, browser, and desktop window frames'),
  frameStyle: ids(FRAME_STYLES).optional(),
  rotation: z
    .strictObject({ x: z.number().min(-60).max(60), y: z.number().min(-60).max(60), z: z.number().min(-180).max(180) })
    .optional()
    .describe('3D tilt of the flat frames, in degrees'),
  shadow: z.strictObject({ mode: z.enum(['none', 'spread', 'hug']), opacity: percent }).optional(),
  background: z
    .discriminatedUnion('kind', [
      z.strictObject({ kind: z.literal('transparent') }),
      z.strictObject({ kind: z.literal('solid'), color }),
      z.strictObject({ kind: z.literal('gradient'), from: color, to: color, angle: z.number().min(0).max(360) }),
      z.strictObject({
        kind: z.literal('mesh'),
        base: color,
        colors: z.tuple([color, color, color, color]),
        angle: z.number().min(0).max(360).optional(),
      }),
    ])
    .optional(),
  pattern: z
    .strictObject({
      kind: ids(PATTERNS),
      opacity: percent,
      scale: z.number().min(16).max(96),
      color,
    })
    .optional()
    .describe('Geometric background pattern overlaid on the background'),
  grain: percent.optional().describe('Photographic film grain intensity, 0-100%'),
  scene: z.strictObject({ kind: ids(SCENES), opacity: percent }).optional().describe('Light and shadow effect'),
  watermark: z
    .strictObject({ text: z.string().max(80), position: z.enum(['bottom-right', 'bottom-left', 'top-right', 'top-left']), opacity: percent })
    .optional(),
  animation: z
    .strictObject({
      preset: ids(ANIMATION_PRESETS),
      duration: z.number().min(1).max(20),
      focus: z.strictObject({ x: percent, y: percent }),
      focusPoint: z
        .strictObject({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) })
        .optional()
        .describe('Focus Zoom target as fractions (0-1) of the canvas, e.g. a button to zoom into'),
      focusZoom: z.number().min(MIN_FOCUS_ZOOM).max(MAX_FOCUS_ZOOM).optional().describe('Focus Zoom peak scale'),
    })
    .optional(),
  overlays: z
    .array(overlay)
    .max(20)
    .refine((list) => {
      const ids = list.flatMap((o) => (o.id ? [o.id] : []))
      return new Set(ids).size === ids.length
    }, 'Each overlay id may appear once')
    .optional()
    .describe('All text, button, and annotation overlays, bottom to top; listed ids are updated, missing ones removed. Logos are kept'),
})

export type DesignPatch = z.infer<typeof DesignPatchSchema>

/** The design with the patch applied; omitted keys keep their current value. */
export function applyDesignPatch(current: Settings, patch: DesignPatch): Settings {
  const { screens, overlays, ...rest } = patch
  const byId = new Map(current.overlays.map((o) => [o.id, o]))
  return {
    ...current,
    ...rest,
    screens: screens
      ? screens.map((s, i) => {
          const next = { ...(current.screens[i] ?? newScreen(s.deviceId)), ...s }
          // Switching to a named angle preset without specifying custom camera clears stale custom angles.
          if (s.angle !== undefined && s.camera === undefined) delete next.camera
          return next
        })
      : current.screens,
    overlays: overlays
      ? [
          ...current.overlays.filter((o) => o.kind === 'logo'),
          ...overlays.map(({ id, ...o }) => {
            const existing = id ? byId.get(id) : undefined
            // An id that names a logo or an overlay of the other kind starts a fresh overlay.
            const base = existing?.kind === o.kind ? existing : newOverlay(o.kind)
            return { ...base, ...o } as Overlay
          }),
        ]
      : current.overlays,
  }
}

/** The design as an assistant sees it: no blob URLs, and which screens hold an image of which size. */
export function describeDesign(settings: Settings, media: Record<string, { size: MediaSize }>) {
  const { background: bg } = settings
  return {
    ...settings,
    screens: settings.screens.map((s) => {
      const size = media[s.id]?.size
      return { ...s, image: size ? `${size.width}x${size.height}` : null }
    }),
    background: bg.kind === 'image' ? { kind: 'image' as const, blur: bg.blur, note: 'user image, not editable' } : bg,
    overlays: settings.overlays.map((o) =>
      o.kind === 'logo' ? { id: o.id, kind: o.kind, x: o.x, y: o.y, width: o.width, note: 'user logo, kept' } : o,
    ),
  }
}
