import { domToBlob, domToPng } from 'modern-screenshot'
import { flushSync } from 'react-dom'
import { canvasSize, panelSlices, type RatioId } from '../domain/scene'
import { useEditor } from '../state/editorStore'
import { DISPLAY_RATIO, captureFilter, withCapture } from './captureHooks'
import { batchArchiveFilename, batchEntryFilename, exportFilename, setEntryNames } from './exportFilename'
import { createZip, type ZipEntry } from './zip'

export type ImageFormat = 'png' | 'jpeg' | 'webp'
export const EXPORT_SCALES = [1, 2, 3] as const
export type ExportScale = (typeof EXPORT_SCALES)[number]
export type BatchProgress = (done: number, total: number, ratioId: RatioId) => void

// The stage is shown through a CSS scale transform; offset sizes ignore it, so the export keeps full resolution.
const fullSize = (node: HTMLElement) => ({ width: node.offsetWidth, height: node.offsetHeight })

const nextFrame = () =>
  new Promise<void>((resolve) => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve())
    else setTimeout(resolve, 0)
  })

export function saveBlobAs(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  // Give the browser time to start the download before releasing the blob.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export function saveBlob(blob: Blob, extension: string, projectName?: string | null) {
  saveBlobAs(blob, exportFilename(projectName, extension))
}

export type ImageExportFormat = ImageFormat

export type RenderedImage = {
  base64: string
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp'
  width: number
  height: number
  bytes: number
  blob: Blob
}

function mimeTypeFor(format: ImageFormat): RenderedImage['mimeType'] {
  if (format === 'png') return 'image/png'
  if (format === 'webp') return 'image/webp'
  return 'image/jpeg'
}

export function renderImageBlob(node: HTMLElement, format: ImageFormat, scale: number): Promise<Blob> {
  // JPEG has no alpha: flatten a transparent background onto white. PNG and WebP preserve transparency.
  return withCapture(scale, () => {
    const base = { scale, ...fullSize(node), filter: captureFilter }
    if (format === 'png') return domToBlob(node, { ...base, type: 'image/png' })
    if (format === 'webp') return domToBlob(node, { ...base, type: 'image/webp', quality: 0.92 })
    return domToBlob(node, {
      ...base,
      type: 'image/jpeg',
      quality: 0.95,
      backgroundColor: '#ffffff',
    })
  })
}

function bytesToBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000
  let binary = ''
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  }
  return btoa(binary)
}

export async function renderImageBase64(
  node: HTMLElement,
  format: ImageFormat,
  scale: ExportScale,
): Promise<RenderedImage> {
  const { width, height } = fullSize(node)
  const blob = await renderImageBlob(node, format, scale)
  const base64 = bytesToBase64(new Uint8Array(await blob.arrayBuffer()))
  return {
    base64,
    mimeType: mimeTypeFor(format),
    width: Math.round(width * scale),
    height: Math.round(height * scale),
    bytes: blob.size,
    blob,
  }
}

export async function downloadImage(
  node: HTMLElement,
  format: ImageFormat,
  scale: number,
  projectName?: string | null,
) {
  const blob = await renderImageBlob(node, format, scale)
  saveBlob(blob, format === 'jpeg' ? 'jpg' : format, projectName)
}

/**
 * Renders the current scene at every ratio in `ratios` by transiently switching `ratio` outside undo/redo history,
 * then packs multiple outputs into a single `.zip` (or downloads the single file directly when only one ratio is chosen).
 */
export async function exportBatchImages(
  node: HTMLElement,
  ratios: readonly RatioId[],
  format: ImageFormat,
  scale: number,
  onProgress?: BatchProgress,
  projectName?: string | null,
): Promise<{ count: number; filename: string }> {
  const unique = [...new Set(ratios)]
  if (!unique.length) return { count: 0, filename: '' }

  const ext = format === 'jpeg' ? 'jpg' : format
  const originalRatio = useEditor.getState().ratio
  const entries: ZipEntry[] = []
  let singleResult: { blob: Blob; filename: string } | null = null

  try {
    for (let i = 0; i < unique.length; i++) {
      const ratioId = unique[i]
      // Transiently update ratio directly on Zustand state so undo/redo history stays untouched.
      flushSync(() => {
        useEditor.setState({ ratio: ratioId })
      })
      // Allow ResizeObserver, layout, and 3D WebGL canvases to settle at the new dimensions.
      await nextFrame()
      await nextFrame()

      const blob = await renderImageBlob(node, format, scale)
      const base = canvasSize(ratioId, useEditor.getState().panels)
      const entryName = batchEntryFilename(
        projectName,
        ratioId,
        { width: base.width * scale, height: base.height * scale },
        ext,
      )

      if (unique.length === 1) {
        singleResult = { blob, filename: entryName }
      } else {
        entries.push({ name: entryName, data: new Uint8Array(await blob.arrayBuffer()) })
      }
      onProgress?.(i + 1, unique.length, ratioId)
    }
  } finally {
    flushSync(() => {
      useEditor.setState({ ratio: originalRatio })
    })
  }

  if (singleResult) {
    saveBlobAs(singleResult.blob, singleResult.filename)
    return { count: 1, filename: singleResult.filename }
  }

  const archiveName = batchArchiveFilename(projectName)
  saveBlobAs(createZip(entries), archiveName)
  return { count: entries.length, filename: archiveName }
}

