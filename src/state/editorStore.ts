import { create } from 'zustand'
import {
  clearHistory,
  collectHistoryBlobUrls,
  createHistory,
  pushHistory,
  redoHistory,
  undoHistory,
  type History,
} from '../domain/history'
import { isTextOverlay, newOverlay, type CreatableOverlayKind, type Overlay } from '../domain/overlays'
import {
  DEFAULT_SETTINGS,
  MAX_SCREENS,
  newScreen,
  pickSettings,
  restoreSettings,
  savedMedia,
  type MediaSize,
  type ProjectRecord,
  type ScreenSettings,
  type Settings,
} from '../domain/project'

export { MAX_SCREENS }

export type VideoFormat = 'mp4' | 'webm' | 'gif'
export type ExportFormat = 'png' | 'jpeg' | 'webp' | VideoFormat
export const isVideoFormat = (f: ExportFormat): f is VideoFormat => f === 'mp4' || f === 'webm' || f === 'gif'

type Actions =
  | 'addScreens'
  | 'replaceScreenMedia'
  | 'removeScreen'
  | 'moveScreen'
  | 'setScreen'
  | 'setBackgroundImage'
  | 'addOverlay'
  | 'addLogo'
  | 'replaceLogo'
  | 'setOverlay'
  | 'removeOverlay'
  | 'duplicateOverlay'
  | 'moveOverlay'
  | 'startEditing'
  | 'commitEditing'
  | 'cancelEditing'
  | 'openProject'
  | 'restoreDraft'
  | 'newProject'
  | 'undo'
  | 'redo'
  | 'set'

type HistoryFields = 'past' | 'future' | 'canUndo' | 'canRedo'

export type ScreenMedia = { url: string; size: MediaSize }
export type Selection = { kind: 'screen' | 'overlay'; id: string } | null
// Every overlay kind shares the placement keys; kind-specific keys are only sent for overlays of that kind.
type OverlayPatch = Partial<Omit<Overlay, 'id' | 'kind'>> & Record<string, unknown>

type EditorState = Settings & {
  /** Media of each screen by screen id; a screen without an entry shows a placeholder. */
  media: Record<string, ScreenMedia>
  /** What the stage outlines and the inspector edits; clicking empty stage clears it. */
  selection: Selection
  /** The text or button overlay being edited in place on the stage; exports wait until it is committed. */
  editing: string | null
  /** A non-blocking message for the user, such as files refused over the screen limit. */
  notice: string
  /** The saved project being edited, if any. */
  project: { id: string; name: string } | null
  /** Normalized animation time while previewing or rendering video; null shows the static design. */
  playhead: number | null
  exportFormat: ExportFormat
  exportScale: 1 | 2
  /** Previous design snapshots available for undo (oldest to newest). */
  past: Settings[]
  /** Undone design snapshots available for redo (oldest to newest). */
  future: Settings[]
  canUndo: boolean
  canRedo: boolean
  /** Fills the selected screen if empty, then appends screens up to the limit; returns how many images were refused. */
  addScreens: (files: File[]) => number
  replaceScreenMedia: (id: string, file: File) => void
  removeScreen: (id: string) => void
  moveScreen: (id: string, step: -1 | 1) => void
  setScreen: (id: string, patch: Partial<Omit<ScreenSettings, 'id'>>) => void
  setBackgroundImage: (file: File) => void
  /** Adds and selects a text, button, or annotation overlay; returns its id. */
  addOverlay: (kind: CreatableOverlayKind) => string
  /** Adds and selects a logo once its image size is known. */
  addLogo: (file: File) => void
  replaceLogo: (id: string, file: File) => void
  setOverlay: (id: string, patch: OverlayPatch) => void
  removeOverlay: (id: string) => void
  /** Copies an overlay above the others and selects the copy; returns its id. */
  duplicateOverlay: (id: string) => string | undefined
  /** Moves an overlay one step up (1) or down (-1) in the stacking order. */
  moveOverlay: (id: string, step: -1 | 1) => void
  startEditing: (id: string) => void
  commitEditing: (id: string, text: string) => void
  cancelEditing: () => void
  openProject: (record: ProjectRecord) => void
  restoreDraft: (record: ProjectRecord, project: { id: string; name: string } | null) => void
  newProject: () => void
  undo: () => void
  redo: () => void
  set: (patch: Partial<Omit<EditorState, Actions | HistoryFields>>) => void
}

