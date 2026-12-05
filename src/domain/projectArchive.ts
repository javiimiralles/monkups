import { restoreSettings, type MediaSize, type ProjectRecord, type SavedScreenRecord, type Settings } from './project.ts'

export const ARCHIVE_FORMAT = 'monkups-project' as const
export const ARCHIVE_VERSION = 1 as const

export type SerializedScreen = {
  id: string
  media?: string
  mediaSize?: MediaSize
  mediaDuration?: number
}

export type SerializedProject = {
  name: string
  updatedAt: number
  settings: Settings
  screens?: SerializedScreen[]
  media?: string
  mediaSize?: MediaSize
  backgroundImage?: string
  overlayImages?: Record<string, string>
  thumbnail?: string
}

export type ProjectArchiveV1 = {
  format: typeof ARCHIVE_FORMAT
  version: typeof ARCHIVE_VERSION
  project: SerializedProject
}

const CHUNK_SIZE = 0x8000
const DATA_URL_RE = /^data:([^;,]*)(?:;[^,]*)?;base64,([A-Za-z0-9+/=\s]*)$/

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function bytesToBase64(bytes: Uint8Array): string {
  const chunks: string[] = []
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + CHUNK_SIZE)))
  }
  return btoa(chunks.join(''))
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const mime = blob.type || 'application/octet-stream'
  return `data:${mime};base64,${bytesToBase64(bytes)}`
}

function dataUrlToBlob(value: unknown, field: string): Blob {
  if (typeof value !== 'string') {
    throw new Error(`Invalid project archive: "${field}" must be a base64 data URL string.`)
  }
  const match = DATA_URL_RE.exec(value)
  if (!match) {
    throw new Error(`Invalid project archive: "${field}" is not a valid base64 data URL.`)
  }
  const mime = match[1] || 'application/octet-stream'
  const payload = match[2].replace(/\s+/g, '')
  let binary: string
  try {
    binary = atob(payload)
  } catch (err) {
    throw new Error(`Invalid project archive: "${field}" contains malformed base64 data.`, { cause: err })
  }
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new Blob([bytes], { type: mime })
}

function parseMediaSize(value: unknown, field: string): MediaSize {
  if (
    !isPlainObject(value) ||
    typeof value.width !== 'number' ||
    !Number.isFinite(value.width) ||
    value.width <= 0 ||
    typeof value.height !== 'number' ||
    !Number.isFinite(value.height) ||
    value.height <= 0
  ) {
    throw new Error(`Invalid project archive: "${field}" must have positive numeric width and height.`)
  }
  return { width: value.width, height: value.height }
}

