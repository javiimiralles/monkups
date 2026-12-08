import { describe, expect, it } from 'vitest'
import { DISPLAY_RATIO, beforeCapture, beforeFrame, prepareFrame, withCapture } from '../captureHooks'

describe('withCapture', () => {
  it('prepares every hook at the export ratio, waits for them, then restores the display ratio', async () => {
    const log: string[] = []
    const offA = beforeCapture(async (ratio) => {
      await new Promise((r) => setTimeout(r, 5))
      log.push(`a${ratio}`)
    })
    const offB = beforeCapture((ratio) => void log.push(`b${ratio}`))
    const result = await withCapture(2, async () => {
      log.push('job')
      return 'blob'
    })
    expect(result).toBe('blob')
    expect(log).toEqual(['b2', 'a2', 'job', `b${DISPLAY_RATIO}`, `a${DISPLAY_RATIO}`])
    offA()
    offB()
  })

  it('passes capturing=true on enter and capturing=false on exit even at DISPLAY_RATIO', async () => {
    const events: [number, boolean][] = []
    const off = beforeCapture((ratio, capturing) => void events.push([ratio, capturing]))
    await withCapture(DISPLAY_RATIO, async () => {})
    expect(events).toEqual([
      [DISPLAY_RATIO, true],
      [DISPLAY_RATIO, false],
    ])
    off()
  })

  it('restores the display ratio when the capture fails, and forgets removed hooks', async () => {
    const ratios: number[] = []
    const off = beforeCapture((ratio) => void ratios.push(ratio))
    await expect(withCapture(2, () => Promise.reject(new Error('boom')))).rejects.toThrow('boom')
    expect(ratios).toEqual([2, DISPLAY_RATIO])
    off()
    await withCapture(2, async () => {})
    expect(ratios).toHaveLength(2)
  })
})

describe('beforeFrame and prepareFrame', () => {
  it('runs registered frame hooks with the timestamp in seconds and forgets removed hooks', async () => {
    const log: string[] = []
    const offA = beforeFrame(async (t) => {
      await new Promise((r) => setTimeout(r, 2))
      log.push(`a:${t.toFixed(2)}`)
    })
    const offB = beforeFrame((t) => void log.push(`b:${t.toFixed(2)}`))

    await prepareFrame(1.25)
    expect(log).toEqual(['b:1.25', 'a:1.25'])

    offA()
    await prepareFrame(2.5)
    expect(log).toEqual(['b:1.25', 'a:1.25', 'b:2.50'])
    offB()
  })
})
