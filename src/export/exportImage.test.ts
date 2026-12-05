import { beforeEach, describe, expect, it, vi } from 'vitest'

const domToBlob = vi.fn()
const domToPng = vi.fn()

vi.mock('modern-screenshot', () => ({
  domToBlob: (...args: unknown[]) => domToBlob(...args),
  domToPng: (...args: unknown[]) => domToPng(...args),
}))

import { captureFilter } from './captureHooks'
import { renderImageBase64 } from './exportImage'

describe('renderImageBase64', () => {
  beforeEach(() => {
    domToBlob.mockReset()
    domToPng.mockReset()
  })

  it('renders PNG with captureFilter and returns base64, scaled dimensions, mimeType, bytes, and blob', async () => {
    const payload = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
    const blob = new Blob([payload], { type: 'image/png' })
    domToBlob.mockResolvedValue(blob)
    const node = { offsetWidth: 800, offsetHeight: 600 } as HTMLElement

    const result = await renderImageBase64(node, 'png', 2)

    expect(domToBlob).toHaveBeenCalledWith(node, {
      scale: 2,
      width: 800,
      height: 600,
      filter: captureFilter,
      type: 'image/png',
    })
    expect(result.mimeType).toBe('image/png')
    expect(result.width).toBe(1600)
    expect(result.height).toBe(1200)
    expect(result.bytes).toBe(payload.byteLength)
    expect(result.blob).toBe(blob)
    expect(result.base64).toBe(btoa(String.fromCharCode(...payload)))
  })

  it('passes JPEG quality and white background and WebP quality matching downloadImage', async () => {
    const node = { offsetWidth: 1000, offsetHeight: 500 } as HTMLElement
    domToBlob.mockResolvedValue(new Blob(['abc'], { type: 'image/jpeg' }))

    const jpeg = await renderImageBase64(node, 'jpeg', 1)
    expect(domToBlob).toHaveBeenLastCalledWith(node, {
      scale: 1,
      width: 1000,
      height: 500,
      filter: captureFilter,
      type: 'image/jpeg',
      quality: 0.95,
      backgroundColor: '#ffffff',
    })
    expect(jpeg.mimeType).toBe('image/jpeg')

    domToBlob.mockResolvedValue(new Blob(['xyz'], { type: 'image/webp' }))
    const webp = await renderImageBase64(node, 'webp', 1)
    expect(domToBlob).toHaveBeenLastCalledWith(node, {
      scale: 1,
      width: 1000,
      height: 500,
      filter: captureFilter,
      type: 'image/webp',
      quality: 0.92,
    })
    expect(webp.mimeType).toBe('image/webp')
  })
})