/** Clean slugged `<name>.monkups.json` filename safe across operating systems. */
export function archiveFilename(projectName: string): string {
  const slug = projectName
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${slug || 'untitled'}.monkups.json`
}

/** Serializes a project record and all of its media blobs into a self-contained JSON archive. */
export async function serializeProjectArchive(record: ProjectRecord): Promise<string> {
  const project: SerializedProject = {
    name: record.name,
    updatedAt: record.updatedAt,
    settings: record.settings,
  }

  if (record.screens) {
    project.screens = await Promise.all(
      record.screens.map(async (s) => {
        const serialized: SerializedScreen = { id: s.id }
        if (s.media) serialized.media = await blobToDataUrl(s.media)
        if (s.mediaSize) serialized.mediaSize = s.mediaSize
        if (typeof s.mediaDuration === 'number' && Number.isFinite(s.mediaDuration) && s.mediaDuration > 0) {
          serialized.mediaDuration = s.mediaDuration
        }
        return serialized
      }),
    )
  }

  if (record.media) project.media = await blobToDataUrl(record.media)
  if (record.mediaSize) project.mediaSize = record.mediaSize
  if (record.backgroundImage) project.backgroundImage = await blobToDataUrl(record.backgroundImage)

  if (record.overlayImages) {
    const entries = await Promise.all(
      Object.entries(record.overlayImages).map(async ([id, blob]) => [id, await blobToDataUrl(blob)] as const),
    )
    project.overlayImages = Object.fromEntries(entries)
  }

  if (record.thumbnail) project.thumbnail = await blobToDataUrl(record.thumbnail)

  const archive: ProjectArchiveV1 = {
    format: ARCHIVE_FORMAT,
    version: ARCHIVE_VERSION,
    project,
  }
  return JSON.stringify(archive, null, 2)
}

/** Validates and parses a JSON project archive into a fresh ProjectRecord with a new UUID. */
export async function parseProjectArchive(json: string): Promise<ProjectRecord> {
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch (err) {
    throw new Error('Invalid project archive: file is not valid JSON.', { cause: err })
  }

  if (!isPlainObject(parsed)) {
    throw new Error('Invalid project archive: expected a JSON object.')
  }

  if (parsed.format !== ARCHIVE_FORMAT) {
    throw new Error(
      `Invalid project archive: unsupported format "${String(parsed.format)}". Expected "${ARCHIVE_FORMAT}".`,
    )
  }

  if (parsed.version !== ARCHIVE_VERSION) {
    throw new Error(
      `Unsupported project archive version "${String(parsed.version)}". Expected version ${ARCHIVE_VERSION}.`,
    )
  }

  if (!isPlainObject(parsed.project)) {
    throw new Error('Invalid project archive: missing "project" payload.')
  }

  const raw = parsed.project

  if (typeof raw.name !== 'string') {
    throw new Error('Invalid project archive: missing or invalid project name.')
  }

  if (!isPlainObject(raw.settings)) {
    throw new Error('Invalid project archive: missing or invalid project settings.')
  }

  if (raw.settings.screens !== undefined) {
    if (
      !Array.isArray(raw.settings.screens) ||
      !raw.settings.screens.every((s) => isPlainObject(s) && typeof s.deviceId === 'string')
    ) {
      throw new Error('Invalid project archive: "settings.screens" must be an array of valid screen entries.')
    }
  }

  const settings = restoreSettings(raw.settings as Partial<Settings> & { deviceId?: string })
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) && raw.updatedAt > 0
      ? raw.updatedAt
      : Date.now()

  const record: ProjectRecord = {
    id: crypto.randomUUID(),
    name: raw.name.trim() || 'Untitled',
    updatedAt,
    settings,
  }

  if (raw.screens !== undefined) {
    if (!Array.isArray(raw.screens)) {
      throw new Error('Invalid project archive: "screens" must be an array.')
    }
    record.screens = raw.screens.map((item, i) => {
      if (!isPlainObject(item) || typeof item.id !== 'string' || !item.id) {
        throw new Error(`Invalid project archive: "screens[${i}]" must have a non-empty string id.`)
      }
      const entry: SavedScreenRecord = { id: item.id }
      if (item.media !== undefined) entry.media = dataUrlToBlob(item.media, `screens[${i}].media`)
      if (item.mediaSize !== undefined) entry.mediaSize = parseMediaSize(item.mediaSize, `screens[${i}].mediaSize`)
      if (item.mediaDuration !== undefined) {
        if (typeof item.mediaDuration !== 'number' || !Number.isFinite(item.mediaDuration) || item.mediaDuration <= 0) {
          throw new Error(`Invalid project archive: "screens[${i}].mediaDuration" must be a positive number.`)
        }
        entry.mediaDuration = item.mediaDuration
      }
      return entry
    })
  }

  if (raw.media !== undefined) {
    record.media = dataUrlToBlob(raw.media, 'media')
  }
  if (raw.mediaSize !== undefined) {
    record.mediaSize = parseMediaSize(raw.mediaSize, 'mediaSize')
  }
  if (raw.backgroundImage !== undefined) {
    record.backgroundImage = dataUrlToBlob(raw.backgroundImage, 'backgroundImage')
  }
  if (raw.overlayImages !== undefined) {
    if (!isPlainObject(raw.overlayImages)) {
      throw new Error('Invalid project archive: "overlayImages" must be an object.')
    }
    record.overlayImages = Object.fromEntries(
      Object.entries(raw.overlayImages).map(([key, value]) => [key, dataUrlToBlob(value, `overlayImages.${key}`)]),
    )
  }
  if (raw.thumbnail !== undefined) {
    record.thumbnail = dataUrlToBlob(raw.thumbnail, 'thumbnail')
  }

  return record
}
