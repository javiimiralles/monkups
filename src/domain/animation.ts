import { rotationCss } from './styles.ts'

export type AnimationPreset = 'none' | 'zoom-in' | 'zoom-out' | 'pan-down' | 'tilt' | 'pop' | 'float' | 'focus-zoom'

export type Animation = {
  preset: AnimationPreset
  /** Seconds. */
  duration: number
  /** Zoom focus in percent of the device box. */
  focus: { x: number; y: number }
  /** Focus Zoom target as fractions (0..1) of the canvas; defaults to its center. */
  focusPoint?: { x: number; y: number }
  /** Focus Zoom peak scale; defaults to DEFAULT_FOCUS_ZOOM. */
  focusZoom?: number
}

export const ANIMATION_PRESETS: { id: AnimationPreset; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'zoom-in', label: 'Zoom In' },
  { id: 'zoom-out', label: 'Zoom Out' },
  { id: 'pan-down', label: 'Pan Down' },
  { id: 'tilt', label: 'Tilt' },
  { id: 'pop', label: 'Pop' },
  { id: 'float', label: 'Float' },
  { id: 'focus-zoom', label: 'Focus Zoom' },
]

export const MIN_FOCUS_ZOOM = 1.2
export const MAX_FOCUS_ZOOM = 3
export const DEFAULT_FOCUS_ZOOM = 2
export const DEFAULT_FOCUS_POINT = { x: 0.5, y: 0.5 }

/** Presets that zoom around the focus point. */
export const ZOOM_PRESETS: AnimationPreset[] = ['zoom-in', 'zoom-out', 'pop']

/** Animated offset applied on top of the static design; tx/ty are percent of the device box, angles in degrees. */
export type Pose = { scale: number; tx: number; ty: number; rx: number; ry: number; rz: number }

export const IDENTITY: Pose = { scale: 1, tx: 0, ty: 0, rx: 0, ry: 0, rz: 0 }

/** Per-frame 3D camera & laptop lid deltas applied on top of a realistic device's resting camera pose. */
export type CameraAnimationDelta = {
  /** Horizontal orbit delta in degrees. */
  dAzimuth: number
  /** Vertical orbit delta in degrees. */
  dElevation: number
  /** Vertical FOV delta in degrees. */
  dFov: number
  /** Camera zoom factor (1 = resting framing, > 1 = closer, < 1 = further back). */
  zoom: number
  /** Laptop lid opening delta in degrees (0 = unchanged, negative = more closed; ignored for phone). */
  dLidAngle: number
}

export const CAMERA_ANIMATION_IDENTITY: CameraAnimationDelta = {
  dAzimuth: 0,
  dElevation: 0,
  dFov: 0,
  zoom: 1,
  dLidAngle: 0,
}

const clamp01 = (t: number) => Math.max(0, Math.min(1, t))
const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
const easeOut = (t: number) => 1 - (1 - t) ** 3
const easeOutBack = (t: number) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const ZOOM = 1.6

/** Pose of a preset at normalized time t in [0, 1]. */
export function poseAt(preset: AnimationPreset, t: number): Pose {
  const e = easeInOut(t)
  switch (preset) {
    case 'zoom-in':
      return { ...IDENTITY, scale: lerp(1, ZOOM, e) }
    case 'zoom-out':
      return { ...IDENTITY, scale: lerp(ZOOM, 1, e) }
    case 'pan-down':
      return { ...IDENTITY, scale: 1.5, ty: lerp(25, -25, e) }
    case 'tilt':
      return { ...IDENTITY, rx: lerp(0, 12, e), ry: lerp(0, -20, e), rz: lerp(0, 4, e) }
    case 'pop':
      return { ...IDENTITY, scale: lerp(0.6, 1, easeOutBack(t)) }
    case 'float': {
      // One full sine period, so the loop is seamless.
      const wave = Math.sin(2 * Math.PI * t)
      return { ...IDENTITY, ty: -3 * wave, rz: 1.5 * wave }
    }
    default:
      return IDENTITY
  }
}

/** Real 3D camera animation deltas for realistic 3D devices at normalized time t in [0, 1]. */
export function cameraAnimationAt(preset: AnimationPreset, t: number): CameraAnimationDelta {
  const u = clamp01(t)
  const e = easeInOut(u)
  switch (preset) {
    case 'zoom-in':
      return {
        dAzimuth: lerp(0, -14, e),
        dElevation: lerp(0, 4, e),
        dFov: lerp(0, -4, e),
        zoom: lerp(1, 1.38, e),
        dLidAngle: 0,
      }
    case 'zoom-out':
      return {
        dAzimuth: lerp(14, 0, e),
        dElevation: lerp(4, 0, e),
        dFov: lerp(-4, 0, e),
        zoom: lerp(1.38, 1, e),
        dLidAngle: 0,
      }
    case 'pan-down':
      return {
        dAzimuth: lerp(-6, 6, e),
        dElevation: lerp(22, -14, e),
        dFov: 0,
        zoom: 1.22,
        dLidAngle: 0,
      }
    case 'tilt':
      return {
        dAzimuth: lerp(0, -28, e),
        dElevation: lerp(0, 12, e),
        dFov: lerp(0, 3, e),
        zoom: lerp(1, 0.94, e),
        dLidAngle: 0,
      }
    case 'pop': {
      const eo = easeOut(u)
      return {
        dAzimuth: lerp(-24, 0, eo),
        dElevation: lerp(12, 0, eo),
        dFov: lerp(4, 0, eo),
        zoom: lerp(0.68, 1, easeOutBack(u)),
        dLidAngle: lerp(-34, 0, eo),
      }
    }
    case 'float': {
      // One full periodic orbit: returns cleanly to the resting pose at both t = 0 and t = 1.
      const wave = Math.sin(2 * Math.PI * u)
      const arc = (1 - Math.cos(2 * Math.PI * u)) / 2
      return {
        dAzimuth: 8 * wave,
        dElevation: 4 * arc,
        dFov: 0,
        zoom: 1 - 0.03 * arc,
        dLidAngle: 0,
      }
    }
    default:
      return CAMERA_ANIMATION_IDENTITY
  }
}

