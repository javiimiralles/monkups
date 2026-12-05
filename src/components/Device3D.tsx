import { useEffect, useRef } from 'react'
import type { AnglePreset, DeviceColor, DeviceModel } from '../render3d/angles'
import type { DeviceRenderer } from '../render3d/renderer'
import { DISPLAY_RATIO, beforeCapture, beforeFrame } from '../export/captureHooks'
import { seekVideoFrame, waitForVideoFrame } from '../export/videoFrame'
import type { MediaKind } from '../state/editorStore'

type Props = {
  model: DeviceModel
  angle: AnglePreset
  color: DeviceColor
  /** Blob URL of the screenshot or video shown on the device screen. */
  src?: string
  /** Whether `src` is an image or a video. */
  mediaKind?: MediaKind
  /** Normalized animation/preview playhead in [0, 1], or null during normal editing. */
  playhead?: number | null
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
 */
export function Device3D({ model, angle, color, src, mediaKind, playhead = null, width, height }: Props) {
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
  const opts = useRef({ model, angle, color, width, height })
  opts.current = { model, angle, color, width, height }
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
      await seekVideoFrame(l.video, timeSec)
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

  useEffect(() => {
    draw(Boolean(live.current.video))
  }, [model, angle, color, width, height])

  return <canvas ref={canvasRef} className="device-3d" style={{ width, height, display: 'block' }} />
}
