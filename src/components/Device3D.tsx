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
  type Orientation,
  type ScreenFraming,
} from '../render3d/angles'
import type { DeviceRenderer, RenderOptions } from '../render3d/renderer'
import { DISPLAY_RATIO, beforeCapture, beforeFrame } from '../export/captureHooks'
import { keepInTrim, seekVideoFrame, waitForVideoFrame, type ScreenTrim } from '../export/videoFrame'
import type { MediaKind } from '../state/editorStore'

type Props = {
  model: DeviceModel
  angle: AnglePreset
  color: DeviceColor
  /** Phone 3D orientation ('portrait' default; 'landscape' rotates the 3D phone 90°). */
  orientation?: Orientation
  /** Custom 3D camera orbit angles in degrees; omitted falls back to `angle` preset. */
  camera?: { azimuth: number; elevation: number }
  /** Laptop 3D lid opening angle in degrees; defaults to 106. */
  lidAngle?: number
  /** Active animation preset for true 3D camera animation. */
  animationPreset?: AnimationPreset
  /** Normalized playhead in [0, 1] while previewing or exporting; null during normal editing. */
  playhead?: number | null
  /** Blob URL of the screenshot or video shown on the device screen. */
  src?: string
  /** Whether `src` is an image or a video. */
  mediaKind?: MediaKind
  /** Optional screenshot or video framing (fit, focal offset, zoom). */
  mediaFit?: ScreenFraming['fit']
  mediaPosX?: number
  mediaPosY?: number
  mediaZoom?: number
  /** Video trim; playback and export loop inside it. */
  trim?: ScreenTrim
  /** Size in stage pixels; the canvas fills it. */
  width: number
  height: number
}

type VideoWithFrameCallback = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: () => void) => number
  cancelVideoFrameCallback?: (handle: number) => void
}

/**
 * A realistic device drawn by three.js into a transparent canvas, so backgrounds, scenes and overlays
 * stay DOM layers. three.js loads on first use. Exports re-render it at their pixel ratio through `beforeCapture`,
 * and video screens seek + redraw per frame through `beforeFrame`.
 *
 * Redraws run inside `useLayoutEffect` so synchronous React updates (`flushSync` in video export) paint
 * the updated 3D WebGL camera frame before DOM rasterization reads the canvas.
 */
