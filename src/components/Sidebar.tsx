import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { alignRectDelta, computeScreenRects, type AlignEdge } from '../domain/alignment'
import {
  ANIMATION_PRESETS,
  DEFAULT_FOCUS_POINT,
  DEFAULT_FOCUS_ZOOM,
  DEFAULT_VIDEO_DURATION,
  MAX_FOCUS_ZOOM,
  MIN_FOCUS_ZOOM,
  MIN_TRIM_LENGTH,
  ZOOM_PRESETS,
  effectiveDuration,
  videoTrim,
} from '../domain/animation'
import {
  DEVICE_GROUPS,
  deviceGroupOf,
  devicesInGroup,
  getDevice,
  supportsOrientation,
  type Orientation,
} from '../domain/devices'
import {
  GRADIENT_PRESETS,
  MESH_PRESETS,
  PATTERNS,
  RADIUS_PRESETS,
  RATIOS,
  RATIO_GROUPS,
  SCENES,
  MAX_PANELS,
  backgroundCss,
  canvasSize,
  frameSize,
  type ShadowMode,
  type WatermarkPosition,
} from '../domain/scene'
import { FRAME_STYLES, type Rotation } from '../domain/styles'
import {
  MAX_SCREENS,
  hasVideoMedia,
  isVideoMedia,
  selectedScreenId,
  textLocale,
  trimmedVideoDurations,
  useEditor,
  type ScreenMedia,
} from '../state/editorStore'
import { LAYOUT_PRESETS } from '../domain/layout'
import type { MediaFit, ScreenSettings } from '../domain/project'
import { browserRecorderEnv, isScreenRecordingSupported, startScreenRecording, type Recording } from '../services/screenRecorder'
import {
  ANGLE_PRESETS,
  DEFAULT_LID_ANGLE,
  DEVICE_COLORS,
  presetAngles,
  type AnglePreset,
  type DeviceColor,
} from '../render3d/angles'
import {
  FONTS,
  fontFamily,
  isAnnotationOverlay,
  isTextOverlay,
  normalizeLocale,
  overlayPx,
  overlayText,
  type ArrowHead,
  type ArrowOverlay,
  type CalloutOverlay,
  type CalloutShape,
  type FontId,
  type HighlightOverlay,
  type Overlay,
  type OverlayKind,
  type RedactMode,
  type RedactOverlay,
  type StepOverlay,
  type TextLikeOverlay,
} from '../domain/overlays'
import {
  extractMagicGradientsFromUrl,
  getCachedMagicGradients,
  type MagicGradient,
} from '../domain/magicBackground'
import {
  DevicePreview,
  FillPreview,
  PatternPreview,
  RadiusPreview,
  RatioPreview,
  ScenePreview,
  ShadowPreview,
  StylePreview,
} from './Previews'
import { UnsplashPicker } from './UnsplashPicker'

type Tab = 'frame' | 'background' | 'text' | 'extras'
const TABS: [Tab, string][] = [
  ['frame', 'Frame'],
  ['background', 'Background'],
  ['text', 'Text'],
  ['extras', 'Extras'],
]

const ANGLE_LABELS: Record<AnglePreset, string> = {
  front: 'Front',
  'three-quarter-left': '3/4 Left',
  'three-quarter-right': '3/4 Right',
  'low-hero': 'Low hero',
  top: 'Top',
}
const COLOR_LABELS: Record<DeviceColor, string> = {
  silver: 'Silver',
  'space-black': 'Space Black',
  'clay-light': 'Clay Light',
  'clay-dark': 'Clay Dark',
  'matte-sand': 'Matte Sand',
}

type Option<T> = { value: T; label: string; title?: string; preview?: ReactNode }

/** A row of mutually exclusive buttons; every option stays visible so the layout never shifts. */
function Choice<T>({
  options,
  value,
  onChange,
  disabled,
  cols,
}: {
  options: Option<T>[]
  value: T | null
  onChange: (v: T) => void
  disabled?: boolean
  cols?: number
}) {
  return (
    <div
      className={`choice${options.some((o) => o.preview) ? ' tiles' : ''}`}
      style={cols ? { gridTemplateColumns: `repeat(${cols}, 1fr)` } : undefined}
    >
      {options.map((o) => (
        <button
          key={o.label}
          type="button"
          title={o.title}
          aria-pressed={o.value === value}
          disabled={disabled}
          onClick={() => onChange(o.value)}
        >
          {o.preview}
          <span className="caption">{o.label}</span>
        </button>
      ))}
    </div>
  )
}

function Range({
  label,
  value,
  unit = '',
  format,
  min,
  max,
  step,
  disabled,
  onChange,
}: {
  label: string
  value: number
  unit?: string
  format?: (v: number) => string
  min: number
  max: number
  step?: number
  disabled?: boolean
  onChange: (v: number) => void
}) {
  const displayValue = format ? format(value) : `${value}${unit}`
  return (
    <label className="range">
      <span className="range-head">
        {label}
        <output>{displayValue}</output>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={format || unit ? displayValue : undefined}
        disabled={disabled}
        onChange={(e) => onChange(+e.target.value)}
      />
    </label>
  )
}

const ALIGN_ACTIONS: { edge: AlignEdge; label: string; icon: ReactNode }[] = [
  {
    edge: 'left',
    label: 'Align left',
    icon: (
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <path d="M2.5 2.5v11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <rect x="5" y="4" width="8.5" height="3" rx="0.8" fill="currentColor" />
        <rect x="5" y="9" width="5.5" height="3" rx="0.8" fill="currentColor" />
      </svg>
    ),
  },
  {
    edge: 'center-x',
    label: 'Center horizontally',
    icon: (
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <path d="M8 2v12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <rect x="3.5" y="4" width="9" height="3" rx="0.8" fill="currentColor" />
        <rect x="5" y="9" width="6" height="3" rx="0.8" fill="currentColor" />
      </svg>
    ),
  },
  {
    edge: 'right',
    label: 'Align right',
    icon: (
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <path d="M13.5 2.5v11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <rect x="2.5" y="4" width="8.5" height="3" rx="0.8" fill="currentColor" />
        <rect x="5.5" y="9" width="5.5" height="3" rx="0.8" fill="currentColor" />
      </svg>
    ),
  },
  {
    edge: 'top',
    label: 'Align top',
    icon: (
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <path d="M2.5 2.5h11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <rect x="4" y="5" width="3" height="8.5" rx="0.8" fill="currentColor" />
        <rect x="9" y="5" width="3" height="5.5" rx="0.8" fill="currentColor" />
      </svg>
    ),
  },
  {
    edge: 'center-y',
    label: 'Center vertically',
    icon: (
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <path d="M2 8h12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <rect x="4" y="3.5" width="3" height="9" rx="0.8" fill="currentColor" />
        <rect x="9" y="5" width="3" height="6" rx="0.8" fill="currentColor" />
      </svg>
    ),
  },
  {
    edge: 'bottom',
    label: 'Align bottom',
    icon: (
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <path d="M2.5 13.5h11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <rect x="4" y="2.5" width="3" height="8.5" rx="0.8" fill="currentColor" />
        <rect x="9" y="5.5" width="3" height="5.5" rx="0.8" fill="currentColor" />
      </svg>
    ),
  },
]

function AlignBar({ onAlign }: { onAlign: (edge: AlignEdge) => void }) {
  return (
    <div className="field">
      <span className="field-label">Align</span>
      <div className="align-bar" role="group" aria-label="Align to stage">
        {ALIGN_ACTIONS.map(({ edge, label, icon }) => (
          <button key={edge} type="button" aria-label={label} title={label} onClick={() => onAlign(edge)}>
            {icon}
          </button>
        ))}
      </div>
    </div>
  )
}