const revokeBlob = (url: string | null | undefined) => {
  if (url?.startsWith('blob:')) URL.revokeObjectURL(url)
}

const SETTINGS_KEYS = new Set<string>(Object.keys(DEFAULT_SETTINGS))
const CONTINUOUS_SCREEN_KEYS = new Set([
  'dx',
  'dy',
  'scale',
  'camera',
  'lidAngle',
  'browserUrl',
  'browserTitle',
  'mediaPosX',
  'mediaPosY',
  'mediaZoom',
])
const CONTINUOUS_OVERLAY_KEYS = new Set([
  'x',
  'y',
  'width',
  'height',
  'rotation',
  'opacity',
  'size',
  'lineHeight',
  'letterSpacing',
  'color',
  'fill',
  'fillOpacity',
  'radius',
  'padX',
  'padY',
  'border',
  'text',
  'intensity',
  'strokeWidth',
  'curve',
])

const hasSettingsPatch = (patch: Partial<EditorState>) => Object.keys(patch).some((k) => SETTINGS_KEYS.has(k))

const coalesceKeyForSet = (before: Settings, patch: Partial<EditorState>): string | null => {
  const keys = Object.keys(patch).filter((k) => SETTINGS_KEYS.has(k)) as (keyof Settings)[]
  if (keys.length !== 1) return null
  const key = keys[0]
  switch (key) {
    case 'radius':
    case 'rotation':
      return `set:${key}`
    case 'shadow':
      return patch.shadow && patch.shadow.mode === before.shadow.mode ? 'set:shadow' : null
    case 'layout':
      return patch.layout && patch.layout.preset === before.layout.preset ? 'set:layout' : null
    case 'scene':
      return patch.scene && patch.scene.kind === before.scene.kind ? 'set:scene' : null
    case 'watermark':
      return patch.watermark && patch.watermark.position === before.watermark.position ? 'set:watermark' : null
    case 'background':
      return patch.background && patch.background.kind === before.background.kind
        ? `set:background:${patch.background.kind}`
        : null
    case 'animation':
      return patch.animation && patch.animation.preset === before.animation.preset ? 'set:animation' : null
    default:
      return null
  }
}

const coalesceKeyForScreen = (id: string, patch: Partial<Omit<ScreenSettings, 'id'>>): string | null => {
  const keys = Object.keys(patch).sort()
  if (!keys.length || !keys.every((k) => CONTINUOUS_SCREEN_KEYS.has(k))) return null
  return `screen:${id}:${keys.join(',')}`
}

const coalesceKeyForOverlay = (id: string, patch: OverlayPatch): string | null => {
  const keys = Object.keys(patch).sort()
  if (!keys.length || !keys.every((k) => CONTINUOUS_OVERLAY_KEYS.has(k))) return null
  return `overlay:${id}:${keys.join(',')}`
}

const sanitizeSelection = (selection: Selection, settings: Settings): Selection => {
  if (!selection) return null
  if (selection.kind === 'screen') {
    if (settings.screens.some((s) => s.id === selection.id)) return selection
    return settings.screens[0] ? { kind: 'screen', id: settings.screens[0].id } : null
  }
  return settings.overlays.some((o) => o.id === selection.id) ? selection : null
}

/** The id of the selected screen, if a screen is selected. */
export const selectedScreenId = (selection: Selection) => (selection?.kind === 'screen' ? selection.id : undefined)

type SetStateOptions = {
  record?: boolean
  coalesceKey?: string | null
  resetHistory?: boolean
}

