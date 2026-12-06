import type { RatioId } from '../domain/scene'

const MAX_SLUG_LENGTH = 64

function slugifyProjectName(projectName: string | null | undefined): string {
  const trimmed = projectName?.trim() ?? ''
  if (!trimmed || trimmed.toLowerCase() === 'untitled') return ''
  return trimmed
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/, '')
}

/**
 * Builds an export filename from a project name and extension.
 * Falls back to `monkups-<timestamp>.<ext>` when the name is empty, `'Untitled'`, or has no ASCII alphanumeric characters.
 */
export function exportFilename(projectName: string | null | undefined, extension: string, now = Date.now()): string {
  const ext = extension.replace(/^\.+/, '')
  const slug = slugifyProjectName(projectName)
  return slug ? `${slug}.${ext}` : `monkups-${now}.${ext}`
}

/**
 * Builds an entry filename inside a batch export archive (or single batch download),
 * e.g. `my-app-og-1200x630.png` or `monkups-1x1-1920x1920.png`.
 */
export function batchEntryFilename(
  projectName: string | null | undefined,
  ratioId: RatioId,
  size: { width: number; height: number },
  extension: string,
): string {
  const ext = extension.replace(/^\.+/, '')
  const prefix = slugifyProjectName(projectName) || 'monkups'
  const ratioSlug = ratioId
    .replace(/:/g, 'x')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  const width = Math.round(size.width)
  const height = Math.round(size.height)
  return `${prefix}-${ratioSlug}-${width}x${height}.${ext}`
}

/**
 * Entry paths of an App Store set archive, one group per text locale (base texts first, `locale: null`).
 * Several panels are numbered (`my-app-01.png`); with locales each group sits in its own folder (`es/…`),
 * the base texts under `baseLocale` (or `default`).
 */
export function setEntryNames(
  projectName: string | null | undefined,
  extension: string,
  panels: number,
  baseLocale: string,
  locales: readonly string[],
): { locale: string | null; names: string[] }[] {
  const ext = extension.replace(/^\.+/, '')
  const prefix = slugifyProjectName(projectName) || 'monkups'
  const files = panels > 1
    ? Array.from({ length: panels }, (_, i) => `${prefix}-${String(i + 1).padStart(2, '0')}.${ext}`)
    : [`${prefix}.${ext}`]
  if (!locales.length) return [{ locale: null, names: files }]
  const base = baseLocale || 'default'
  // One group per folder: the ZIP writer does not dedupe, so a repeated folder would overwrite files on extract.
  const extra = [...new Set(locales)].filter((l) => l !== base)
  return [null, ...extra].map((locale) => ({
    locale,
    names: files.map((f) => `${locale ?? base}/${f}`),
  }))
}

/**
 * Builds the `.zip` archive filename for a batch export, e.g. `my-app-batch.zip` or `monkups-batch-<timestamp>.zip`.
 */
export function batchArchiveFilename(projectName: string | null | undefined, now = Date.now()): string {
  const slug = slugifyProjectName(projectName)
  return slug ? `${slug}-batch.zip` : `monkups-batch-${now}.zip`
}