function measureOverlayRect(overlay: Overlay, stage: { width: number; height: number }) {
  if (typeof document !== 'undefined') {
    for (const el of document.querySelectorAll<HTMLElement>('[data-overlay]')) {
      if (el.dataset.overlay === overlay.id && el.offsetWidth > 0) {
        return { x: el.offsetLeft, y: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight }
      }
    }
  }
  const px = overlayPx(overlay, stage)
  const height = px.height ?? (px.fontSize ?? 0) * (isTextOverlay(overlay) ? overlay.lineHeight : 1)
  return { x: px.left, y: px.top, width: px.width, height }
}

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="group">
      <h3>
        {title}
        {note && <small>{note}</small>}
      </h3>
      {children}
    </section>
  )
}

export function Sidebar() {
  const [tab, setTab] = useState<Tab>('frame')
  // Selecting an overlay on the stage opens its inspector.
  const overlaySelected = useEditor((s) => (s.selection?.kind === 'overlay' ? s.selection.id : null))
  useEffect(() => {
    if (overlaySelected) setTab('text')
  }, [overlaySelected])
  return (
    <aside className="inspector" aria-label="Design settings">
      <div className="tabs" role="tablist">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            role="tab"
            id={`tab-${id}`}
            aria-selected={tab === id}
            aria-controls="inspector-panel"
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="panel" id="inspector-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'frame' && <FramePanel />}
        {tab === 'background' && <BackgroundPanel />}
        {tab === 'text' && <TextPanel />}
        {tab === 'extras' && <ExtrasPanel />}
      </div>
    </aside>
  )
}

