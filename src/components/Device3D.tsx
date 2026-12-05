import { useEffect, useLayoutEffect, useRef } from 'react'
import { cameraAnimationAt, type AnimationPreset } from '../domain/animation'
import {
  DEFAULT_LID_ANGLE,
  clampLidAngle,
  presetAngles,
  type AnglePreset,
  type CameraAngles,
  type DeviceColor,
  type DeviceModel,
  type ScreenFraming,
} from '../render3d/angles'
import type { DeviceRenderer, RenderOptions } from '../render3d/renderer'
import { DISPLAY_RATIO, beforeCapture } from '../export/captureHooks'

type Props = {
  model: DeviceModel
  angle: AnglePreset
  color: DeviceColor
  /** Custom 3D camera orbit angles in degrees; omitted falls back to `angle` preset. */
  camera?: { azimuth: number; elevation: number }
  /** Laptop 3D lid opening angle in degrees; defaults to 106. */
  lidAngle?: number
  /** Active animation preset for true 3D camera animation. */
  animationPreset?: AnimationPreset
  /** Normalized playhead in [0, 1] while previewing or exporting; null when static. */
  playhead?: number | null
  /** Blob URL of the screenshot shown on the device screen. */
  src?: string
  /** Optional screenshot framing (fit, focal offset, zoom). */
  mediaFit?: ScreenFraming['fit']
  mediaPosX?: number
  mediaPosY?: number
  mediaZoom?: number
  /** Size in stage pixels; the canvas fills it. */
  width: number
  height: number
}

/**
 * A realistic device drawn by three.js into a transparent canvas, so backgrounds, scenes and overlays
 * stay DOM layers. three.js loads on first use. Exports re-render it at their pixel ratio through `beforeCapture`.
 *
 * Redraws run inside `useLayoutEffect` so synchronous React updates (`flushSync` in video export) paint
 * the updated 3D WebGL camera frame before DOM rasterization reads the canvas.
 */
export function Device3D({
  model,
  angle,
  color,
  camera,
  lidAngle,
  animationPreset = 'none',
  playhead = null,
  src,
  mediaFit,
  mediaPosX,
  mediaPosY,
  mediaZoom,
  width,
  height,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const live = useRef({
    renderer: null as DeviceRenderer | null,
    screen: null as HTMLImageElement | null,
    ratio: DISPLAY_RATIO,
    rendererReady: Promise.resolve(),
    screenReady: Promise.resolve(),
  })
  const animated = playhead !== null && animationPreset !== 'none'
  const preset = presetAngles(model, angle)
  const baseCamera: CameraAngles = {
    azimuth: camera?.azimuth ?? preset.azimuth,
    elevation: camera?.elevation ?? preset.elevation,
    fov: preset.fov,
  }
  const baseLidAngle = lidAngle ?? DEFAULT_LID_ANGLE

  let renderCamera: CameraAngles = baseCamera
  let renderLidAngle = baseLidAngle
  let renderZoom = 1
  let stableBounds: RenderOptions['stableBounds']

  if (animated) {
    const delta = cameraAnimationAt(animationPreset, playhead)
    renderCamera = {
      azimuth: baseCamera.azimuth + delta.dAzimuth,
      elevation: baseCamera.elevation + delta.dElevation,
      fov: (baseCamera.fov ?? preset.fov) + delta.dFov,
    }
    renderLidAngle = clampLidAngle(baseLidAngle + delta.dLidAngle)
    renderZoom = delta.zoom
    stableBounds = { camera: baseCamera, lidAngle: baseLidAngle }
  }

  const framing: ScreenFraming = { fit: mediaFit, posX: mediaPosX, posY: mediaPosY, zoom: mediaZoom }
  const opts = useRef<Omit<RenderOptions, 'screen' | 'pixelRatio'>>({
    model,
    angle,
    color,
    camera: renderCamera,
    lidAngle: renderLidAngle,
    zoom: renderZoom,
    stableBounds,
    framing,
    width,
    height,
  })
  opts.current = {
    model,
    angle,
    color,
    camera: renderCamera,
    lidAngle: renderLidAngle,
    zoom: renderZoom,
    stableBounds,
    framing,
    width,
    height,
  }
  const draw = () => {
    const l = live.current
    l.renderer?.render({ ...opts.current, screen: l.screen, pixelRatio: l.ratio })
  }

  useEffect(() => {
    const l = live.current
    let disposed = false
    l.rendererReady = import('../render3d/renderer').then(({ createDeviceRenderer }) => {
      if (disposed) return
      l.renderer = createDeviceRenderer(canvasRef.current!)
      draw()
    })
    const off = beforeCapture(async (ratio) => {
      await Promise.all([l.rendererReady, l.screenReady])
      l.ratio = ratio
      draw()
    })
    return () => {
      disposed = true
      off()
      // Releases the WebGL context, so removed devices never count against the browser's context limit.
      l.renderer?.dispose()
      l.renderer = null
    }
  }, [])

  useEffect(() => {
    const l = live.current
    if (!src) {
      l.screen = null
      l.screenReady = Promise.resolve()
      draw()
      return
    }
    let stale = false
    // Decoded images upload reliably; see RenderOptions.screen.
    const img = new Image()
    img.src = src
    l.screenReady = img
      .decode()
      .catch(() => {})
      .then(() => {
        if (stale) return
        l.screen = img
        draw()
      })
    return () => {
      stale = true
    }
  }, [src])

  useLayoutEffect(draw, [
    model,
    angle,
    color,
    renderCamera.azimuth,
    renderCamera.elevation,
    renderCamera.fov,
    renderLidAngle,
    renderZoom,
    animated,
    baseCamera.azimuth,
    baseCamera.elevation,
    baseLidAngle,
    mediaFit,
    mediaPosX,
    mediaPosY,
    mediaZoom,
    width,
    height,
  ])

  return <canvas ref={canvasRef} className="device-3d" style={{ width, height, display: 'block' }} />
}