export function Device3D({
  model,
  angle,
  color,
  orientation,
  camera,
  lidAngle,
  animationPreset = 'none',
  playhead = null,
  src,
  mediaKind,
  mediaFit,
  mediaPosX,
  mediaPosY,
  mediaZoom,
  trim = {},
  width,
  height,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const live = useRef({
    renderer: null as DeviceRenderer | null,
    screen: null as HTMLImageElement | HTMLVideoElement | null,
    video: null as HTMLVideoElement | null,
    ratio: DISPLAY_RATIO,
    capturing: false,
    rendererReady: Promise.resolve(),
    screenReady: Promise.resolve(),
    stopLoop: null as (() => void) | null,
  })
  const trimRef = useRef(trim)
  trimRef.current = trim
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
  const opts = useRef<Omit<RenderOptions, 'screen' | 'pixelRatio' | 'forceTextureUpdate'>>({
    model,
    angle,
    color,
    orientation,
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
    orientation,
    camera: renderCamera,
    lidAngle: renderLidAngle,
    zoom: renderZoom,
    stableBounds,
    framing,
    width,
    height,
  }
  const playheadRef = useRef<number | null>(playhead)
  const prevPlayheadRef = useRef<number | null>(playhead)
  playheadRef.current = playhead

  const draw = (forceTextureUpdate = false) => {
    const l = live.current
    l.renderer?.render({
      ...opts.current,
      screen: l.screen,
      forceTextureUpdate,
      pixelRatio: l.ratio,
    })
  }

  const stopVideoLoop = () => {
    live.current.stopLoop?.()
    live.current.stopLoop = null
  }

  const startVideoLoop = (video: HTMLVideoElement) => {
    stopVideoLoop()
    let active = true
    const v = video as VideoWithFrameCallback
    const useRVFC = typeof v.requestVideoFrameCallback === 'function'
    let handle = 0

    const tick = () => {
      if (!active || live.current.capturing || live.current.video !== video) return
      if (video.readyState >= 2) draw(true)
      schedule()
    }
    const schedule = () => {
      if (!active) return
      handle = useRVFC ? v.requestVideoFrameCallback!(tick) : requestAnimationFrame(tick)
    }
    schedule()

    live.current.stopLoop = () => {
      active = false
      if (useRVFC) v.cancelVideoFrameCallback?.(handle)
      else cancelAnimationFrame(handle)
    }
  }

  useEffect(() => {
    const l = live.current
    let disposed = false
    l.rendererReady = import('../render3d/renderer').then(({ createDeviceRenderer }) => {
      if (disposed) return
      l.renderer = createDeviceRenderer(canvasRef.current!)
      draw(Boolean(l.video))
    })
    const offCapture = beforeCapture(async (ratio, capturing) => {
      l.capturing = capturing
      await Promise.all([l.rendererReady, l.screenReady])
      if (disposed) return
      l.ratio = ratio
      if (l.video) {
        if (capturing) {
          stopVideoLoop()
          l.video.pause()
          await waitForVideoFrame(l.video)
          draw(true)
        } else {
          draw(true)
          if (playheadRef.current === null) {
            l.video.play().catch(() => {})
            startVideoLoop(l.video)
          }
        }
      } else {
        draw()
      }
    })
    const offFrame = beforeFrame(async (timeSec) => {
      if (disposed || !l.video) return
      await Promise.all([l.rendererReady, l.screenReady])
      if (disposed || !l.video) return
      await seekVideoFrame(l.video, timeSec, undefined, trimRef.current)
      draw(true)
    })
    return () => {
      disposed = true
      stopVideoLoop()
      offCapture()
      offFrame()
      // Releases the WebGL context, so removed devices never count against the browser's context limit.
      l.renderer?.dispose()
      l.renderer = null
    }
  }, [])

  useEffect(() => {
    const l = live.current
    stopVideoLoop()
    if (!src) {
      l.screen = null
      l.video = null
      l.screenReady = Promise.resolve()
      draw()
      return
    }
    let stale = false
    if (mediaKind === 'video') {
      const video = document.createElement('video')
      video.muted = true
      video.loop = true
      video.playsInline = true
      video.preload = 'auto'
      video.src = src
      video.ontimeupdate = () => {
        if (!l.capturing) keepInTrim(video, trimRef.current)
      }
      l.video = video
      l.screenReady = waitForVideoFrame(video).then(() => {
        if (stale) return
        l.screen = video
        draw(true)
        if (!l.capturing && playheadRef.current === null) {
          video.play().catch(() => {})
          startVideoLoop(video)
        }
      })
      return () => {
        stale = true
        stopVideoLoop()
        if (l.video === video) l.video = null
        if (l.screen === video) l.screen = null
        video.pause()
        video.removeAttribute('src')
        video.load()
      }
    }

    l.video = null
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
  }, [src, mediaKind])

  useEffect(() => {
    const prev = prevPlayheadRef.current
    prevPlayheadRef.current = playhead
    const l = live.current
    if (l.capturing || !l.video) return
    if (prev === null && playhead !== null) {
      try {
        l.video.currentTime = 0
      } catch {
        // Ignore seek failures before metadata is ready.
      }
      l.video.play().catch(() => {})
      startVideoLoop(l.video)
    } else if (playhead !== null && playhead >= 1) {
      l.video.pause()
      draw(true)
    } else if (prev !== null && playhead === null) {
      l.video.play().catch(() => {})
      startVideoLoop(l.video)
    }
  }, [playhead])

  useLayoutEffect(() => {
    draw(Boolean(live.current.video))
  }, [
    model,
    angle,
    color,
    orientation,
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