function formatDuration(seconds?: number): string {
  const value = typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0 ? seconds : DEFAULT_VIDEO_DURATION
  const rounded = Math.round(value * 10) / 10
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}s`
}

/** Start/end sliders that trim the selected video screen; start always stays before end. */
function VideoTrim({ screen, duration }: { screen: ScreenSettings; duration: number }) {
  const setScreen = useEditor((st) => st.setScreen)
  const { start, end } = videoTrim(duration, screen.trimStart, screen.trimEnd)
  const max = Math.round(duration * 10) / 10
  const seconds = (v: number) => `${v.toFixed(1)}s`
  return (
    <>
      <Range
        label="Trim start"
        value={Math.round(start * 10) / 10}
        format={seconds}
        min={0}
        max={max}
        step={0.1}
        onChange={(v) => setScreen(screen.id, { trimStart: Math.min(v, end - MIN_TRIM_LENGTH) })}
      />
      <Range
        label="Trim end"
        value={Math.round(end * 10) / 10}
        format={seconds}
        min={0}
        max={max}
        step={0.1}
        onChange={(v) => setScreen(screen.id, { trimEnd: Math.min(duration, Math.max(v, start + MIN_TRIM_LENGTH)) })}
      />
    </>
  )
}

/** Records a tab or window and drops the clip into a screen, the same way a pasted file is placed. */
function RecordScreenButton() {
  const [recording, setRecording] = useState<Recording | null>(null)
  const [starting, setStarting] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const env = browserRecorderEnv()
  const supported = isScreenRecordingSupported(env)

  useEffect(() => {
    if (!recording) return
    const started = Date.now()
    setElapsed(0)
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 500)
    return () => clearInterval(timer)
  }, [recording])

  // Leaving the editor mid-recording must not keep the capture running.
  useEffect(() => () => recording?.stop(), [recording])

  const start = async () => {
    setStarting(true)
    const rec = await startScreenRecording(env, (file) => {
      setRecording(null)
      if (!file) return
      const { screens, media, selection, addScreens, replaceScreenMedia } = useEditor.getState()
      const selected = selectedScreenId(selection)
      if (screens.length >= MAX_SCREENS && selected && media[selected]) replaceScreenMedia(selected, file)
      else addScreens([file])
    })
    setStarting(false)
    setRecording(rec)
  }

  const mm = Math.floor(elapsed / 60)
  const ss = String(elapsed % 60).padStart(2, '0')
  return recording ? (
    <button className="danger" aria-live="polite" onClick={() => recording.stop()}>
      Stop recording · {mm}:{ss}
    </button>
  ) : (
    <button
      disabled={!supported || starting}
      title={supported ? 'Record a tab or window into a screen' : 'Screen recording is not supported in this browser'}
      onClick={start}
    >
      Record screen
    </button>
  )
}

/** The screenshots or videos on the canvas: pick one to edit, add more, replace, remove or reorder. */
function ScreensGroup() {
  const s = useEditor()
  const addRef = useRef<HTMLInputElement>(null)
  const replaceRef = useRef<HTMLInputElement>(null)
  const selectedId = selectedScreenId(s.selection) ?? ''
  const index = s.screens.findIndex((sc) => sc.id === selectedId)
  const selected = s.screens[index]
  const selectedMedia = selected ? s.media[selected.id] : undefined
  const full = s.screens.length >= MAX_SCREENS

  return (
    <Group title="Screens" note={`${s.screens.length} of ${MAX_SCREENS}`}>
      <div className="screens" role="group" aria-label="Screens">
        {s.screens.map((sc, i) => {
          const item = s.media[sc.id]
          return (
            <button
              key={sc.id}
              aria-label={`Screen ${i + 1}`}
              aria-pressed={sc.id === selectedId}
              onClick={() => s.set({ selection: { kind: 'screen', id: sc.id } })}
            >
              {item ? (
                isVideoMedia(item) ? (
                  <>
                    <video src={item.url} muted playsInline preload="metadata" />
                    <span className="screen-video-badge" aria-hidden="true">
                      Video
                    </span>
                  </>
                ) : (
                  <img src={item.url} alt="" />
                )
              ) : (
                'Empty'
              )}
            </button>
          )
        })}
        {!full && (
          <button className="screen-add" aria-label="Add screens" onClick={() => addRef.current?.click()}>
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>
      {selectedMedia && isVideoMedia(selectedMedia) && (
        <div className="media-meta" aria-label="Selected video info">
          <span className="media-badge">Video</span>
          <span>
            {formatDuration(selectedMedia.duration)} · {selectedMedia.size.width} × {selectedMedia.size.height}
          </span>
        </div>
      )}
      {selected && selectedMedia && isVideoMedia(selectedMedia) && (
        <VideoTrim screen={selected} duration={selectedMedia.duration ?? DEFAULT_VIDEO_DURATION} />
      )}
      <div className="screen-tools">
        <button disabled={!selected} onClick={() => replaceRef.current?.click()}>
          {selectedMedia ? 'Replace' : 'Choose media'}
        </button>
        <div className="seg" role="group" aria-label="Reorder">
          <button aria-label="Move left" disabled={index <= 0} onClick={() => s.moveScreen(selectedId, -1)}>
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
              <path d="M10 3.5 5.5 8l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button
            aria-label="Move right"
            disabled={index < 0 || index >= s.screens.length - 1}
            onClick={() => s.moveScreen(selectedId, 1)}
          >
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
              <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
        <button
          className="danger"
          disabled={!selected || (s.screens.length === 1 && !selectedMedia)}
          onClick={() => s.removeScreen(selectedId)}
        >
          Remove
        </button>
      </div>
      <div className="row-actions">
        <RecordScreenButton />
      </div>
      <input
        ref={addRef}
        type="file"
        accept="image/*,video/*"
        multiple
        hidden
        onChange={(e) => {
          s.addScreens([...(e.target.files ?? [])])
          e.target.value = ''
        }}
      />
      <input
        ref={replaceRef}
        type="file"
        accept="image/*,video/*"
        hidden
        onChange={(e) => {
          if (e.target.files?.[0]) s.replaceScreenMedia(selectedId, e.target.files[0])
          e.target.value = ''
        }}
      />
    </Group>
  )
}

function FramePanel() {
  const s = useEditor()
  const screen = s.screens.find((sc) => sc.id === selectedScreenId(s.selection)) ?? s.screens[0]
  const setDevice = (deviceId: string) => s.setScreen(screen.id, { deviceId })
  const device = getDevice(screen.deviceId)
  const group = deviceGroupOf(device)
  const models = devicesInGroup(group)
  // Hardware frames have fixed corners and body; radius and style only apply to screenshots, browsers, and desktop windows.
  const hardware = device.kind !== 'screenshot' && device.kind !== 'browser' && device.kind !== 'window'
  // A realistic device has its own body, lighting and contact shadow, and the camera angle replaces rotation.
  const realistic = device.kind === '3d'
  const rotate = (axis: keyof Rotation, value: number) => s.set({ rotation: { ...s.rotation, [axis]: value } })
  const rotated = s.rotation.x !== 0 || s.rotation.y !== 0 || s.rotation.z !== 0

  const many = s.screens.length > 1
  const index = s.screens.indexOf(screen)
  const browserUrlId = useId()
  const browserTitleId = useId()

  const mediaFit: MediaFit = screen.mediaFit ?? 'cover'
  const mediaPosX = screen.mediaPosX ?? 50
  const mediaPosY = screen.mediaPosY ?? 50
  const mediaZoom = screen.mediaZoom ?? 1
  const framed = mediaFit !== 'cover' || mediaPosX !== 50 || mediaPosY !== 50 || mediaZoom !== 1

  const alignScreen = (edge: AlignEdge) => {
    const stage = canvasSize(s.ratio, s.panels)
    const rects = computeScreenRects(s.screens, s.media, s.layout, s.frameStyle, stage)
    const rect = rects[index]
    if (!rect) return
    const { dx, dy } = alignRectDelta(rect, stage, edge)
    if (!dx && !dy) return
    s.setScreen(screen.id, {
      dx: screen.dx + (dx / stage.width) * 100,
      dy: screen.dy + (dy / stage.height) * 100,
    })
  }

  return (
    <>
      <ScreensGroup />

      <Group title="Device" note={many ? `Screen ${index + 1}` : undefined}>
        <Choice
          cols={3}
          value={group.id}
          options={DEVICE_GROUPS.map((g) => ({
            value: g.id,
            label: g.label,
            preview: <DevicePreview device={devicesInGroup(g)[0]} />,
          }))}
          onChange={(groupId) => {
            const target = DEVICE_GROUPS.find((g) => g.id === groupId)
            if (target) setDevice(devicesInGroup(target)[0].id)
          }}
        />
        {models.length > 1 && (
          <select aria-label="Model" value={screen.deviceId} onChange={(e) => setDevice(e.target.value)}>
            {models.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>
        )}
        {supportsOrientation(device) && (
          <div className="field">
            <span className="field-label">Orientation</span>
            <Choice<Orientation>
              value={screen.orientation ?? 'portrait'}
              options={[
                { value: 'portrait', label: 'Portrait' },
                { value: 'landscape', label: 'Landscape' },
              ]}
              onChange={(orientation) => s.setScreen(screen.id, { orientation })}
            />
          </div>
        )}
        {many && (
          <button
            className="link"
            disabled={s.screens.every((sc) => sc.deviceId === screen.deviceId)}
            onClick={() => s.set({ screens: s.screens.map((sc) => ({ ...sc, deviceId: screen.deviceId })) })}
          >
            Apply to all screens
          </button>
        )}
      </Group>

      {device.kind === 'window' && (
        <Group title="Window bar" note={many ? `Screen ${index + 1}` : undefined}>
          <div className="field">
            <label htmlFor={browserTitleId}>Window title</label>
            <input
              id={browserTitleId}
              type="text"
              maxLength={80}
              placeholder="Untitled Window"
              value={screen.browserTitle ?? ''}
              onChange={(e) => s.setScreen(screen.id, { browserTitle: e.target.value })}
            />
          </div>
        </Group>
      )}

      {device.kind === 'browser' && (
        <Group title="Browser bar" note={many ? `Screen ${index + 1}` : undefined}>
          <div className="field">
            <label htmlFor={browserUrlId}>Address URL</label>
            <input
              id={browserUrlId}
              type="text"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={120}
              placeholder="https://example.com"
              value={screen.browserUrl ?? ''}
              onChange={(e) => s.setScreen(screen.id, { browserUrl: e.target.value })}
            />
          </div>
          {device.browser === 'chrome' && (
            <div className="field">
              <label htmlFor={browserTitleId}>Tab title</label>
              <input
                id={browserTitleId}
                type="text"
                maxLength={80}
                placeholder="Page title"
                value={screen.browserTitle ?? ''}
                onChange={(e) => s.setScreen(screen.id, { browserTitle: e.target.value })}
              />
            </div>
          )}
        </Group>
      )}

      <Group title="Framing" note={many ? `Screen ${index + 1}` : undefined}>
        <Choice<MediaFit>
          value={mediaFit}
          options={[
            { value: 'cover', label: 'Cover' },
            { value: 'contain', label: 'Contain' },
          ]}
          onChange={(fit) => s.setScreen(screen.id, { mediaFit: fit })}
        />
        <Range
          label="Position X"
          unit="%"
          value={Math.round(mediaPosX)}
          min={0}
          max={100}
          onChange={(v) => s.setScreen(screen.id, { mediaPosX: v })}
        />
        <Range
          label="Position Y"
          unit="%"
          value={Math.round(mediaPosY)}
          min={0}
          max={100}
          onChange={(v) => s.setScreen(screen.id, { mediaPosY: v })}
        />
        <Range
          label="Zoom"
          value={Number(mediaZoom.toFixed(2))}
          format={(v) => `${v.toFixed(2)}x`}
          min={1}
          max={3}
          step={0.05}
          onChange={(v) => s.setScreen(screen.id, { mediaZoom: v })}
        />
        <button
          type="button"
          className="link"
          disabled={!framed}
          onClick={() => s.setScreen(screen.id, { mediaFit: 'cover', mediaPosX: 50, mediaPosY: 50, mediaZoom: 1 })}
        >
          Reset framing
        </button>
      </Group>

      <Group title="Layout">
        <Choice
          value={s.layout.preset}
          disabled={!many}
          options={LAYOUT_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
          onChange={(preset) => s.set({ layout: { ...s.layout, preset } })}
        />
        <Range
          label="Gap"
          unit="%"
          disabled={!many || s.layout.preset === 'cascade'}
          value={s.layout.gap}
          min={0}
          max={12}
          step={0.5}
          onChange={(gap) => s.set({ layout: { ...s.layout, gap } })}
        />
        <Range
          label={many ? `Size of screen ${index + 1}` : 'Size'}
          unit="%"
          value={Math.round(screen.scale * 100)}
          min={30}
          max={200}
          onChange={(v) => s.setScreen(screen.id, { scale: v / 100 })}
        />
        <AlignBar onAlign={alignScreen} />
        <button
          className="link"
          disabled={!screen.dx && !screen.dy && screen.scale === 1}
          onClick={() => s.setScreen(screen.id, { dx: 0, dy: 0, scale: 1 })}
        >
          Reset position and size
        </button>
      </Group>

      <Group title="Aspect ratio">
        <Choice
          cols={5}
          value={s.ratio}
          options={RATIOS.filter((r) => r.group === 'standard').map((r) => {
            const { width, height } = frameSize(r.id)
            const title = r.usage ? `${r.label} · ${r.usage} (${width}×${height})` : `${r.label} (${width}×${height})`
            return { value: r.id, label: r.id, title, preview: <RatioPreview ratio={r.id} /> }
          })}
          onChange={(ratio) => s.set({ ratio })}
        />
        {RATIO_GROUPS.filter((g) => g.id !== 'standard').map((group) => (
          <div key={group.id} className="ratio-section">
            <span className="subhead">{group.label}</span>
            <div className="ratio-presets" role="group" aria-label={`${group.label} presets`}>
              {RATIOS.filter((r) => r.group === group.id).map((r) => {
                const { width, height } = frameSize(r.id)
                return (
                  <button
                    key={r.id}
                    type="button"
                    className="ratio-preset"
                    aria-pressed={s.ratio === r.id}
                    title={r.usage ? `${r.label} · ${r.usage}` : r.label}
                    onClick={() => s.set({ ratio: r.id })}
                  >
                    <RatioPreview ratio={r.id} />
                    <span className="ratio-preset-meta">
                      <span className="ratio-preset-name">{r.label}</span>
                      {r.usage && <span className="ratio-preset-usage">{r.usage}</span>}
                    </span>
                    <span className="ratio-preset-size">
                      {width}×{height}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
        <Range label="Panels" value={s.panels} min={1} max={MAX_PANELS} onChange={(panels) => s.set({ panels })} />
        {s.panels > 1 && (
          <p className="hint">
            One continuous canvas {s.panels} frames wide. Export saves each panel as its own image in a ZIP.
          </p>
        )}
      </Group>

      {realistic &&
        (() => {
          const model = device.model ?? 'phone'
          const preset = presetAngles(model, screen.angle)
          const azimuth = Math.round(screen.camera?.azimuth ?? preset.azimuth)
          const elevation = Math.round(screen.camera?.elevation ?? preset.elevation)
          const lidAngle = Math.round(screen.lidAngle ?? DEFAULT_LID_ANGLE)
          const hasCustomCamera =
            screen.camera !== undefined &&
            (Math.round(screen.camera.azimuth) !== preset.azimuth ||
              Math.round(screen.camera.elevation) !== preset.elevation)
          const hasCustomLid =
            model === 'laptop' && screen.lidAngle !== undefined && Math.round(screen.lidAngle) !== DEFAULT_LID_ANGLE
          const customCamera = hasCustomCamera || hasCustomLid
          return (
            <>
              <Group title="Camera" note={many ? `Screen ${index + 1}` : undefined}>
                <Choice
                  cols={3}
                  value={hasCustomCamera ? null : screen.angle}
                  options={ANGLE_PRESETS.map((a) => ({ value: a, label: ANGLE_LABELS[a] }))}
                  onChange={(angle) => s.setScreen(screen.id, { angle, camera: undefined })}
                />
                <Range
                  label="Azimuth"
                  unit="°"
                  value={azimuth}
                  min={-180}
                  max={180}
                  onChange={(v) => s.setScreen(screen.id, { camera: { azimuth: v, elevation } })}
                />
                <Range
                  label="Elevation"
                  unit="°"
                  value={elevation}
                  min={-45}
                  max={85}
                  onChange={(v) => s.setScreen(screen.id, { camera: { azimuth, elevation: v } })}
                />
                {model === 'laptop' && (
                  <Range
                    label="Lid angle"
                    unit="°"
                    value={lidAngle}
                    min={0}
                    max={140}
                    onChange={(v) => s.setScreen(screen.id, { lidAngle: v })}
                  />
                )}
                <button
                  type="button"
                  className="link"
                  disabled={!customCamera}
                  onClick={() =>
                    s.setScreen(screen.id, {
                      camera: undefined,
                      ...(model === 'laptop' ? { lidAngle: undefined } : {}),
                    })
                  }
                >
                  Reset camera
                </button>
                <p className="hint">Hold Shift and drag on the canvas to orbit.</p>
              </Group>
              <Group title="Finish">
                <Choice
                  cols={3}
                  value={screen.color}
                  options={DEVICE_COLORS.map((c) => ({ value: c, label: COLOR_LABELS[c] }))}
                  onChange={(color) => s.setScreen(screen.id, { color })}
                />
              </Group>
            </>
          )
        })()}

      {!realistic && (
        <>
          <Group title="Style" note={hardware ? 'Fixed by the device' : undefined}>
            <Choice
              cols={3}
              disabled={hardware}
              value={s.frameStyle}
              options={FRAME_STYLES.map((st) => ({ value: st.id, label: st.label, preview: <StylePreview id={st.id} /> }))}
              onChange={(frameStyle) => s.set({ frameStyle })}
            />
            <Choice
              disabled={hardware}
              value={s.radius}
              options={Object.entries(RADIUS_PRESETS).map(([name, value]) => ({
                value,
                label: name,
                preview: <RadiusPreview radius={value} />,
              }))}
              onChange={(radius) => s.set({ radius })}
            />
            <Range
              label="Corner radius"
              disabled={hardware}
              value={s.radius}
              min={0}
              max={120}
              onChange={(radius) => s.set({ radius })}
            />
          </Group>

          <Group title="Shadow">
            <Choice<ShadowMode>
              value={s.shadow.mode}
              options={(['none', 'spread', 'hug'] as const).map((mode) => ({
                value: mode,
                label: mode[0].toUpperCase() + mode.slice(1),
                preview: <ShadowPreview mode={mode} />,
              }))}
              onChange={(mode) => s.set({ shadow: { ...s.shadow, mode } })}
            />
            <Range
              label="Opacity"
              disabled={s.shadow.mode === 'none'}
              value={s.shadow.opacity}
              min={0}
              max={100}
              onChange={(opacity) => s.set({ shadow: { ...s.shadow, opacity } })}
            />
          </Group>

          <Group title="Rotation">
            {(['x', 'y', 'z'] as const).map((axis) => (
              <Range
                key={axis}
                label={`Tilt ${axis.toUpperCase()}`}
                unit="°"
                value={s.rotation[axis]}
                min={axis === 'z' ? -180 : -60}
                max={axis === 'z' ? 180 : 60}
                onChange={(v) => rotate(axis, v)}
              />
            ))}
            <button className="link" disabled={!rotated} onClick={() => s.set({ rotation: { x: 0, y: 0, z: 0 } })}>
              Reset rotation
            </button>
          </Group>
        </>
      )}
    </>
  )
}

function BackgroundPanel() {
  const s = useEditor()
  const bg = s.background
  const bgFileRef = useRef<HTMLInputElement>(null)
  // The Image tab can be open before an image is chosen, so the background keeps its previous value meanwhile.
  const [imageTab, setImageTab] = useState(bg.kind === 'image')
  // Follow background changes made elsewhere (templates, opened projects).
  useEffect(() => setImageTab(bg.kind === 'image'), [bg.kind])

  const selectedId = selectedScreenId(s.selection)
  const activeMedia: ScreenMedia | undefined =
    (selectedId ? s.media[selectedId] : undefined) ??
    s.screens.map((sc) => s.media[sc.id]).find((item): item is ScreenMedia => Boolean(item))
  const activeMediaUrl = activeMedia?.url
  const activeMediaKind = isVideoMedia(activeMedia) ? 'video' : 'image'

  const [magicGradients, setMagicGradients] = useState<MagicGradient[]>(() =>
    activeMediaUrl ? (getCachedMagicGradients(activeMediaUrl) ?? []) : [],
  )
  const [magicLoading, setMagicLoading] = useState(false)

  useEffect(() => {
    if (!activeMediaUrl) {
      setMagicGradients([])
      setMagicLoading(false)
      return
    }
    const cached = getCachedMagicGradients(activeMediaUrl)
    if (cached) {
      setMagicGradients(cached)
      setMagicLoading(false)
      return
    }
    let cancelled = false
    setMagicLoading(true)
    extractMagicGradientsFromUrl(activeMediaUrl, activeMediaKind)
      .then((gradients) => {
        if (cancelled) return
        setMagicGradients(gradients)
        setMagicLoading(false)
      })
      .catch(() => {
        if (cancelled) return
        setMagicGradients([])
        setMagicLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [activeMediaUrl, activeMediaKind])

  const applyMagicGradient = (g: MagicGradient) => {
    setImageTab(false)
    s.set({ background: { kind: 'gradient', from: g.from, to: g.to, angle: g.angle } })
  }

  const matchScreenshot = async () => {
    if (!activeMediaUrl) return
    const existing = magicGradients.length > 0 ? magicGradients : getCachedMagicGradients(activeMediaUrl)
    if (existing?.length) {
      setMagicGradients(existing)
      applyMagicGradient(existing[0])
      return
    }
    setMagicLoading(true)
    try {
      const extracted = await extractMagicGradientsFromUrl(activeMediaUrl, activeMediaKind)
      setMagicGradients(extracted)
      if (extracted[0]) applyMagicGradient(extracted[0])
    } catch {
      setMagicGradients([])
    } finally {
      setMagicLoading(false)
    }
  }

  const kinds = {
    transparent: { kind: 'transparent' as const },
    solid: { kind: 'solid' as const, color: '#1e1e1e' },
    gradient: { kind: 'gradient' as const, from: GRADIENT_PRESETS[0][0], to: GRADIENT_PRESETS[0][1], angle: 135 },
    mesh: {
      kind: 'mesh' as const,
      base: MESH_PRESETS[0].base,
      colors: [...MESH_PRESETS[0].colors] as [string, string, string, string],
      angle: 0,
    },
  }

  return (
    <>
      <Group title="Fill">
        <Choice<keyof typeof kinds | 'image'>
          cols={3}
          value={imageTab ? 'image' : bg.kind}
          options={[
            { value: 'transparent', label: 'None', preview: <FillPreview background={kinds.transparent} /> },
            {
              value: 'solid',
              label: 'Solid',
              preview: <FillPreview background={bg.kind === 'solid' ? bg : kinds.solid} />,
            },
            {
              value: 'gradient',
              label: 'Gradient',
              preview: <FillPreview background={bg.kind === 'gradient' ? bg : kinds.gradient} />,
            },
            {
              value: 'mesh',
              label: 'Mesh',
              preview: <FillPreview background={bg.kind === 'mesh' ? bg : kinds.mesh} />,
            },
            {
              value: 'image',
              label: 'Image',
              preview: bg.kind === 'image' ? <FillPreview background={bg} /> : <span className="thumb thumb-photo" aria-hidden="true" />,
            },
          ]}
          onChange={(kind) => {
            if (kind === 'image') return setImageTab(true)
            setImageTab(false)
            if (kind === 'mesh') {
              s.set({
                background: {
                  kind: 'mesh',
                  base: kinds.mesh.base,
                  colors: [...kinds.mesh.colors] as [string, string, string, string],
                  angle: kinds.mesh.angle,
                },
              })
              return
            }
            s.set({ background: { ...kinds[kind] } })
          }}
        />

        <div className="magic-bg">
          <button
            type="button"
            className="magic-btn"
            disabled={!activeMediaUrl || magicLoading}
            title={
              !activeMediaUrl
                ? 'Add a screenshot or video first to match its colors'
                : activeMediaKind === 'video'
                  ? 'Generate a gradient matched to the active video'
                  : 'Generate a gradient matched to the active screenshot'
            }
            onClick={() => void matchScreenshot()}
          >
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
              <path
                d="M8 1.5 9.5 6.5 14.5 8 9.5 9.5 8 14.5 6.5 9.5 1.5 8 6.5 6.5Z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
            </svg>
            {magicLoading ? 'Matching…' : activeMediaKind === 'video' ? 'Match video' : 'Match screenshot'}
          </button>
          {magicGradients.length > 0 && (
            <div className="magic-swatches" role="group" aria-label="Matched screenshot gradients">
              {magicGradients.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className="magic-swatch"
                  title={`${g.label} (${g.from} to ${g.to})`}
                  aria-pressed={
                    !imageTab &&
                    bg.kind === 'gradient' &&
                    bg.from.toLowerCase() === g.from.toLowerCase() &&
                    bg.to.toLowerCase() === g.to.toLowerCase() &&
                    bg.angle === g.angle
                  }
                  onClick={() => applyMagicGradient(g)}
                >
                  <span
                    className="magic-chip"
                    aria-hidden="true"
                    style={{ background: `linear-gradient(${g.angle}deg, ${g.from}, ${g.to})` }}
                  />
                  <span className="caption">{g.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {!imageTab && bg.kind === 'solid' && (
          <label className="color">
            Color
            <input
              type="color"
              value={bg.color}
              onChange={(e) => s.set({ background: { ...bg, color: e.target.value } })}
            />
          </label>
        )}

        {!imageTab && bg.kind === 'gradient' && (
          <>
            <div className="swatches">
              {GRADIENT_PRESETS.map(([from, to]) => (
                <button
                  key={from + to}
                  aria-label={`Gradient ${from} to ${to}`}
                  aria-pressed={bg.from === from && bg.to === to}
                  className="swatch"
                  style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}
                  onClick={() => s.set({ background: { ...bg, from, to } })}
                />
              ))}
            </div>
            <div className="pair">
              <label className="color">
                From
                <input
                  type="color"
                  value={bg.from}
                  onChange={(e) => s.set({ background: { ...bg, from: e.target.value } })}
                />
              </label>
              <label className="color">
                To
                <input
                  type="color"
                  value={bg.to}
                  onChange={(e) => s.set({ background: { ...bg, to: e.target.value } })}
                />
              </label>
            </div>
            <Range
              label="Angle"
              unit="°"
              value={bg.angle}
              min={0}
              max={360}
              onChange={(angle) => s.set({ background: { ...bg, angle } })}
            />
          </>
        )}

        {!imageTab && bg.kind === 'mesh' && (
          <>
            <div className="swatches" role="group" aria-label="Mesh presets">
              {MESH_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  title={preset.name}
                  aria-label={`Mesh preset ${preset.name}`}
                  aria-pressed={
                    bg.base.toLowerCase() === preset.base.toLowerCase() &&
                    preset.colors.every((c, i) => bg.colors[i].toLowerCase() === c.toLowerCase())
                  }
                  className="swatch"
                  style={{ background: backgroundCss({ kind: 'mesh', base: preset.base, colors: preset.colors, angle: 0 }) }}
                  onClick={() =>
                    s.set({
                      background: {
                        kind: 'mesh',
                        base: preset.base,
                        colors: [...preset.colors] as [string, string, string, string],
                        angle: bg.angle ?? 0,
                      },
                    })
                  }
                />
              ))}
            </div>
            <label className="color">
              Base
              <input
                type="color"
                value={bg.base}
                onChange={(e) => s.set({ background: { ...bg, base: e.target.value } })}
              />
            </label>
            <div className="pair">
              {bg.colors.map((c, i) => (
                <label className="color" key={i}>
                  Color {i + 1}
                  <input
                    type="color"
                    value={c}
                    onChange={(e) => {
                      const colors = [...bg.colors] as [string, string, string, string]
                      colors[i] = e.target.value
                      s.set({ background: { ...bg, colors } })
                    }}
                  />
                </label>
              ))}
            </div>
            <Range
              label="Angle"
              unit="°"
              value={bg.angle ?? 0}
              min={0}
              max={360}
              onChange={(angle) => s.set({ background: { ...bg, angle } })}
            />
          </>
        )}

        {imageTab && (
          <>
            <button className="upload" onClick={() => bgFileRef.current?.click()}>
              Upload background image
            </button>
            <input
              ref={bgFileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => e.target.files?.[0] && s.setBackgroundImage(e.target.files[0])}
            />
            {bg.kind === 'image' && (
              <>
                <Range
                  label="Blur"
                  value={bg.blur}
                  min={0}
                  max={60}
                  onChange={(blur) => s.set({ background: { ...bg, blur } })}
                />
                {bg.credit && (
                  <p className="hint">
                    Photo by{' '}
                    <a href={bg.credit.link} target="_blank" rel="noreferrer">
                      {bg.credit.name}
                    </a>{' '}
                    on Unsplash
                  </p>
                )}
              </>
            )}
          </>
        )}
      </Group>

      {imageTab && (
        <Group title="Unsplash">
          <UnsplashPicker
            ratio={s.ratio}
            onPick={(p) => s.set({ background: { kind: 'image', url: p.url, blur: 0, credit: p.credit } })}
          />
        </Group>
      )}

      <Group title="Texture">
        <Choice
          cols={3}
          value={s.pattern.kind}
          options={PATTERNS.map((p) => ({
            value: p.id,
            label: p.label,
            preview: <PatternPreview kind={p.id} background={backgroundCss(bg)} color={s.pattern.color} />,
          }))}
          onChange={(kind) => s.set({ pattern: { ...s.pattern, kind } })}
        />
        {s.pattern.kind !== 'none' && (
          <>
            <label className="color">
              Color
              <input
                type="color"
                value={s.pattern.color}
                onChange={(e) => s.set({ pattern: { ...s.pattern, color: e.target.value } })}
              />
            </label>
            <Range
              label="Opacity"
              unit="%"
              value={s.pattern.opacity}
              min={0}
              max={100}
              onChange={(opacity) => s.set({ pattern: { ...s.pattern, opacity } })}
            />
            <Range
              label="Scale"
              unit="px"
              value={s.pattern.scale}
              min={16}
              max={96}
              onChange={(scale) => s.set({ pattern: { ...s.pattern, scale } })}
            />
          </>
        )}
        <Range
          label="Film grain"
          unit="%"
          value={s.grain}
          min={0}
          max={100}
          onChange={(grain) => s.set({ grain })}
        />
      </Group>

      <Group title="Scene">
        <Choice
          cols={3}
          value={s.scene.kind}
          options={SCENES.map((sc) => ({
            value: sc.id,
            label: sc.label,
            preview: <ScenePreview kind={sc.id} background={backgroundCss(bg)} />,
          }))}
          onChange={(kind) => s.set({ scene: { ...s.scene, kind } })}
        />
        <Range
          label="Intensity"
          disabled={s.scene.kind === 'none'}
          value={s.scene.opacity}
          min={0}
          max={100}
          onChange={(opacity) => s.set({ scene: { ...s.scene, opacity } })}
        />
      </Group>
    </>
  )
}

function ExtrasPanel() {
  const s = useEditor()
  const wm = s.watermark
  const anim = s.animation
  const noWatermark = !wm.text
  const hasVideo = hasVideoMedia(s.media)
  const videoExportLength = effectiveDuration(anim, trimmedVideoDurations(s.screens, s.media))

  return (
    <>
      <Group title="Watermark">
        <input
          type="text"
          aria-label="Watermark text"
          placeholder="Text, e.g. yoursite.com"
          value={wm.text}
          onChange={(e) => s.set({ watermark: { ...wm, text: e.target.value } })}
        />
        <select
          aria-label="Watermark position"
          disabled={noWatermark}
          value={wm.position}
          onChange={(e) => s.set({ watermark: { ...wm, position: e.target.value as WatermarkPosition } })}
        >
          <option value="bottom-right">Bottom right</option>
          <option value="bottom-left">Bottom left</option>
          <option value="top-right">Top right</option>
          <option value="top-left">Top left</option>
        </select>
        <Range
          label="Opacity"
          disabled={noWatermark}
          value={wm.opacity}
          min={10}
          max={100}
          onChange={(opacity) => s.set({ watermark: { ...wm, opacity } })}
        />
      </Group>

      <Group title="Animation" note={hasVideo && anim.preset === 'none' ? `Video length · ${videoExportLength}s` : 'Enables video export'}>
        <Choice
          cols={3}
          value={anim.preset}
          options={ANIMATION_PRESETS.map((a) => ({ value: a.id, label: a.label }))}
          onChange={(preset) => s.set({ animation: { ...anim, preset }, pickingFocus: false })}
        />
        <Range
          label="Duration"
          unit="s"
          disabled={anim.preset === 'none'}
          value={anim.duration}
          min={2}
          max={10}
          step={0.5}
          onChange={(duration) => s.set({ animation: { ...anim, duration } })}
        />
        {(['x', 'y'] as const).map((axis) => (
          <Range
            key={axis}
            label={`Zoom focus ${axis.toUpperCase()}`}
            unit="%"
            disabled={!ZOOM_PRESETS.includes(anim.preset)}
            value={anim.focus[axis]}
            min={0}
            max={100}
            onChange={(v) => s.set({ animation: { ...anim, focus: { ...anim.focus, [axis]: v } } })}
          />
        ))}
        {anim.preset === 'focus-zoom' && (
          <>
            {(['x', 'y'] as const).map((axis) => (
              <Range
                key={axis}
                label={`Focus point ${axis.toUpperCase()}`}
                unit="%"
                value={Math.round((anim.focusPoint ?? DEFAULT_FOCUS_POINT)[axis] * 100)}
                min={0}
                max={100}
                onChange={(v) =>
                  s.set({
                    animation: { ...anim, focusPoint: { ...(anim.focusPoint ?? DEFAULT_FOCUS_POINT), [axis]: v / 100 } },
                  })
                }
              />
            ))}
            <Range
              label="Focus zoom"
              format={(v) => `${v.toFixed(1)}×`}
              value={anim.focusZoom ?? DEFAULT_FOCUS_ZOOM}
              min={MIN_FOCUS_ZOOM}
              max={MAX_FOCUS_ZOOM}
              step={0.1}
              onChange={(focusZoom) => s.set({ animation: { ...anim, focusZoom } })}
            />
            <button type="button" aria-pressed={s.pickingFocus} onClick={() => s.set({ pickingFocus: !s.pickingFocus })}>
              {s.pickingFocus ? 'Click the canvas…' : 'Pick on canvas'}
            </button>
            <p className="hint">Zooms in, holds, then zooms back out around the marked point.</p>
          </>
        )}
      </Group>
    </>
  )
}

const WEIGHTS = [300, 400, 500, 600, 700, 800, 900]
const IMAGE_TYPES = 'image/png,image/jpeg,image/svg+xml,image/webp'

const OVERLAY_TITLES: Record<OverlayKind, string> = {
  text: 'Text',
  button: 'Button',
  logo: 'Logo',
  redact: 'Redact',
  arrow: 'Arrow',
  callout: 'Callout',
  step: 'Step',
  highlight: 'Highlight',
}

const HIGHLIGHT_SWATCHES = ['#facc15', '#4ade80', '#38bdf8', '#fb7185', '#c084fc', '#fb923c'] as const

const REDACT_MODES: { value: RedactMode; label: string }[] = [
  { value: 'blur', label: 'Blur' },
  { value: 'pixelate', label: 'Pixelate' },
  { value: 'solid', label: 'Solid' },
]

const ARROW_HEADS: { value: ArrowHead; label: string }[] = [
  { value: 'end', label: 'End' },
  { value: 'both', label: 'Both' },
  { value: 'none', label: 'None' },
]

const CALLOUT_SHAPES: { value: CalloutShape; label: string }[] = [
  { value: 'rect', label: 'Rectangle' },
  { value: 'ellipse', label: 'Ellipse' },
]

function OverlayIcon({ kind }: { kind: OverlayKind }) {
  switch (kind) {
    case 'redact':
      return (
        <svg className="overlay-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <rect x="2" y="3.5" width="12" height="9" rx="2" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path d="M5 6.5h2v2H5zm4 0h2v2H9zm-2 2h2v2H7z" fill="currentColor" />
        </svg>
      )
    case 'arrow':
      return (
        <svg className="overlay-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <path
            d="M2.5 11.5Q7 4.5 13 5.5m-3.2-2.3L13.2 5.6 10.6 8.6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )
    case 'callout':
      return (
        <svg className="overlay-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <rect x="2.2" y="3.2" width="11.6" height="9.6" rx="2.2" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      )
    case 'step':
      return (
        <svg className="overlay-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path d="M7 6.2 8.4 5v6" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    case 'highlight':
      return (
        <svg className="overlay-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <rect x="2" y="5" width="12" height="6" rx="1.5" fill="currentColor" fillOpacity="0.32" stroke="currentColor" strokeWidth="1.3" />
        </svg>
      )
    case 'logo':
      return (
        <svg className="overlay-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <rect x="2.5" y="2.5" width="11" height="11" rx="2" fill="none" stroke="currentColor" strokeWidth="1.3" />
          <circle cx="6" cy="6" r="1.2" fill="currentColor" />
          <path d="M3.5 12 7 8.5l2 2 1.8-1.8 2.2 3.3" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      )
    case 'button':
      return (
        <svg className="overlay-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <rect x="2" y="4.5" width="12" height="7" rx="3.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path d="M5.5 8h5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      )
    default:
      return (
        <svg className="overlay-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <path d="M3.5 4h9M8 4v8.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      )
  }
}

function overlaySummary(o: Overlay): string {
  if (o.kind === 'logo') return 'Logo'
  if (o.kind === 'redact') {
    const label = o.mode === 'blur' ? 'Blur' : o.mode === 'pixelate' ? 'Pixelate' : 'Solid'
    return `${label} mask`
  }
  if (o.kind === 'arrow') return o.curve === 0 ? 'Straight arrow' : 'Curved arrow'
  if (o.kind === 'callout') return o.shape === 'ellipse' ? 'Ellipse highlight' : 'Box highlight'
  if (o.kind === 'step') return `Step ${o.step}`
  if (o.kind === 'highlight') return 'Highlighter'
  return o.text.trim().split('\n')[0] || 'Empty text'
}

/** Text, CTA buttons, logos and annotations above the screens: add them, pick one, edit it. */
function TextPanel() {
  const s = useEditor()
  const logoRef = useRef<HTMLInputElement>(null)
  const replaceRef = useRef<HTMLInputElement>(null)
  const selection = s.selection
  const selected = selection?.kind === 'overlay' ? s.overlays.find((o) => o.id === selection.id) : undefined
  const index = selected ? s.overlays.indexOf(selected) : -1
  const alignOverlay = (edge: AlignEdge) => {
    if (!selected) return
    const stage = canvasSize(s.ratio, s.panels)
    const rect = measureOverlayRect(selected, stage)
    const { dx, dy } = alignRectDelta(rect, stage, edge)
    if (!dx && !dy) return
    s.setOverlay(selected.id, {
      x: selected.x + (dx / stage.width) * 100,
      y: selected.y + (dy / stage.height) * 100,
    })
  }

  return (
    <>
      <Group title="Text & annotations" note="Above the screens">
        <div className="row-actions">
          <button onClick={() => s.addOverlay('text')}>Add text</button>
          <button onClick={() => s.addOverlay('button')}>Add button</button>
          <button onClick={() => logoRef.current?.click()}>Add logo</button>
        </div>
        <div className="annotation-section">
          <span className="subhead">Annotations</span>
          <div className="annotation-actions" role="group" aria-label="Add annotation">
            <button type="button" onClick={() => s.addOverlay('redact')}>
              <OverlayIcon kind="redact" />
              Redact
            </button>
            <button type="button" onClick={() => s.addOverlay('arrow')}>
              <OverlayIcon kind="arrow" />
              Arrow
            </button>
            <button type="button" onClick={() => s.addOverlay('callout')}>
              <OverlayIcon kind="callout" />
              Callout
            </button>
            <button type="button" onClick={() => s.addOverlay('step')}>
              <OverlayIcon kind="step" />
              Step
            </button>
            <button type="button" onClick={() => s.addOverlay('highlight')}>
              <OverlayIcon kind="highlight" />
              Highlight
            </button>
          </div>
        </div>
        <input
          ref={logoRef}
          type="file"
          accept={IMAGE_TYPES}
          hidden
          onChange={(e) => {
            if (e.target.files?.[0]) s.addLogo(e.target.files[0])
            e.target.value = ''
          }}
        />
        {s.overlays.length > 0 && (
          <div className="overlay-list" role="group" aria-label="Overlays">
            {s.overlays.map((o) => (
              <button
                key={o.id}
                aria-pressed={o.id === selected?.id}
                onClick={() => s.set({ selection: { kind: 'overlay', id: o.id } })}
              >
                <OverlayIcon kind={o.kind} />
                <small>{o.kind}</small>
                <span className="overlay-name">{overlaySummary(o)}</span>
              </button>
            ))}
          </div>
        )}
        <p className="hint">Double-click text to edit in place. Drag corners to resize annotations (Shift locks ratio).</p>
      </Group>

      <LanguagesGroup />

      {selected && (
        <Group title={OVERLAY_TITLES[selected.kind]}>
          {isTextOverlay(selected) && <TextFields overlay={selected} />}
          {selected.kind === 'redact' && <RedactFields overlay={selected} />}
          {selected.kind === 'arrow' && <ArrowFields overlay={selected} />}
          {selected.kind === 'callout' && <CalloutFields overlay={selected} />}
          {selected.kind === 'step' && <StepFields overlay={selected} />}
          {selected.kind === 'highlight' && <HighlightFields overlay={selected} />}
          {selected.kind === 'logo' && (
            <>
              <button onClick={() => replaceRef.current?.click()}>Replace image</button>
              <input
                ref={replaceRef}
                type="file"
                accept={IMAGE_TYPES}
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) s.replaceLogo(selected.id, file)
                }}
              />
            </>
          )}
          <Range
            label={selected.kind === 'button' ? 'Max width' : 'Width'}
            unit="%"
            value={Math.round(selected.width * 10) / 10}
            min={2}
            max={100}
            step={0.5}
            onChange={(width) => s.setOverlay(selected.id, { width })}
          />
          {isAnnotationOverlay(selected) && (
            <Range
              label="Height"
              unit="%"
              value={Math.round(selected.height * 10) / 10}
              min={2}
              max={100}
              step={0.5}
              onChange={(height) => s.setOverlay(selected.id, { height })}
            />
          )}
          <Range
            label="Rotation"
            unit="°"
            value={Math.round(selected.rotation)}
            min={-180}
            max={180}
            onChange={(rotation) => s.setOverlay(selected.id, { rotation })}
          />
          <Range
            label="Opacity"
            unit="%"
            value={selected.opacity}
            min={0}
            max={100}
            onChange={(opacity) => s.setOverlay(selected.id, { opacity })}
          />
          <AlignBar onAlign={alignOverlay} />
          <div className="row-actions">
            <button disabled={index >= s.overlays.length - 1} onClick={() => s.moveOverlay(selected.id, 1)}>
              Forward
            </button>
            <button disabled={index <= 0} onClick={() => s.moveOverlay(selected.id, -1)}>
              Backward
            </button>
            <button onClick={() => s.duplicateOverlay(selected.id)}>Duplicate</button>
            <button className="danger" onClick={() => s.removeOverlay(selected.id)}>
              Delete
            </button>
          </div>
        </Group>
      )}
    </>
  )
}

function RedactFields({ overlay: o }: { overlay: RedactOverlay }) {
  const s = useEditor()
  const set = (patch: Record<string, unknown>) => s.setOverlay(o.id, patch)
  return (
    <>
      <Choice<RedactMode>
        cols={3}
        value={o.mode}
        options={REDACT_MODES}
        onChange={(mode) => set({ mode })}
      />
      {o.mode !== 'solid' && (
        <Range
          label="Intensity"
          value={o.intensity}
          min={1}
          max={30}
          step={1}
          onChange={(intensity) => set({ intensity })}
        />
      )}
      {o.mode === 'solid' && (
        <label className="color">
          Color
          <input type="color" value={o.color} onChange={(e) => set({ color: e.target.value })} />
        </label>
      )}
      <Range
        label="Corner radius"
        unit="px"
        value={o.radius}
        min={0}
        max={60}
        step={1}
        onChange={(radius) => set({ radius })}
      />
    </>
  )
}

function ArrowFields({ overlay: o }: { overlay: ArrowOverlay }) {
  const s = useEditor()
  const set = (patch: Record<string, unknown>) => s.setOverlay(o.id, patch)
  return (
    <>
      <label className="color">
        Color
        <input type="color" value={o.color} onChange={(e) => set({ color: e.target.value })} />
      </label>
      <Range
        label="Stroke width"
        value={o.strokeWidth}
        min={1}
        max={12}
        step={0.5}
        onChange={(strokeWidth) => set({ strokeWidth })}
      />
      <Range
        label="Curve"
        value={o.curve}
        min={-50}
        max={50}
        step={1}
        onChange={(curve) => set({ curve })}
      />
      <Choice<ArrowHead>
        cols={3}
        value={o.head}
        options={ARROW_HEADS}
        onChange={(head) => set({ head })}
      />
    </>
  )
}

function CalloutFields({ overlay: o }: { overlay: CalloutOverlay }) {
  const s = useEditor()
  const set = (patch: Record<string, unknown>) => s.setOverlay(o.id, patch)
  return (
    <>
      <Choice<CalloutShape>
        cols={2}
        value={o.shape}
        options={CALLOUT_SHAPES}
        onChange={(shape) => set({ shape })}
      />
      <div className="pair">
        <label className="color">
          Stroke
          <input type="color" value={o.color} onChange={(e) => set({ color: e.target.value })} />
        </label>
        <label className="color">
          Fill
          <input type="color" value={o.fill} onChange={(e) => set({ fill: e.target.value })} />
        </label>
      </div>
      <Range
        label="Stroke width"
        value={o.strokeWidth}
        min={1}
        max={12}
        step={0.5}
        onChange={(strokeWidth) => set({ strokeWidth })}
      />
      <Range
        label="Fill opacity"
        unit="%"
        value={o.fillOpacity}
        min={0}
        max={100}
        step={1}
        onChange={(fillOpacity) => set({ fillOpacity })}
      />
      {o.shape === 'rect' && (
        <Range
          label="Corner radius"
          unit="px"
          value={o.radius}
          min={0}
          max={60}
          step={1}
          onChange={(radius) => set({ radius })}
        />
      )}
    </>
  )
}

function StepFields({ overlay: o }: { overlay: StepOverlay }) {
  const s = useEditor()
  const set = (patch: Record<string, unknown>) => s.setOverlay(o.id, patch)
  return (
    <>
      <Range
        label="Step number"
        value={o.step}
        min={1}
        max={99}
        step={1}
        onChange={(step) => set({ step })}
      />
      <div className="pair">
        <label className="color">
          Badge
          <input type="color" value={o.fill} onChange={(e) => set({ fill: e.target.value })} />
        </label>
        <label className="color">
          Number
          <input type="color" value={o.color} onChange={(e) => set({ color: e.target.value })} />
        </label>
      </div>
    </>
  )
}

function HighlightFields({ overlay: o }: { overlay: HighlightOverlay }) {
  const s = useEditor()
  const set = (patch: Record<string, unknown>) => s.setOverlay(o.id, patch)
  return (
    <>
      <div className="swatches" role="group" aria-label="Highlighter presets">
        {HIGHLIGHT_SWATCHES.map((hex) => (
          <button
            key={hex}
            type="button"
            className="swatch"
            style={{ background: hex }}
            aria-label={`Highlight ${hex}`}
            aria-pressed={o.color.toLowerCase() === hex}
            onClick={() => set({ color: hex })}
          />
        ))}
      </div>
      <label className="color">
        Color
        <input type="color" value={o.color} onChange={(e) => set({ color: e.target.value })} />
      </label>
      <Range
        label="Corner radius"
        unit="px"
        value={o.radius}
        min={0}
        max={60}
        step={1}
        onChange={(radius) => set({ radius })}
      />
    </>
  )
}

/** Locale list for text variants; picking a locale shows and edits its texts on the stage. */
function LanguagesGroup() {
  const s = useEditor()
  const [draft, setDraft] = useState('')
  const active = textLocale(s)
  const base = s.baseLocale || 'default'
  const add = () => {
    const code = normalizeLocale(draft)
    if (code && code !== base && !s.locales.includes(code)) s.set({ locales: [...s.locales, code], activeLocale: code })
    setDraft('')
  }
  return (
    <Group title="Languages" note="Text variants">
      {s.locales.length > 0 && (
        <div className="seg" role="group" aria-label="Show texts in">
          {[null, ...s.locales].map((code) => (
            <button key={code ?? ''} aria-pressed={active === code} onClick={() => s.set({ activeLocale: code })}>
              {code ?? base}
            </button>
          ))}
        </div>
      )}
      <div className="row-actions">
        <input
          type="text"
          aria-label="Locale code"
          placeholder="Add locale, e.g. es"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <button disabled={!normalizeLocale(draft)} onClick={add}>
          Add
        </button>
      </div>
      {s.locales.length > 0 && (
        <>
          <div className="row-actions">
            {s.locales.map((code) => (
              <button
                key={code}
                aria-label={`Remove ${code}`}
                onClick={() => s.set({ locales: s.locales.filter((l) => l !== code) })}
              >
                {code} ×
              </button>
            ))}
          </div>
          <input
            type="text"
            aria-label="Base locale folder"
            placeholder="Base locale, e.g. en"
            value={s.baseLocale}
            onChange={(e) => s.set({ baseLocale: normalizeLocale(e.target.value) })}
          />
          <p className="hint">Export renders every language into its own folder of the ZIP. Missing texts use the base text.</p>
        </>
      )}
    </Group>
  )
}

/** Content and type settings of a text or button overlay; buttons add their pill. */
function TextFields({ overlay: o }: { overlay: TextLikeOverlay }) {
  const s = useEditor()
  const set = (patch: Record<string, unknown>) => s.setOverlay(o.id, patch)
  const locale = textLocale(s)
  return (
    <>
      <textarea
        aria-label={locale ? `Text (${locale})` : 'Text'}
        rows={3}
        value={locale ? (o.translations?.[locale] ?? '') : o.text}
        // A missing translation shows (and exports) the base text.
        placeholder={locale ? overlayText(o, null) || 'Type something' : 'Type something'}
        onChange={(e) =>
          set(locale ? { translations: { ...o.translations, [locale]: e.target.value } } : { text: e.target.value })
        }
      />
      <select
        aria-label="Font"
        value={o.font}
        style={{ fontFamily: fontFamily(o.font) }}
        onChange={(e) => set({ font: e.target.value as FontId })}
      >
        {FONTS.map((f) => (
          <option key={f.id} value={f.id} style={{ fontFamily: f.family }}>
            {f.label}
          </option>
        ))}
      </select>
      <div className="pair">
        <select aria-label="Weight" value={o.weight} onChange={(e) => set({ weight: +e.target.value })}>
          {WEIGHTS.map((w) => (
            <option key={w} value={w}>
              {w}
            </option>
          ))}
        </select>
        <label className="color">
          {o.kind === 'button' ? 'Text' : 'Color'}
          <input type="color" value={o.color} onChange={(e) => set({ color: e.target.value })} />
        </label>
      </div>
      <Range label="Size" unit="%" value={o.size} min={0.5} max={20} step={0.1} onChange={(size) => set({ size })} />
      <Choice
        value={o.align}
        options={(['left', 'center', 'right'] as const).map((a) => ({ value: a, label: a[0].toUpperCase() + a.slice(1) }))}
        onChange={(align) => set({ align })}
      />
      <Range label="Line height" value={o.lineHeight} min={0.8} max={2} step={0.05} onChange={(lineHeight) => set({ lineHeight })} />
      <Range
        label="Letter spacing"
        unit="em"
        value={o.letterSpacing}
        min={-0.1}
        max={0.4}
        step={0.01}
        onChange={(letterSpacing) => set({ letterSpacing })}
      />
      <div className="row-actions">
        <label className="check">
          <input type="checkbox" checked={o.uppercase} onChange={(e) => set({ uppercase: e.target.checked })} />
          Uppercase
        </label>
        <label className="check">
          <input type="checkbox" checked={o.italic} onChange={(e) => set({ italic: e.target.checked })} />
          Italic
        </label>
      </div>
      {o.kind === 'button' && (
        <>
          <label className="color">
            Fill
            <input type="color" value={o.fill} onChange={(e) => set({ fill: e.target.value })} />
          </label>
          <Range label="Corner radius" unit="em" value={o.radius} min={0} max={2} step={0.05} onChange={(radius) => set({ radius })} />
          <Range label="Padding X" unit="em" value={o.padX} min={0} max={4} step={0.1} onChange={(padX) => set({ padX })} />
          <Range label="Padding Y" unit="em" value={o.padY} min={0} max={3} step={0.1} onChange={(padY) => set({ padY })} />
          <Range label="Border" unit="em" value={o.border} min={0} max={0.3} step={0.01} onChange={(border) => set({ border })} />
        </>
      )}
    </>
  )
}