/** A design with several panels or text locales exports as a set of images in a ZIP instead of one image. */
export const isImageSet = (s: { panels: number; locales: readonly string[] }) => s.panels > 1 || s.locales.length > 0

/** Crops each panel out of a render of the whole canvas, re-encoded in the export format. */
async function slicePanels(blob: Blob, ratio: RatioId, panels: number, format: ImageFormat, scale: number) {
  if (panels <= 1) return [blob]
  const bitmap = await createImageBitmap(blob)
  try {
    return await Promise.all(
      panelSlices(ratio, panels, scale).map((r) => {
        const canvas = document.createElement('canvas')
        canvas.width = r.width
        canvas.height = r.height
        canvas.getContext('2d')!.drawImage(bitmap, r.x, r.y, r.width, r.height, 0, 0, r.width, r.height)
        return new Promise<Blob>((resolve, reject) =>
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error('Could not encode a panel'))),
            mimeTypeFor(format),
            format === 'png' ? undefined : format === 'webp' ? 0.92 : 0.95,
          ),
        )
      }),
    )
  } finally {
    bitmap.close()
  }
}

/**
 * Exports the App Store set: the whole canvas is rendered once per text locale (base texts first, switching
 * `activeLocale` transiently outside undo history), each render is sliced into its panels, and all files go in one ZIP.
 */
export async function exportImageSet(
  node: HTMLElement,
  format: ImageFormat,
  scale: number,
  projectName?: string | null,
): Promise<{ count: number; filename: string }> {
  const { ratio, panels, locales, baseLocale, activeLocale } = useEditor.getState()
  const groups = setEntryNames(projectName, format === 'jpeg' ? 'jpg' : format, panels, baseLocale, locales)
  const entries: ZipEntry[] = []
  try {
    for (const group of groups) {
      flushSync(() => useEditor.setState({ activeLocale: group.locale }))
      await nextFrame()
      await nextFrame()
      const slices = await slicePanels(await renderImageBlob(node, format, scale), ratio, panels, format, scale)
      for (let i = 0; i < slices.length; i++) {
        entries.push({ name: group.names[i], data: new Uint8Array(await slices[i].arrayBuffer()) })
      }
    }
  } finally {
    flushSync(() => useEditor.setState({ activeLocale }))
  }
  const archiveName = batchArchiveFilename(projectName)
  saveBlobAs(createZip(entries), archiveName)
  return { count: entries.length, filename: archiveName }
}

export async function copyImage(node: HTMLElement, scale: number) {
  // The async clipboard only accepts PNG images.
  const blob = await withCapture(scale, () =>
    domToBlob(node, { scale, ...fullSize(node), filter: captureFilter, type: 'image/png' }),
  )
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
}

/** PNG of the stage at most `width` pixels wide, as base64, for an assistant to look at. */
export async function previewPng(node: HTMLElement, width = 1024): Promise<string> {
  const scale = Math.min(1, width / node.offsetWidth)
  const url = await withCapture(DISPLAY_RATIO, () => domToPng(node, { scale, ...fullSize(node), filter: captureFilter }))
  return url.slice(url.indexOf(',') + 1)
}

/** Small JPEG preview for the project list. */
export function thumbnailBlob(node: HTMLElement): Promise<Blob> {
  return withCapture(DISPLAY_RATIO, () =>
    domToBlob(node, {
      ...fullSize(node),
      scale: 360 / node.offsetWidth,
      filter: captureFilter,
      type: 'image/jpeg',
      quality: 0.8,
      backgroundColor: '#111114',
    }),
  )
}
