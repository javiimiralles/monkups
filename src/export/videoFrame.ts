const DEFAULT_SEEK_TIMEOUT_MS = 1500

/**
 * Computes the looped playback timestamp inside [0, duration) for an elapsed time in seconds.
 * Exact multiples of `duration` land on the final valid frame instead of snapping back to 0.
 */
export function loopedVideoTime(timeSec: number, duration: number): number {
  if (!Number.isFinite(timeSec) || timeSec <= 0) return 0
  if (!Number.isFinite(duration) || duration <= 0) return 0
  // Avoid landing at exact EOF where some decoders produce an empty frame.
  const maxSafe = Math.max(0, duration - 1 / 60)
  const mod = timeSec % duration
  if (mod === 0) return maxSafe
  return Math.min(mod, maxSafe)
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

/** Seeks `video` to the looped timestamp for `timeSec` and waits for the decoded frame, never hanging. */
export async function seekVideoFrame(
  video: HTMLVideoElement,
  timeSec: number,
  timeoutMs = DEFAULT_SEEK_TIMEOUT_MS,
): Promise<void> {
  video.pause()
  await waitForVideoFrame(video, timeoutMs)
  const target = loopedVideoTime(timeSec, video.duration)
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
