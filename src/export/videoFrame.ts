import { videoTrim } from '../domain/animation'
import type { ScreenSettings } from '../domain/project'

const DEFAULT_SEEK_TIMEOUT_MS = 1500

export type ScreenTrim = Pick<ScreenSettings, 'trimStart' | 'trimEnd'>

/**
 * Computes the looped playback timestamp inside the trimmed range [start, end) (the whole clip by default)
 * for an elapsed time in seconds. Exact multiples of the clip length land on its final valid frame.
 */
export function loopedVideoTime(timeSec: number, duration: number, trim: ScreenTrim = {}): number {
  const { start, end } = videoTrim(duration, trim.trimStart, trim.trimEnd)
  const length = end - start
  if (!Number.isFinite(timeSec) || timeSec <= 0 || length <= 0) return start
  // Avoid landing at exact EOF where some decoders produce an empty frame.
  const maxSafe = Math.max(0, length - 1 / 60)
  const mod = timeSec % length
  return start + (mod === 0 ? maxSafe : Math.min(mod, maxSafe))
}

/** Keeps live (non-export) playback inside the trimmed range; call it on `timeupdate`. */
export function keepInTrim(video: HTMLVideoElement, trim: ScreenTrim): void {
  if (trim.trimStart === undefined && trim.trimEnd === undefined) return
  const { start, end } = videoTrim(video.duration, trim.trimStart, trim.trimEnd)
  if (end <= 0) return
  if (video.currentTime < start || video.currentTime >= end) video.currentTime = start
}

/** Waits until `video` has decoded current frame data (`readyState >= 2`), with a safe timeout fallback. */
export function waitForVideoFrame(video: HTMLVideoElement, timeoutMs = DEFAULT_SEEK_TIMEOUT_MS): Promise<void> {
  if (video.readyState >= 2) return Promise.resolve()
  return new Promise((resolve) => {
    let settled = false
    const done = () => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      video.removeEventListener('loadeddata', done)
      video.removeEventListener('canplay', done)
      video.removeEventListener('error', done)
      resolve()
    }
    const timer = setTimeout(done, timeoutMs)
    video.addEventListener('loadeddata', done, { once: true })
    video.addEventListener('canplay', done, { once: true })
    video.addEventListener('error', done, { once: true })
  })
}

/** Seeks `video` to the looped (and trimmed) timestamp for `timeSec` and waits for the decoded frame, never hanging. */
export async function seekVideoFrame(
  video: HTMLVideoElement,
  timeSec: number,
  timeoutMs = DEFAULT_SEEK_TIMEOUT_MS,
  trim: ScreenTrim = {},
): Promise<void> {
  video.pause()
  await waitForVideoFrame(video, timeoutMs)
  const target = loopedVideoTime(timeSec, video.duration, trim)
  if (Math.abs(video.currentTime - target) < 0.005 && video.readyState >= 2) return

  await new Promise<void>((resolve) => {
    let settled = false
    const done = () => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      video.removeEventListener('seeked', done)
      video.removeEventListener('error', done)
      resolve()
    }
    const timer = setTimeout(done, timeoutMs)
    video.addEventListener('seeked', done, { once: true })
    video.addEventListener('error', done, { once: true })
    try {
      video.currentTime = target
    } catch {
      done()
    }
  })

  if (video.readyState < 2) {
    await waitForVideoFrame(video, timeoutMs)
  }
}
