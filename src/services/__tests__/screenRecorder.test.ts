import { describe, expect, it, vi } from 'vitest'
import {
  isScreenRecordingSupported,
  pickMimeType,
  startScreenRecording,
  withWebmDuration,
  type RecorderEnv,
} from '../screenRecorder'

class FakeTrack extends EventTarget {
  stopped = false
  stop() {
    this.stopped = true
  }
}

class FakeStream {
  tracks = [new FakeTrack()]
  getTracks() {
    return this.tracks
  }
  getVideoTracks() {
    return this.tracks
  }
}

class FakeRecorder {
  static supported = ['video/webm;codecs=vp8', 'video/webm']
  static isTypeSupported = (type: string) => FakeRecorder.supported.includes(type)
  static last: FakeRecorder
  state: 'inactive' | 'recording' = 'inactive'
  ondataavailable: ((e: { data: Blob }) => void) | null = null
  onstop: (() => void) | null = null
  chunks: Blob[] = [new Blob(['ab']), new Blob(['cd'])]
  constructor(
    public stream: FakeStream,
    public options: { mimeType?: string },
  ) {
    FakeRecorder.last = this
  }
  get mimeType() {
    return this.options.mimeType ?? ''
  }
  start() {
    this.state = 'recording'
  }
  stop() {
    if (this.state === 'inactive') return
    this.state = 'inactive'
    this.chunks.forEach((data) => this.ondataavailable?.({ data }))
    this.onstop?.()
  }
}

function env(overrides: Partial<RecorderEnv> = {}) {
  const stream = new FakeStream()
  const getDisplayMedia = vi.fn(async () => stream)
  return {
    stream,
    getDisplayMedia,
    env: {
      mediaDevices: { getDisplayMedia } as unknown as RecorderEnv['mediaDevices'],
      MediaRecorder: FakeRecorder as unknown as RecorderEnv['MediaRecorder'],
      ...overrides,
    } as RecorderEnv,
  }
}

const flush = () => new Promise((r) => setTimeout(r, 0))

describe('pickMimeType', () => {
  it('returns the first supported candidate', () => {
    expect(pickMimeType((t) => t === 'video/webm' || t === 'video/mp4')).toBe('video/webm')
    expect(pickMimeType((t) => t === 'video/webm;codecs=vp9')).toBe('video/webm;codecs=vp9')
  })

  it('returns undefined when nothing is supported', () => {
    expect(pickMimeType(() => false)).toBeUndefined()
  })
})

describe('isScreenRecordingSupported', () => {
  it('needs getDisplayMedia and MediaRecorder', () => {
    expect(isScreenRecordingSupported(env().env)).toBe(true)
    expect(isScreenRecordingSupported({ mediaDevices: undefined, MediaRecorder: FakeRecorder } as never)).toBe(false)
    expect(isScreenRecordingSupported({ mediaDevices: {}, MediaRecorder: FakeRecorder } as never)).toBe(false)
    expect(isScreenRecordingSupported({ mediaDevices: { getDisplayMedia() {} }, MediaRecorder: undefined } as never)).toBe(false)
  })
})

describe('startScreenRecording', () => {
  it('asks for video only and records with the first supported mime type', async () => {
    const { env: e, getDisplayMedia } = env()
    const rec = await startScreenRecording(e, () => {})
    expect(rec).not.toBeNull()
    expect(getDisplayMedia).toHaveBeenCalledWith({ video: true, audio: false })
    expect(FakeRecorder.last.options.mimeType).toBe('video/webm;codecs=vp8')
    expect(FakeRecorder.last.state).toBe('recording')
  })

  it('stop() builds a video File from the chunks and stops every track', async () => {
    const { env: e, stream } = env()
    const onDone = vi.fn()
    const rec = await startScreenRecording(e, onDone)
    rec!.stop()
    await flush()
    expect(onDone).toHaveBeenCalledTimes(1)
    const file = onDone.mock.calls[0][0] as File
    expect(file).toBeInstanceOf(File)
    expect(file.type).toBe('video/webm')
    expect(file.name).toMatch(/^screen-recording-.*\.webm$/)
    expect(await file.text()).toBe('abcd')
    expect(stream.tracks.every((t) => t.stopped)).toBe(true)
  })

  it('stops when the user ends sharing from the browser UI', async () => {
    const { env: e, stream } = env()
    const onDone = vi.fn()
    await startScreenRecording(e, onDone)
    stream.tracks[0].dispatchEvent(new Event('ended'))
    await flush()
    expect(FakeRecorder.last.state).toBe('inactive')
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(onDone.mock.calls[0][0]).toBeInstanceOf(File)
  })

  it('reports null for an empty recording', async () => {
    const { env: e } = env()
    const onDone = vi.fn()
    const rec = await startScreenRecording(e, onDone)
    FakeRecorder.last.chunks = []
    rec!.stop()
    await flush()
    expect(onDone).toHaveBeenCalledWith(null)
  })

  it('resolves null without throwing when permission is denied or the picker is cancelled', async () => {
    const getDisplayMedia = vi.fn(async () => {
      throw new DOMException('denied', 'NotAllowedError')
    })
    const onDone = vi.fn()
    const rec = await startScreenRecording(
      { mediaDevices: { getDisplayMedia }, MediaRecorder: FakeRecorder } as unknown as RecorderEnv,
      onDone,
    )
    expect(rec).toBeNull()
    expect(onDone).not.toHaveBeenCalled()
  })

  it('stops the tracks and resolves null when the recorder cannot start', async () => {
    const { env: e, stream } = env({
      MediaRecorder: Object.assign(
        function () {
          throw new Error('nope')
        },
        { isTypeSupported: () => true },
      ) as unknown as RecorderEnv['MediaRecorder'],
    })
    expect(await startScreenRecording(e, () => {})).toBeNull()
    expect(stream.tracks.every((t) => t.stopped)).toBe(true)
  })
})

// Minimal WebM as Chrome's MediaRecorder writes it: EBML header, unknown-size Segment, Info without Duration.
const ebmlHeader = [0x1a, 0x45, 0xdf, 0xa3, 0x84, 0x42, 0x86, 0x81, 0x01]
const info = [0x15, 0x49, 0xa9, 0x66, 0x87, 0x2a, 0xd7, 0xb1, 0x83, 0x0f, 0x42, 0x40]
const segment = [0x18, 0x53, 0x80, 0x67, 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]
const cluster = [0x1f, 0x43, 0xb6, 0x75, 0x81, 0x00]

describe('withWebmDuration', () => {
  it('adds a Duration element to the Segment Info', async () => {
    const src = new Blob([new Uint8Array([...ebmlHeader, ...segment, ...info, ...cluster])])
    const out = new Uint8Array(await (await withWebmDuration(src, 2500)).arrayBuffer())
    const infoAt = ebmlHeader.length + segment.length
    // Info size grows by the 11-byte Duration element.
    expect(out[infoAt + 4]).toBe(0x87 + 11)
    const dur = out.slice(infoAt + 5 + 7, infoAt + 5 + 7 + 11)
    expect([...dur.slice(0, 3)]).toEqual([0x44, 0x89, 0x88])
    expect(new DataView(dur.buffer, dur.byteOffset + 3, 8).getFloat64(0)).toBe(2500)
    // The rest of the file follows unchanged.
    expect([...out.slice(-cluster.length)]).toEqual(cluster)
  })

  it('returns the input unchanged when it is not WebM', async () => {
    const src = new Blob([new Uint8Array([1, 2, 3, 4])])
    expect(await withWebmDuration(src, 1000)).toBe(src)
  })
})