export const useEditor = create<EditorState>((rawSet, get) => {
  let history: History<Settings> = createHistory<Settings>()

  const historyFields = (h: History<Settings>) => ({
    past: [...h.past],
    future: [...h.future],
    canUndo: h.past.length > 0,
    canRedo: h.future.length > 0,
  })

  // Every update goes through here to keep three rules:
  // 1) design changes record into undo/redo history unless skipped or cleared,
  // 2) video formats only make sense while something moves,
  // 3) logo and background blob URLs are released only once no snapshot in past, present, or future references them.
  const setState = (patch: Partial<EditorState>, options: SetStateOptions = {}) => {
    const prev = get()
    const beforeSettings = pickSettings(prev)
    const beforeUrls = collectHistoryBlobUrls(history.past, beforeSettings, history.future)

    const merged = { ...prev, ...patch } as EditorState
    const afterSettings = pickSettings(merged)

    let historyPatch: Partial<EditorState> = {}
    if (options.resetHistory) {
      history = clearHistory<Settings>()
      historyPatch = historyFields(history)
    } else if (options.record && hasSettingsPatch(patch)) {
      const nextHistory = pushHistory(history, beforeSettings, {
        next: afterSettings,
        coalesceKey: options.coalesceKey ?? null,
      })
      if (nextHistory !== history) {
        history = nextHistory
        historyPatch = historyFields(history)
      }
    }

    const formatPatch: Partial<EditorState> =
      afterSettings.animation.preset === 'none' && isVideoFormat(merged.exportFormat)
        ? { exportFormat: 'png' }
        : {}

    rawSet({ ...patch, ...historyPatch, ...formatPatch })

    const afterUrls = collectHistoryBlobUrls(history.past, afterSettings, history.future)
    beforeUrls.forEach((url) => afterUrls.has(url) || revokeBlob(url))
  }

  const applyHistoryStep = (direction: 'undo' | 'redo') => {
    const prev = get()
    const currentSettings = pickSettings(prev)
    const step = direction === 'undo' ? undoHistory(history, currentSettings) : redoHistory(history, currentSettings)
    if (!step.snapshot) return

    const beforeUrls = collectHistoryBlobUrls(history.past, currentSettings, history.future)
    history = step.history

    const restored = step.snapshot
    const formatPatch: Partial<EditorState> =
      restored.animation.preset === 'none' && isVideoFormat(prev.exportFormat)
        ? { exportFormat: 'png' }
        : {}

    rawSet({
      ...restored,
      ...historyFields(history),
      ...formatPatch,
      selection: sanitizeSelection(prev.selection, restored),
      editing: null,
    })

    const afterUrls = collectHistoryBlobUrls(history.past, restored, history.future)
    beforeUrls.forEach((url) => afterUrls.has(url) || revokeBlob(url))
  }

  const releaseMediaUrls = () => {
    const { media } = get()
    Object.values(media).forEach((m) => revokeBlob(m.url))
  }

  // Images are placed by their aspect, so they are only used once their dimensions are known.
  const loadImage = (file: File, onLoad: (url: string, size: MediaSize) => boolean) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      if (!onLoad(url, { width: img.naturalWidth, height: img.naturalHeight })) URL.revokeObjectURL(url)
    }
    img.onerror = () => URL.revokeObjectURL(url)
    img.src = url
  }

  const loadMedia = (id: string, file: File) =>
    loadImage(file, (url, size) => {
      const { media, screens } = get()
      // The screen may have been removed while the image loaded.
      if (!screens.some((s) => s.id === id)) return false
      revokeBlob(media[id]?.url)
      setState({ media: { ...media, [id]: { url, size } } })
      return true
    })

  const addOverlays = (overlay: Overlay) =>
    setState({ overlays: [...get().overlays, overlay], selection: { kind: 'overlay', id: overlay.id } }, { record: true })

  const loadRecord = (record: ProjectRecord, project: { id: string; name: string } | null) => {
    releaseMediaUrls()
    const settings = restoreSettings(record.settings)
    const background =
      record.backgroundImage && settings.background.kind === 'image'
        ? { ...settings.background, url: URL.createObjectURL(record.backgroundImage) }
        : settings.background
    const media = Object.fromEntries(
      Object.entries(savedMedia(record, settings.screens)).map(([id, m]) => [
        id,
        { url: URL.createObjectURL(m.blob), size: m.size },
      ]),
    )
    const images = record.overlayImages ?? {}
    // Saved logo URLs are dead; each logo gets a fresh URL for its saved image (none if it was lost).
    const overlays = settings.overlays.map((o) =>
      o.kind === 'logo' ? { ...o, src: images[o.id] ? URL.createObjectURL(images[o.id]) : '' } : o,
    )
    setState(
      {
        ...settings,
        background,
        media,
        overlays,
        selection: { kind: 'screen', id: settings.screens[0].id },
        editing: null,
        notice: '',
        project,
      },
      { resetHistory: true },
    )
  }

  const empty = {
    media: {},
    selection: { kind: 'screen', id: DEFAULT_SETTINGS.screens[0].id } as Selection,
    editing: null,
    notice: '',
  }

  return {
    ...DEFAULT_SETTINGS,
    ...empty,
    ...historyFields(history),
    project: null,
    playhead: null,
    exportFormat: 'png',
    exportScale: 1,
    addScreens: (files) => {
      const images = files.filter((f) => f.type.startsWith('image/'))
      if (!images.length) return 0
      const { screens, media, selection } = get()
      const selected = screens.find((s) => s.id === selectedScreenId(selection))
      // The selected empty screen first, then the other empty ones, then new screens.
      const emptyIds = screens.filter((s) => !media[s.id]).map((s) => s.id)
      const targets = (selected && !media[selected.id] ? [selected.id, ...emptyIds.filter((id) => id !== selected.id)] : emptyIds).slice(0, images.length)
      const added: ScreenSettings[] = []
      // New screens copy the device of the selected one, so a row of phones stays a row of phones.
      const deviceId = (selected ?? screens[screens.length - 1]).deviceId
      while (targets.length < images.length && screens.length + added.length < MAX_SCREENS) {
        const screen = newScreen(deviceId)
        added.push(screen)
        targets.push(screen.id)
      }
      const refused = images.length - targets.length
      setState(
        {
          screens: [...screens, ...added],
          selection: targets[0] ? { kind: 'screen', id: targets[0] } : selection,
          notice: refused ? `Up to ${MAX_SCREENS} screens fit on one canvas; ${refused} image${refused > 1 ? 's were' : ' was'} not added.` : '',
        },
        { record: true },
      )
      targets.forEach((id, i) => loadMedia(id, images[i]))
      return refused
    },
    replaceScreenMedia: (id, file) => {
      if (file.type.startsWith('image/')) loadMedia(id, file)
    },
    removeScreen: (id) => {
      const { screens, media, selection } = get()
      revokeBlob(media[id]?.url)
      const { [id]: _, ...rest } = media
      // There is always one screen; removing the last one just empties it.
      if (screens.length === 1) return setState({ media: rest })
      const index = screens.findIndex((s) => s.id === id)
      const remaining = screens.filter((s) => s.id !== id)
      setState(
        {
          screens: remaining,
          media: rest,
          selection:
            selectedScreenId(selection) === id
              ? { kind: 'screen', id: remaining[Math.min(index, remaining.length - 1)].id }
              : selection,
        },
        { record: true },
      )
    },
    moveScreen: (id, step) => {
      const screens = [...get().screens]
      const i = screens.findIndex((s) => s.id === id)
      const j = i + step
      if (i < 0 || j < 0 || j >= screens.length) return
      ;[screens[i], screens[j]] = [screens[j], screens[i]]
      setState({ screens }, { record: true })
    },
    setScreen: (id, patch) =>
      setState(
        { screens: get().screens.map((s) => (s.id === id ? { ...s, ...patch } : s)) },
        { record: true, coalesceKey: coalesceKeyForScreen(id, patch) },
      ),
    setBackgroundImage: (file) => {
      if (!file.type.startsWith('image/')) return
      setState({ background: { kind: 'image', url: URL.createObjectURL(file), blur: 0 } }, { record: true })
    },
    addOverlay: (kind) => {
      const overlay = newOverlay(kind)
      addOverlays(overlay)
      return overlay.id
    },
    addLogo: (file) => {
      if (!file.type.startsWith('image/')) return
      loadImage(file, (src, size) => {
        addOverlays(newOverlay('logo', { src, size }))
        return true
      })
    },
    replaceLogo: (id, file) => {
      if (!file.type.startsWith('image/')) return
      loadImage(file, (src, size) => {
        if (!get().overlays.some((o) => o.id === id)) return false
        setState(
          { overlays: get().overlays.map((o) => (o.id === id ? ({ ...o, src, size } as Overlay) : o)) },
          { record: true },
        )
        return true
      })
    },
    setOverlay: (id, patch) =>
      setState(
        { overlays: get().overlays.map((o) => (o.id === id ? ({ ...o, ...patch } as Overlay) : o)) },
        { record: true, coalesceKey: coalesceKeyForOverlay(id, patch) },
      ),
    removeOverlay: (id) => {
      const { overlays, selection, editing } = get()
      setState(
        {
          overlays: overlays.filter((o) => o.id !== id),
          selection: selection?.id === id ? null : selection,
          editing: editing === id ? null : editing,
        },
        { record: true },
      )
    },
    duplicateOverlay: (id) => {
      const source = get().overlays.find((o) => o.id === id)
      if (!source) return
      // Offset the copy so it does not hide exactly over the original; a logo copy shares its image URL.
      const copy = { ...source, id: crypto.randomUUID(), x: source.x + 2, y: source.y + 2 }
      addOverlays(copy)
      return copy.id
    },
    moveOverlay: (id, step) => {
      const overlays = [...get().overlays]
      const i = overlays.findIndex((o) => o.id === id)
      const j = i + step
      if (i < 0 || j < 0 || j >= overlays.length) return
      ;[overlays[i], overlays[j]] = [overlays[j], overlays[i]]
      setState({ overlays }, { record: true })
    },
    startEditing: (id) => {
      const overlay = get().overlays.find((o) => o.id === id)
      if (overlay && isTextOverlay(overlay)) setState({ editing: id, selection: { kind: 'overlay', id } })
    },
    // Only the overlay being edited can be committed, so a blur after Escape changes nothing.
    commitEditing: (id, text) => {
      if (get().editing !== id) return
      setState(
        { editing: null, overlays: get().overlays.map((o) => (o.id === id && isTextOverlay(o) ? { ...o, text } : o)) },
        { record: true },
      )
    },
    cancelEditing: () => setState({ editing: null }),
    openProject: (record) => loadRecord(record, { id: record.id, name: record.name }),
    restoreDraft: (record, project) => loadRecord(record, project),
    newProject: () => {
      releaseMediaUrls()
      setState({ ...DEFAULT_SETTINGS, ...empty, project: null }, { resetHistory: true })
    },
    undo: () => applyHistoryStep('undo'),
    redo: () => applyHistoryStep('redo'),
    set: (patch) => setState(patch, { record: true, coalesceKey: coalesceKeyForSet(pickSettings(get()), patch) }),
  }
})

const blobOf = (url: string) => fetch(url).then((r) => r.blob())

/** The current design as a project record, with its images as blobs; the caller adds the thumbnail. */
export async function toRecord(id: string, name: string): Promise<ProjectRecord> {
  const st = useEditor.getState()
  const bg = st.background
  const logos = st.overlays.flatMap((o) => (o.kind === 'logo' && o.src.startsWith('blob:') ? [o] : []))
  return {
    id,
    name,
    updatedAt: Date.now(),
    settings: pickSettings(st),
    screens: await Promise.all(
      st.screens.map(async ({ id }) => {
        const m = st.media[id]
        return m ? { id, media: await blobOf(m.url), mediaSize: m.size } : { id }
      }),
    ),
    backgroundImage: bg.kind === 'image' && bg.url.startsWith('blob:') ? await blobOf(bg.url) : undefined,
    overlayImages: Object.fromEntries(await Promise.all(logos.map(async (o) => [o.id, await blobOf(o.src)] as const))),
  }
}