export function poseCss(p: Pose): string {
  const rotation = rotationCss({ x: p.rx, y: p.ry, z: p.rz })
  if (p.scale === 1 && !p.tx && !p.ty && rotation === 'none') return 'none'
  const parts = [`translate(${p.tx}%, ${p.ty}%)`, `scale(${p.scale})`]
  if (rotation !== 'none') parts.push(rotation)
  return parts.join(' ')
}

/** Camera over the whole canvas: scale about its top-left corner, then translate by fractions of the canvas. */
export type CanvasCamera = { scale: number; tx: number; ty: number }

export const CANVAS_CAMERA_IDENTITY: CanvasCamera = { scale: 1, tx: 0, ty: 0 }

/** Share of the clip spent zooming in, and again zooming out; the rest holds the full zoom. */
const FOCUS_RAMP = 0.3

/**
 * Canvas camera at normalized time t: Focus Zoom eases in toward its focus point, holds, then eases back out,
 * so the clip starts and ends on the untouched canvas. The pan centers the focus point but stops at the
 * canvas edges, so nothing outside the canvas ever shows. Every other preset leaves the canvas still.
 */
export function canvasCameraAt(animation: Animation, t: number): CanvasCamera {
  if (animation.preset !== 'focus-zoom') return CANVAS_CAMERA_IDENTITY
  const u = clamp01(t)
  const amount = easeInOut(clamp01(Math.min(u, 1 - u) / FOCUS_RAMP))
  if (amount === 0) return CANVAS_CAMERA_IDENTITY
  const focus = animation.focusPoint ?? DEFAULT_FOCUS_POINT
  const scale = lerp(1, Math.max(1, animation.focusZoom ?? DEFAULT_FOCUS_ZOOM), amount)
  // Map the focus to the center (s * f + t = 0.5), keeping the canvas covering the frame (1 - s <= t <= 0).
  const pan = (f: number) => Math.min(0, Math.max(1 - scale, 0.5 - scale * clamp01(f)))
  return { scale, tx: pan(focus.x), ty: pan(focus.y) }
}

/** CSS transform for a canvas camera; pair it with `transform-origin: 0 0` on a wrapper the size of the canvas. */
export function canvasCameraCss(c: CanvasCamera): string {
  if (c.scale === 1 && !c.tx && !c.ty) return 'none'
  return `translate(${c.tx * 100}%, ${c.ty * 100}%) scale(${c.scale})`
}

/** Normalized sample times for an animation rendered at `fps`, both ends included. */
export function frameTimes(duration: number, fps: number): number[] {
  const n = Math.max(2, Math.round(duration * fps))
  return Array.from({ length: n }, (_, i) => i / (n - 1))
}

export const MIN_VIDEO_DURATION = 1
export const MAX_VIDEO_DURATION = 30
export const DEFAULT_VIDEO_DURATION = 4

/** Shortest trimmed clip, so start always stays before end. */
export const MIN_TRIM_LENGTH = 0.1

/** Clamps optional trim bounds to 0 <= start < end <= duration; omitted bounds mean the full clip. */
export function videoTrim(duration: number, trimStart?: number, trimEnd?: number): { start: number; end: number } {
  if (!Number.isFinite(duration) || duration <= 0) return { start: 0, end: 0 }
  const min = Math.min(MIN_TRIM_LENGTH, duration)
  const pick = (v: number | undefined, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
  const end = Math.min(duration, Math.max(min, pick(trimEnd, duration)))
  const start = Math.min(end - min, Math.max(0, pick(trimStart, 0)))
  return { start, end }
}

/**
 * Effective duration in seconds for preview and video export.
 * Active animation presets use `animation.duration`; when `preset === 'none'` and video screens are loaded,
 * uses the longest video duration clamped to [MIN_VIDEO_DURATION, MAX_VIDEO_DURATION].
 */
export function effectiveDuration(animation: Animation, videoDurations: number[]): number {
  if (animation.preset !== 'none') return animation.duration
  const valid = videoDurations.filter((d) => Number.isFinite(d) && d > 0)
  if (!valid.length) return animation.duration
  const clamped = Math.min(MAX_VIDEO_DURATION, Math.max(MIN_VIDEO_DURATION, Math.max(...valid)))
  return Math.round(clamped * 10) / 10
}
