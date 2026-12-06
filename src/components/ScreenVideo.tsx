import { useEffect, useRef, type CSSProperties } from 'react'
import { DISPLAY_RATIO, beforeCapture, beforeFrame } from '../export/captureHooks'
import { videoTrim } from '../domain/animation'
import { keepInTrim, seekVideoFrame, waitForVideoFrame, type ScreenTrim } from '../export/videoFrame'

type Props = {
  src: string
  alt: string
  /** Normalized animation/preview playhead in [0, 1], or null during normal editing. */
  playhead: number | null
  /** Optional screenshot/video framing styles (object-fit, object-position, zoom). */
  style?: CSSProperties
  /** Video trim; playback and export loop inside it. */
  trim?: ScreenTrim
}

function paintSnapshot(video: HTMLVideoElement, canvas: HTMLCanvasElement, pixelRatio: number) {
  const vw = video.videoWidth
  const vh = video.videoHeight
  if (!vw || !vh || video.readyState < 2) return
  const cssW = video.offsetWidth || canvas.offsetWidth
  const cssH = video.offsetHeight || canvas.offsetHeight
  // Preserve native video aspect ratio so CSS object-fit: cover + object-position: top matches live video.
  const coverScale =
    cssW > 0 && cssH > 0
      ? Math.min(1, Math.max((cssW * pixelRatio) / vw, (cssH * pixelRatio) / vh))
      : Math.min(1, 1920 / Math.max(vw, vh))
  const w = Math.max(1, Math.round(vw * coverScale))
  const h = Math.max(1, Math.round(vh * coverScale))
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.drawImage(video, 0, 0, w, h)
}

/**
 * Renders a video screen inside a 2D device frame.
 * Plays smoothly while editing; during still-image or video export, swaps in a sibling `<canvas>`
 * painted with the exact seeked frame so DOM rasterization captures crisp pixels without touching `<video>`.
 */
export function ScreenVideo({ src, alt, playhead, style, trim = {} }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const capturingRef = useRef(false)
  const ratioRef = useRef(DISPLAY_RATIO)
  const playheadRef = useRef<number | null>(playhead)
  const prevPlayheadRef = useRef<number | null>(playhead)
  playheadRef.current = playhead
  const trimRef = useRef(trim)
  trimRef.current = trim

  useEffect(() => {
    const offCapture = beforeCapture(async (pixelRatio, capturing) => {
      const video = videoRef.current
      const canvas = canvasRef.current
      if (!video || !canvas) return
      capturingRef.current = capturing
      ratioRef.current = pixelRatio
      if (capturing) {
        video.pause()
        await waitForVideoFrame(video)
        paintSnapshot(video, canvas, pixelRatio)
        video.style.display = 'none'
        canvas.style.display = 'block'
      } else {
        canvas.style.display = 'none'
        video.style.display = ''
        if (playheadRef.current === null) {
          video.play().catch(() => {})
        }
      }
    })

    const offFrame = beforeFrame(async (timeSec) => {
      const video = videoRef.current
      const canvas = canvasRef.current
      if (!video || !canvas) return
      await seekVideoFrame(video, timeSec, undefined, trimRef.current)
      paintSnapshot(video, canvas, ratioRef.current)
    })

    return () => {
      offCapture()
      offFrame()
    }
  }, [])

  useEffect(() => {
    if (!capturingRef.current && playheadRef.current === null) {
      videoRef.current?.play().catch(() => {})
    }
  }, [src])

  useEffect(() => {
    const prev = prevPlayheadRef.current
    prevPlayheadRef.current = playhead
    const video = videoRef.current
    if (!video || capturingRef.current) return
    if (prev === null && playhead !== null) {
      try {
        video.currentTime = videoTrim(video.duration, trimRef.current.trimStart, trimRef.current.trimEnd).start
      } catch {
        // Ignore seek failures before metadata is ready.
      }
      video.play().catch(() => {})
    } else if (playhead !== null && playhead >= 1) {
      video.pause()
    } else if (prev !== null && playhead === null) {
      video.play().catch(() => {})
    }
  }, [playhead])

  return (
    <>
      <video
        ref={videoRef}
        src={src}
        aria-label={alt}
        className="media"
        style={style}
        data-capture-ignore="true"
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        onTimeUpdate={(e) => {
          if (!capturingRef.current) keepInTrim(e.currentTarget, trimRef.current)
        }}
      />
      <canvas ref={canvasRef} className="media" aria-hidden="true" style={{ ...style, display: 'none' }} />
    </>
  )
}
