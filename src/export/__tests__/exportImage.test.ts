import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RatioId } from '../../domain/scene'
import { useEditor } from '../../state/editorStore'

const domToBlobMock = vi.fn()

vi.mock('modern-screenshot', () => ({
  domToBlob: (...args: unknown[]) => domToBlobMock(...args),
  domToPng: vi.fn(),
}))

vi.mock('react-dom', () => ({
  flushSync: (fn: () => void) => fn(),
}))

import { captureFilter } from '../captureHooks'
import { exportBatchImages, exportImageSet, isImageSet, renderImageBase64 } from '../exportImage'

describe('exportBatchImages', () => {
  const createdBlobs: { blob: Blob; filename: string }[] = []
  let origCreateObjectURL: typeof URL.createObjectURL
  let origRevokeObjectURL: typeof URL.revokeObjectURL
  let origDocument: typeof globalThis.document

  beforeEach(() => {
    vi.clearAllMocks()
    createdBlobs.length = 0
    useEditor.getState().newProject()
    useEditor.getState().set({ ratio: '4:3' })

    origCreateObjectURL = URL.createObjectURL
    origRevokeObjectURL = URL.revokeObjectURL
    origDocument = globalThis.document

    let lastBlob: Blob | null = null
    URL.createObjectURL = vi.fn((blob: Blob) => {
      lastBlob = blob
      return 'blob:mock-download'
    }) as typeof URL.createObjectURL
    URL.revokeObjectURL = vi.fn()

    const anchor = {
      href: '',
      download: '',
      click() {
        if (lastBlob) createdBlobs.push({ blob: lastBlob, filename: this.download })
      },
    }
    globalThis.document = {
      createElement: vi.fn(() => anchor),
    } as unknown as Document
  })

  afterEach(() => {
    URL.createObjectURL = origCreateObjectURL
    URL.revokeObjectURL = origRevokeObjectURL
    globalThis.document = origDocument
  })

  const fakeNode = { offsetWidth: 1920, offsetHeight: 1440 } as HTMLElement

  it('cycles ratios transiently without polluting undo/redo history, zips multiple files, and restores original ratio', async () => {
    const observedRatios: RatioId[] = []
    domToBlobMock.mockImplementation(async () => {
      const current = useEditor.getState().ratio
      observedRatios.push(current)
      return new Blob([`image:${current}`], { type: 'image/png' })
    })

    const beforePast = useEditor.getState().past.length
    const beforeCanUndo = useEditor.getState().canUndo
    const progress: Array<[number, number, RatioId]> = []

    const result = await exportBatchImages(
      fakeNode,
      ['og', 'x-post', 'app-store-iphone'],
      'png',
      2,
      (done, total, ratioId) => progress.push([done, total, ratioId]),
      'My App',
    )

    expect(observedRatios).toEqual(['og', 'x-post', 'app-store-iphone'])
    expect(progress).toEqual([
      [1, 3, 'og'],
      [2, 3, 'x-post'],
      [3, 3, 'app-store-iphone'],
    ])
    expect(useEditor.getState().ratio).toBe('4:3')
    expect(useEditor.getState().past.length).toBe(beforePast)
    expect(useEditor.getState().canUndo).toBe(beforeCanUndo)

    expect(result).toEqual({ count: 3, filename: 'my-app-batch.zip' })
    expect(createdBlobs).toHaveLength(1)
    expect(createdBlobs[0].filename).toBe('my-app-batch.zip')
    expect(createdBlobs[0].blob.type).toBe('application/zip')

    const zipText = new TextDecoder().decode(new Uint8Array(await createdBlobs[0].blob.arrayBuffer()))
    expect(zipText).toContain('my-app-og-2400x1260.png')
    expect(zipText).toContain('my-app-x-post-3200x1800.png')
    expect(zipText).toContain('my-app-app-store-iphone-2580x5592.png')
  })

  it('downloads the single image directly when only one ratio is selected', async () => {
    domToBlobMock.mockResolvedValue(new Blob(['single-jpg'], { type: 'image/jpeg' }))

    const result = await exportBatchImages(fakeNode, ['og'], 'jpeg', 1, undefined, 'My App')

    expect(result).toEqual({ count: 1, filename: 'my-app-og-1200x630.jpg' })
    expect(createdBlobs).toHaveLength(1)
    expect(createdBlobs[0].filename).toBe('my-app-og-1200x630.jpg')
    expect(createdBlobs[0].blob.type).toBe('image/jpeg')
    expect(useEditor.getState().ratio).toBe('4:3')
  })

  it('always restores the original ratio even when rendering throws an error', async () => {
    useEditor.getState().set({ ratio: '16:9' })
    let calls = 0
    domToBlobMock.mockImplementation(async () => {
      calls++
      if (calls === 2) throw new Error('capture failed')
      return new Blob(['ok'], { type: 'image/png' })
    })

    await expect(exportBatchImages(fakeNode, ['og', 'linkedin'], 'png', 1)).rejects.toThrow('capture failed')
    expect(useEditor.getState().ratio).toBe('16:9')
  })

  it('names batch entries by the whole panoramic canvas size when there are several panels', async () => {
    useEditor.getState().set({ panels: 2 })
    domToBlobMock.mockResolvedValue(new Blob(['wide'], { type: 'image/png' }))
    const result = await exportBatchImages(fakeNode, ['4:3'], 'png', 1, undefined, 'My App')
    expect(result.filename).toBe('my-app-4x3-3840x1440.png')
  })

  it('is not an image set with one panel and no locales, so single exports keep their size and filename', async () => {
    expect(isImageSet(useEditor.getState())).toBe(false)
    expect(isImageSet({ panels: 2, locales: [] })).toBe(true)
    expect(isImageSet({ panels: 1, locales: ['es'] })).toBe(true)
  })

  it('renders every locale into its own ZIP folder and restores the active locale outside history', async () => {
    const id = useEditor.getState().addOverlay('text')
    useEditor.getState().setOverlay(id, { text: 'Hello', translations: { es: 'Hola' } })
    useEditor.getState().set({ locales: ['es'], baseLocale: 'en', activeLocale: 'es' })
    const seen: (string | null)[] = []
    domToBlobMock.mockImplementation(async () => {
      seen.push(useEditor.getState().activeLocale)
      return new Blob(['img'], { type: 'image/png' })
    })
    const beforePast = useEditor.getState().past.length

    const result = await exportImageSet(fakeNode, 'png', 1, 'My App')

    expect(seen).toEqual([null, 'es'])
    expect(useEditor.getState().activeLocale).toBe('es')
    expect(useEditor.getState().past.length).toBe(beforePast)
    expect(result).toEqual({ count: 2, filename: 'my-app-batch.zip' })
    const zipText = new TextDecoder().decode(new Uint8Array(await createdBlobs[0].blob.arrayBuffer()))
    expect(zipText).toContain('en/my-app.png')
    expect(zipText).toContain('es/my-app.png')
  })
})

