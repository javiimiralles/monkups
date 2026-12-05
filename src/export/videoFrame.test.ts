import { describe, expect, it } from 'vitest'
import { loopedVideoTime, seekVideoFrame, waitForVideoFrame } from './videoFrame'

class FakeVideoElement extends EventTarget {
  readyState = 4
  duration = 5
  paused = false
  private _currentTime = 0
  autoEmitSeeked = true

  get currentTime() {
    return this._currentTime
  }
  set currentTime(value: number) {
    this._currentTime = value
    if (this.autoEmitSeeked) {
      queueMicrotask(() => this.dispatchEvent(new Event('seeked')))
    }
  }

  pause() {
    this.paused = true
  }
}

describe('loopedVideoTime', () => {
  it('returns 0 for non-positive or non-finite inputs', () => {
    expect(loopedVideoTime(0, 4)).toBe(0)
    expect(loopedVideoTime(-1, 4)).toBe(0)
    expect(loopedVideoTime(Number.NaN, 4)).toBe(0)
    expect(loopedVideoTime(2, 0)).toBe(0)
    expect(loopedVideoTime(2, Number.POSITIVE_INFINITY)).toBe(0)
  })

  it('maps timestamps within and beyond duration cleanly without snapping EOF back to 0', () => {
    expect(loopedVideoTime(1.5, 4)).toBe(1.5)
    expect(loopedVideoTime(5.2, 4)).toBeCloseTo(1.2)
    expect(loopedVideoTime(4, 4)).toBeCloseTo(4 - 1 / 60)
    expect(loopedVideoTime(8, 4)).toBeCloseTo(4 - 1 / 60)
    expect(loopedVideoTime(3.999, 4)).toBeCloseTo(4 - 1 / 60)
  })
})

describe('waitForVideoFrame', () => {
  it('resolves immediately when readyState >= 2', async () => {
    const video = new FakeVideoElement()
    video.readyState = 2
    await expect(waitForVideoFrame(video as unknown as HTMLVideoElement, 50)).resolves.toBeUndefined()
  })

  it('waits for loadeddata when readyState < 2 and resolves on timeout fallback', async () => {
    const video = new FakeVideoElement()
    video.readyState = 0
    setTimeout(() => {
      video.readyState = 2
      video.dispatchEvent(new Event('loadeddata'))
    }, 5)
    await expect(waitForVideoFrame(video as unknown as HTMLVideoElement, 200)).resolves.toBeUndefined()

    const stalled = new FakeVideoElement()
    stalled.readyState = 0
    await expect(waitForVideoFrame(stalled as unknown as HTMLVideoElement, 15)).resolves.toBeUndefined()
  })
})

describe('seekVideoFrame', () => {
  it('pauses, seeks to the looped timestamp, and waits for seeked', async () => {
    const video = new FakeVideoElement()
    video.duration = 4
    await seekVideoFrame(video as unknown as HTMLVideoElement, 5.5, 100)
    expect(video.paused).toBe(true)
    expect(video.currentTime).toBeCloseTo(1.5)
  })

  it('skips redundant seeks when already on the target frame', async () => {
    const video = new FakeVideoElement()
    video.duration = 4
    video.autoEmitSeeked = false
    video.currentTime = 2
    const start = Date.now()
    await seekVideoFrame(video as unknown as HTMLVideoElement, 2.001, 500)
    expect(Date.now() - start).toBeLessThan(100)
  })

  it('resolves via timeout fallback if seeked never fires', async () => {
    const video = new FakeVideoElement()
    video.duration = 4
    video.autoEmitSeeked = false
    await expect(seekVideoFrame(video as unknown as HTMLVideoElement, 2, 20)).resolves.toBeUndefined()
    expect(video.currentTime).toBe(2)
  })
})
