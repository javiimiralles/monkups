/** Records a tab, window or screen with `getDisplayMedia` + `MediaRecorder`, entirely in the browser. */

export type RecorderEnv = {
  mediaDevices: Pick<MediaDevices, 'getDisplayMedia'> | undefined
  MediaRecorder: typeof MediaRecorder | undefined
}

export type Recording = { stop: () => void }

const MIME_CANDIDATES = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4']

export const browserRecorderEnv = (): RecorderEnv => ({
  mediaDevices: typeof navigator === 'undefined' ? undefined : navigator.mediaDevices,
  MediaRecorder: typeof MediaRecorder === 'undefined' ? undefined : MediaRecorder,
})

export const isScreenRecordingSupported = (env: RecorderEnv): boolean =>
  typeof env.mediaDevices?.getDisplayMedia === 'function' && typeof env.MediaRecorder === 'function'

export const pickMimeType = (isTypeSupported: (type: string) => boolean): string | undefined =>
  MIME_CANDIDATES.find((type) => isTypeSupported(type))

/**
 * Asks the user what to share and starts recording. Resolves `null` when they cancel, deny permission or
 * recording cannot start. `onDone` receives the clip (or `null` when nothing was recorded) once recording stops,
 * either through `stop()` or because the user ended sharing from the browser UI.
 */
export async function startScreenRecording(env: RecorderEnv, onDone: (file: File | null) => void): Promise<Recording | null> {
  let stream: MediaStream
  try {
    stream = await env.mediaDevices!.getDisplayMedia({ video: true, audio: false })
  } catch {
    return null
  }
  const stopTracks = () => stream.getTracks().forEach((t) => t.stop())
  let recorder: MediaRecorder
  try {
    const Recorder = env.MediaRecorder!
    const mimeType = pickMimeType((t) => Recorder.isTypeSupported(t))
    recorder = new Recorder(stream, mimeType ? { mimeType } : {})
  } catch {
    stopTracks()
    return null
  }
  const chunks: Blob[] = []
  const startedAt = Date.now()
  recorder.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data)
  }
  recorder.onstop = async () => {
    stopTracks()
    if (!chunks.length) return onDone(null)
    const type = (recorder.mimeType || chunks[0].type || 'video/webm').split(';')[0]
    const ext = type === 'video/mp4' ? 'mp4' : 'webm'
    let blob = new Blob(chunks, { type })
    if (ext === 'webm') blob = await withWebmDuration(blob, Date.now() - startedAt)
    const stamp = new Date(startedAt).toISOString().replace(/[:.]/g, '-')
    onDone(new File([blob], `screen-recording-${stamp}.${ext}`, { type }))
  }
  const stop = () => {
    if (recorder.state !== 'inactive') recorder.stop()
  }
  stream.getVideoTracks().forEach((t) => t.addEventListener('ended', stop))
  try {
    recorder.start()
  } catch {
    stopTracks()
    return null
  }
  return { stop }
}

// --- WebM duration patch -------------------------------------------------------------------------------
// MediaRecorder writes WebM without a Duration, so <video> reports Infinity and trim/loop/export break.
// Insert one into the Segment Info. Chrome writes no SeekHead/Cues, so shifting the bytes after Info is safe.

const SEGMENT = 0x18538067
const INFO = 0x1549a966
const TIMECODE_SCALE = 0x2ad7b1
const DURATION = 0x4489

/** Reads an EBML variable-length integer at `pos`; `keepMarker` keeps the length bits (element IDs). */
function readVint(b: Uint8Array, pos: number, keepMarker: boolean): { value: number; length: number; unknown: boolean } | null {
  const first = b[pos]
  if (first === undefined || first === 0) return null
  const length = Math.clz32(first) - 23
  if (pos + length > b.length) return null
  let value = keepMarker ? first : first & (0xff >> length)
  let allOnes = value === (0xff >> length)
  for (let i = 1; i < length; i++) {
    value = value * 256 + b[pos + i]
    allOnes &&= b[pos + i] === 0xff
  }
  return { value, length, unknown: !keepMarker && allOnes }
}

/** Encodes `value` as a size vint of exactly `length` bytes, or null when it does not fit. */
function sizeVint(value: number, length: number): number[] | null {
  if (value >= 2 ** (7 * length) - 1) return null
  const out = Array.from({ length }, (_, i) => Math.floor(value / 256 ** (length - 1 - i)) & 0xff)
  out[0] |= 0x80 >> (length - 1)
  return out
}

/** Returns `blob` with a Duration (in milliseconds) added to its WebM Segment Info, or unchanged if it cannot. */
export async function withWebmDuration(blob: Blob, durationMs: number): Promise<Blob> {
  const b = new Uint8Array(await blob.arrayBuffer())
  // EBML header element, then the Segment.
  const header = readVint(b, 0, true)
  if (header?.value !== 0x1a45dfa3) return blob
  const headerSize = readVint(b, 4, false)
  if (!headerSize) return blob
  let pos = 4 + headerSize.length + headerSize.value
  const segId = readVint(b, pos, true)
  if (segId?.value !== SEGMENT) return blob
  const segSizeAt = pos + segId.length
  const segSize = readVint(b, segSizeAt, false)
  if (!segSize) return blob
  pos = segSizeAt + segSize.length
  // Walk the Segment's children to its Info.
  while (pos < b.length) {
    const id = readVint(b, pos, true)
    if (!id) return blob
    const sizeAt = pos + id.length
    const size = readVint(b, sizeAt, false)
    if (!size || size.unknown) return blob
    const body = sizeAt + size.length
    if (id.value !== INFO) {
      pos = body + size.value
      continue
    }
    let scale = 1_000_000
    for (let p = body; p < body + size.value; ) {
      const cid = readVint(b, p, true)
      const csize = cid && readVint(b, p + cid.length, false)
      if (!cid || !csize) return blob
      const cbody = p + cid.length + csize.length
      if (cid.value === DURATION) return blob
      if (cid.value === TIMECODE_SCALE) scale = b.slice(cbody, cbody + csize.value).reduce((v, byte) => v * 256 + byte, 0) || scale
      p = cbody + csize.value
    }
    const duration = new Uint8Array(11)
    duration.set([0x44, 0x89, 0x88])
    new DataView(duration.buffer).setFloat64(3, (durationMs * 1_000_000) / scale)
    const newInfoSize = sizeVint(size.value + duration.length, size.length)
    const newSegSize = segSize.unknown ? b.slice(segSizeAt, segSizeAt + segSize.length) : sizeVint(segSize.value + duration.length, segSize.length)
    if (!newInfoSize || !newSegSize) return blob
    const end = body + size.value
    return new Blob(
      [b.slice(0, segSizeAt), new Uint8Array(newSegSize), b.slice(segSizeAt + segSize.length, sizeAt), new Uint8Array(newInfoSize), b.slice(body, end), duration, b.slice(end)],
      { type: blob.type },
    )
  }
  return blob
}