describe('renderImageBase64', () => {
  beforeEach(() => {
    domToBlobMock.mockReset()
  })

  it('renders PNG with captureFilter and returns base64, scaled dimensions, mimeType, bytes, and blob', async () => {
    const payload = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
    const blob = new Blob([payload], { type: 'image/png' })
    domToBlobMock.mockResolvedValue(blob)
    const node = { offsetWidth: 800, offsetHeight: 600 } as HTMLElement

    const result = await renderImageBase64(node, 'png', 2)

    expect(domToBlobMock).toHaveBeenCalledWith(node, {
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

  it('supports 3x high-resolution / 4K+ scale exports', async () => {
    const blob = new Blob(['ultra'], { type: 'image/png' })
    domToBlobMock.mockResolvedValue(blob)
    const node = { offsetWidth: 1200, offsetHeight: 630 } as HTMLElement

    const result = await renderImageBase64(node, 'png', 3)

    expect(domToBlobMock).toHaveBeenCalledWith(node, {
      scale: 3,
      width: 1200,
      height: 630,
      filter: captureFilter,
      type: 'image/png',
    })
    expect(result.width).toBe(3600)
    expect(result.height).toBe(1890)
  })

  it('passes JPEG quality and white background and WebP quality matching downloadImage', async () => {
    const node = { offsetWidth: 1000, offsetHeight: 500 } as HTMLElement
    domToBlobMock.mockResolvedValue(new Blob(['abc'], { type: 'image/jpeg' }))

    const jpeg = await renderImageBase64(node, 'jpeg', 1)
    expect(domToBlobMock).toHaveBeenLastCalledWith(node, {
      scale: 1,
      width: 1000,
      height: 500,
      filter: captureFilter,
      type: 'image/jpeg',
      quality: 0.95,
      backgroundColor: '#ffffff',
    })
    expect(jpeg.mimeType).toBe('image/jpeg')

    domToBlobMock.mockResolvedValue(new Blob(['xyz'], { type: 'image/webp' }))
    const webp = await renderImageBase64(node, 'webp', 1)
    expect(domToBlobMock).toHaveBeenLastCalledWith(node, {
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
