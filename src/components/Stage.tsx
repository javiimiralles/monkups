import { Add01Icon, ImageUpload01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  forwardRef,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { computeScreenRects, computeSnap, type SnapGuide } from '../domain/alignment'
import { getDevice } from '../domain/devices'
import { type Rect } from '../domain/layout'
import { backgroundCss, canvasSize, frameSize, grainCss, patternLayer, sceneLayer, shadowCss } from '../domain/scene'
import {
  CANVAS_CAMERA_IDENTITY,
  DEFAULT_FOCUS_POINT,
  IDENTITY,
  ZOOM_PRESETS,
  canvasCameraAt,
  canvasCameraCss,
  poseAt,
  poseCss,
} from '../domain/animation'
import {
  arrowGeometry,
  fontFamily,
  hexToRgba,
  isAnnotationOverlay,
  isTextOverlay,
  localizeOverlays,
  mixHex,
  overlayPx,
  redactBlurPx,
  redactPixelCellPx,
  strokeWidthPx,
  type ArrowOverlay,
  type CalloutOverlay,
  type HighlightOverlay,
  type Overlay,
  type RedactOverlay,
  type StepOverlay,
  type TextLikeOverlay,
} from '../domain/overlays'
import { rotationCss } from '../domain/styles'
import { beforeCapture } from '../export/captureHooks'
import { presetAngles } from '../render3d/angles'
import { ensureFontsLoaded } from '../services/fontLoader'
import { MAX_SCREENS, hasDesignContent, isVideoMedia, selectedScreenId, textLocale, useEditor } from '../state/editorStore'
import { Device3D } from './Device3D'
import { DeviceFrame } from './DeviceFrame'
import { ScreenVideo } from './ScreenVideo'

/** Renders the scene at full export resolution, scaled down to fit the viewport. */
export const Stage = forwardRef<HTMLDivElement>(function Stage(_, stageRef) {
  const fileRef = useRef<HTMLInputElement>(null)
  const {
    screens,
    media,
    selection,
    layout,
    ratio,
    radius,
    frameStyle,
    rotation,
    shadow,
    background,
    pattern,
    grain,
    scene,
    watermark,
    animation,
    playhead,
    pickingFocus,
    overlays: designOverlays,
    panels,
    locales,
    activeLocale,
    editing,
    addScreens,
    setScreen,
    setOverlay,
    startEditing,
    commitEditing,
    cancelEditing,
    set,
  } = useEditor()
  // The animation pose moves the whole composition; the static rotation tilts each screen.
  const pose = playhead === null ? IDENTITY : poseAt(animation.preset, playhead)
  // Focus Zoom moves a camera over the whole canvas: background, screens, overlays and watermark alike.
  const camera = playhead === null ? CANVAS_CAMERA_IDENTITY : canvasCameraAt(animation, playhead)
  const focusZoom = animation.preset === 'focus-zoom' && playhead === null
  const focusPoint = animation.focusPoint ?? DEFAULT_FOCUS_POINT
  // The focus only pivots zoom presets; otherwise transforms keep their centered pivot.
  const zoomed = ZOOM_PRESETS.includes(animation.preset)
  const focus = zoomed ? `${animation.focus.x}% ${animation.focus.y}%` : undefined
  // Texts show (and inline editing writes) the active locale; everything below sees the resolved overlays.
  const locale = textLocale({ activeLocale, locales })
  const overlays = useMemo(() => localizeOverlays(designOverlays, locale), [designOverlays, locale])
  const { width, height } = canvasSize(ratio, panels)
  const panelWidth = frameSize(ratio).width
  const stage = { width, height }
  const areaRef = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState(0.4)
  // Transient drag preview moves the dragged element live at 60fps without pushing Zustand history until pointerup.
  const [dragPreview, setDragPreview] = useState<{ id: string; dx: number; dy: number } | null>(null)
  const [guides, setGuides] = useState<SnapGuide[]>([])

  useEffect(() => {
    if (playhead !== null) {
      setDragPreview(null)
      setGuides([])
    }
  }, [playhead])

  useEffect(() => {
    const area = areaRef.current
    if (!area) return
    const observer = new ResizeObserver(([entry]) => {
      const { width: aw, height: ah } = entry.contentRect
      setFit(Math.min(aw / width, ah / height))
    })
    observer.observe(area)
    return () => observer.disconnect()
  }, [width, height])

  const single = screens.length === 1
  const rects = computeScreenRects(screens, media, layout, frameStyle, stage)
  const displayRects = rects.map((r, i) =>
    dragPreview && dragPreview.id === screens[i].id
      ? { ...r, x: r.x + dragPreview.dx, y: r.y + dragPreview.dy }
      : r,
  )
  // The pose wrapper hugs the composition, so the zoom focus is a percentage of what is shown.
  const group = bounds(displayRects)

  // Realistic devices take their angle and animations from the 3D WebGL camera, not flat 2D CSS transforms.
  const realistic = screens.map((s) => getDevice(s.deviceId).kind === '3d')
  const anyRealistic = realistic.some(Boolean)
  const tilt = (i: number) =>
    realistic[i]
      ? { x: 0, y: 0, z: 0 }
      : { x: pose.rx + rotation.x, y: pose.ry + rotation.y, z: pose.rz + rotation.z }

  const frame = (i: number) => {
    const s = screens[i]
    const device = getDevice(s.deviceId)
    const mediaFit = s.mediaFit ?? 'cover'
    const posX = s.mediaPosX ?? 50
    const posY = s.mediaPosY ?? 50
    const zoom = s.mediaZoom ?? 1
    const item = media[s.id]
    if (device.kind === '3d')
      return (
        <Device3D
          model={device.model!}
          angle={s.angle}
          color={s.color}
          orientation={s.orientation}
          camera={s.camera}
          lidAngle={s.lidAngle}
          animationPreset={animation.preset}
          playhead={playhead}
          src={item?.url}
          mediaKind={item?.kind}
          mediaFit={s.mediaFit}
          mediaPosX={s.mediaPosX}
          mediaPosY={s.mediaPosY}
          mediaZoom={s.mediaZoom}
          trim={s}
          width={rects[i].width}
          height={rects[i].height}
        />
      )
    const mediaStyle: CSSProperties = {
      objectFit: mediaFit,
      objectPosition: `${posX}% ${posY}%`,
      ...(zoom !== 1 ? { transform: `scale(${zoom})`, transformOrigin: `${posX}% ${posY}%` } : {}),
    }
    return (
      <DeviceFrame
        device={device}
        width={rects[i].width}
        height={rects[i].height}
        radius={radius}
        shadow={shadowCss(shadow.mode, shadow.opacity)}
        frameStyle={frameStyle}
        orientation={s.orientation}
        browserUrl={s.browserUrl}
        browserTitle={s.browserTitle}
        mediaFit={mediaFit}
      >
        {item ? (
          isVideoMedia(item) ? (
            <ScreenVideo src={item.url} alt={`Screen ${i + 1}`} playhead={playhead} style={mediaStyle} trim={s} />
          ) : (
            <img src={item.url} alt={`Screen ${i + 1}`} className="media" style={mediaStyle} />
          )
        ) : (
          <div className="placeholder" />
        )}
      </DeviceFrame>
    )
  }

  const pat = patternLayer(pattern)
  const grainLayer = grainCss(grain)
  const layer = sceneLayer(scene.kind)
  const sceneEl = layer && (
    <div
      className="layer"
      style={{
        background: layer.background,
        filter: layer.blur ? `blur(${layer.blur}px)` : undefined,
        opacity: scene.opacity / 100,
      }}
    />
  )
  const sceneBack = layer && !layer.front ? sceneEl : null
  const sceneFront = layer?.front ? sceneEl : null
  const hasMedia = Object.keys(media).length > 0
  const hasContent = hasDesignContent({ media, overlays, watermark })

  // Text and button heights come from their content, so the selection boxes measure the rendered overlays.
  const overlayLayer = useRef<HTMLDivElement>(null)
  const [boxes, setBoxes] = useState<Record<string, Rect>>({})
  const measure = () => {
    const next: Record<string, Rect> = {}
    overlayLayer.current?.querySelectorAll<HTMLElement>('[data-overlay]').forEach((el) => {
      next[el.dataset.overlay!] = { x: el.offsetLeft, y: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight }
    })
    setBoxes((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
  }
  useLayoutEffect(measure)
  // Load any on-demand bundled fonts used by overlays, then re-measure selection boxes once faces resolve.
  const overlayFontKey = overlays
    .filter(isTextOverlay)
    .map((o) => o.font)
    .join(',')
  useEffect(() => {
    const fonts = overlays.filter(isTextOverlay).map((o) => o.font)
    if (!fonts.length) return
    let active = true
    void ensureFontsLoaded(fonts).then(() => {
      if (active) measure()
    })
    return () => {
      active = false
    }
  }, [overlayFontKey])

  // Ensure every active overlay font face is loaded before modern-screenshot captures the stage.
  useEffect(() => {
    return beforeCapture(async (_pixelRatio, capturing) => {
      if (!capturing) return
      const fonts = useEditor.getState().overlays.filter(isTextOverlay).map((o) => o.font)
      if (!fonts.length) return
      await ensureFontsLoaded(fonts)
      if (typeof document !== 'undefined' && document.fonts?.ready) {
        await document.fonts.ready
      }
    })
  }, [])

  // Fonts load after the first paint and change text sizes without a render.
  useEffect(() => {
    const layer = overlayLayer.current
    if (!layer) return
    const observer = new ResizeObserver(measure)
    layer.querySelectorAll('[data-overlay]').forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [overlays])

  return (
    <div className="stage-area" ref={areaRef}>
      <input
        ref={fileRef}
        type="file"
        aria-label="Add screenshots or videos"
        accept="image/*,video/*"
        multiple
        hidden
        onChange={(e) => {
          addScreens([...(e.target.files ?? [])])
          e.target.value = ''
        }}
      />
      {/* The mat, the empty-state prompt and the selection layer sit outside the exported stage node. */}
      <div className="mat" style={{ width: width * fit, height: height * fit }}>
        {hasContent ? (
          <button
            className="replace"
            // A full canvas only takes a file into a selected empty screen.
            disabled={screens.length >= MAX_SCREENS && (() => {
              const id = selectedScreenId(selection)
              return !id || !!media[id]
            })()}
            onClick={() => fileRef.current?.click()}
          >
            <HugeiconsIcon icon={Add01Icon} size={14} aria-hidden="true" />
            Add screens
          </button>
        ) : (
          <button className="empty" onClick={() => fileRef.current?.click()}>
            <span className="empty-icon">
              <HugeiconsIcon icon={ImageUpload01Icon} size={26} aria-hidden="true" />
            </span>
            <strong>Add screenshots or videos</strong>
            <span>Up to {MAX_SCREENS}. Drop, paste, or click to choose</span>
          </button>
        )}
        {/* The transform and the transparency checkerboard live on this wrapper so the exported node stays clean. */}
        <div
          className={background.kind === 'transparent' ? 'checker' : undefined}
          style={{ width, height, transform: `scale(${fit})`, transformOrigin: '0 0' }}
          // Clicking empty stage clears the selection; clicking inside the text being edited does not.
          onPointerDown={(e) => {
            if (!(e.target as HTMLElement).isContentEditable) set({ selection: null })
          }}
        >
          <div ref={stageRef} className="stage" style={{ width, height }}>
            <div className="camera" style={{ transform: canvasCameraCss(camera) }}>
              <div
                className="layer"
                style={{
                  background: backgroundCss(background),
                  ...(background.kind === 'image' && background.blur
                    ? { filter: `blur(${background.blur}px)`, transform: 'scale(1.1)' }
                    : {}),
                }}
              />
              {pat && (
                <div
                  className="layer"
                  style={{
                    backgroundImage: pat.backgroundImage,
                    backgroundSize: pat.backgroundSize,
                    opacity: pat.opacity,
                    pointerEvents: 'none',
                  }}
                />
              )}
              {sceneBack}
              {grainLayer && (
                <div
                  className="layer"
                  style={{
                    backgroundImage: grainLayer.backgroundImage,
                    backgroundSize: grainLayer.backgroundSize,
                    opacity: grainLayer.opacity,
                    pointerEvents: 'none',
                  }}
                />
              )}
              {hasMedia &&
                (single ? (
                  // A lone screen keeps the one-device structure: flex-centred, one transform summing pose and rotation.
                  // Realistic 3D devices animate through their WebGL camera instead of flat 2D CSS transforms.
                  <div
                    style={{
                      left: displayRects[0].x - (width - displayRects[0].width) / 2,
                      top: displayRects[0].y - (height - displayRects[0].height) / 2,
                      transform: realistic[0] ? undefined : poseCss({ ...pose, rx: tilt(0).x, ry: tilt(0).y, rz: tilt(0).z }),
                      transformOrigin: realistic[0] ? undefined : focus,
                    }}
                  >
                    {frame(0)}
                  </div>
                ) : (
                  <div
                    style={{
                      position: 'absolute',
                      left: group.x,
                      top: group.y,
                      width: group.width,
                      height: group.height,
                      transform: anyRealistic ? undefined : poseCss({ ...pose, rx: 0, ry: 0, rz: 0 }),
                      transformOrigin: anyRealistic ? undefined : focus,
                    }}
                  >
                    {screens.map((s, i) => (
                      <div
                        key={s.id}
                        style={{
                          position: 'absolute',
                          left: displayRects[i].x - group.x,
                          top: displayRects[i].y - group.y,
                          // Nested perspective rotations do not compose, so the pose angles join the static rotation here.
                          // In mixed 2D+3D scenes, 2D screens take the full 2D pose locally while 3D screens animate in WebGL.
                          transform: realistic[i]
                            ? undefined
                            : anyRealistic
                              ? poseCss({ ...pose, rx: tilt(i).x, ry: tilt(i).y, rz: tilt(i).z })
                              : rotationCss(tilt(i)),
                          transformOrigin: !realistic[i] && anyRealistic ? focus : undefined,
                        }}
                      >
                        {frame(i)}
                      </div>
                    ))}
                  </div>
                ))}
              {sceneFront}
              {/* Overlays sit above the screens and outside the pose wrapper, so animations leave them still. */}
              {overlays.length > 0 && (
                <div className="layer" ref={overlayLayer}>
                  {overlays.map((o) => (
                    <OverlayView
                      key={o.id}
                      overlay={o}
                      stage={stage}
                      editing={editing === o.id}
                      dragOffset={dragPreview?.id === o.id ? { dx: dragPreview.dx, dy: dragPreview.dy } : undefined}
                      onCommit={(text) => commitEditing(o.id, text)}
                      onCancel={cancelEditing}
                    />
                  ))}
                </div>
              )}
              {watermark.text && (
                <div
                  className={`watermark ${watermark.position}`}
                  style={{ opacity: watermark.opacity / 100, fontSize: width * 0.022 }}
                >
                  {watermark.text}
                </div>
              )}
            </div>
          </div>
        </div>
        {/* Editor-only panel dividers sit on the mat, outside the exported stage node. */}
        {Array.from({ length: panels - 1 }, (_, i) => (
          <div key={i} className="panel-divider" aria-hidden style={{ left: (i + 1) * panelWidth * fit }} />
        ))}
        {/* Editor-only Focus Zoom marker and picker live on the mat, outside the exported stage node. */}
        {focusZoom && (
          <div
            className="focus-marker"
            aria-hidden
            style={{ left: focusPoint.x * width * fit, top: focusPoint.y * height * fit }}
          />
        )}
        {focusZoom && pickingFocus && (
          <div
            className="focus-pick"
            title="Click to set the Focus Zoom point"
            onPointerDown={(e) => {
              const box = e.currentTarget.getBoundingClientRect()
              const at = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 1000) / 1000
              set({
                animation: {
                  ...animation,
                  focusPoint: { x: at((e.clientX - box.left) / box.width), y: at((e.clientY - box.top) / box.height) },
                },
                pickingFocus: false,
              })
            }}
          />
        )}
        {(hasMedia || overlays.length > 0) && playhead === null && (
          <SelectionLayer
            fit={fit}
            stage={stage}
            guides={guides}
            onDragChange={(preview, nextGuides) => {
              setDragPreview(preview)
              setGuides(nextGuides)
            }}
            items={[
              ...(hasMedia ? screens : []).map(
                (s, i): SelectionItem => {
                  const device = getDevice(s.deviceId)
                  const preset = device.kind === '3d' ? presetAngles(device.model!, s.angle) : null
                  return {
                    id: s.id,
                    label: `Screen ${i + 1}`,
                    rect: rects[i],
                    selected: s.id === selectedScreenId(selection),
                    onSelect: () => set({ selection: { kind: 'screen', id: s.id } }),
                    // A drag moves the screen off its layout slot; the preset stays the base.
                    onMove: (ddx, ddy) => setScreen(s.id, { dx: s.dx + (ddx / width) * 100, dy: s.dy + (ddy / height) * 100 }),
                    // Shift+drag orbits realistic 3D cameras directly on the stage without affecting normal dragging.
                    orbit: preset
                      ? {
                          azimuth: s.camera?.azimuth ?? preset.azimuth,
                          elevation: s.camera?.elevation ?? preset.elevation,
                          onChange: (azimuth, elevation) => setScreen(s.id, { camera: { azimuth, elevation } }),
                        }
                      : undefined,
                  }
                },
              ),
              // The overlay being edited takes the pointer itself, so its box steps aside.
              ...overlays.flatMap((o): SelectionItem[] => {
                const box = boxes[o.id]
                if (!box || editing === o.id) return []
                const textOverlay = isTextOverlay(o)
                const annotation = isAnnotationOverlay(o)
                return [
                  {
                    id: o.id,
                    label: overlayLabel(o),
                    rect: box,
                    rotation: o.rotation,
                    placeholder: textOverlay && !o.text ? 'Type something' : undefined,
                    freeResize: annotation,
                    selected: selection?.id === o.id,
                    onSelect: () => set({ selection: { kind: 'overlay', id: o.id } }),
                    onMove: (ddx, ddy) => setOverlay(o.id, { x: o.x + (ddx / width) * 100, y: o.y + (ddy / height) * 100 }),
                    onResize: (dw, dh, proportional) => {
                      if (annotation) {
                        if (proportional) {
                          const factor = Math.max(0.1, (box.width + dw) / Math.max(1, box.width))
                          return setOverlay(o.id, {
                            width: clampPercent(o.width * factor),
                            height: clampPercent(o.height * factor),
                          })
                        }
                        return setOverlay(o.id, {
                          width: clampPercent(o.width + (dw / width) * 100),
                          height: clampPercent(o.height + (dh / height) * 100),
                        })
                      }
                      const factor = Math.max(0.1, (box.width + dw) / Math.max(1, box.width))
                      // A button is sized by its text; Shift scales a text block's type with its width.
                      if (o.kind === 'button') return setOverlay(o.id, { size: Math.max(0.5, o.size * factor) })
                      const next = Math.max(2, o.width * factor)
                      setOverlay(o.id, o.kind === 'text' && proportional ? { width: next, size: o.size * factor } : { width: next })
                    },
                    onEdit: textOverlay ? () => startEditing(o.id) : undefined,
                  },
                ]
              }),
            ]}
          />
        )}
      </div>
    </div>
  )
})

function bounds(rects: Rect[]): Rect {
  const x = Math.min(...rects.map((r) => r.x))
  const y = Math.min(...rects.map((r) => r.y))
  const right = Math.max(...rects.map((r) => r.x + r.width))
  const bottom = Math.max(...rects.map((r) => r.y + r.height))
  return { x, y, width: right - x, height: bottom - y }
}

const clampPercent = (n: number) => Math.round(Math.max(2, Math.min(100, n)) * 10) / 10

function overlayLabel(o: Overlay): string {
  if (o.kind === 'logo') return 'Logo'
  if (o.kind === 'redact') return 'Redact'
  if (o.kind === 'arrow') return 'Arrow'
  if (o.kind === 'callout') return 'Callout'
  if (o.kind === 'step') return `Step ${o.step}`
  if (o.kind === 'highlight') return 'Highlight'
  return o.text || 'Empty text'
}

/** Something on the stage that can be selected and dragged; rects are in stage pixels. */
export type SelectionItem = {
  id: string
  label: string
  rect: Rect
  selected: boolean
  onSelect: () => void
  /** Called once when a drag ends, with the total movement in stage pixels. */
  onMove: (dx: number, dy: number) => void
  /** Degrees around the centre, matching the element under the box. */
  rotation?: number
  /** Editor-only hint drawn in the box, such as for an empty text. */
  placeholder?: string
  /** True when the corner handle resizes width and height independently unless Shift is held. */
  freeResize?: boolean
  /** Called once when the corner handle is released, with width and height deltas in stage pixels. */
  onResize?: (dw: number, dh: number, proportional: boolean) => void
  onEdit?: () => void
  /** Optional 3D camera orbit controller triggered via Shift+drag on realistic 3D devices. */
  orbit?: { azimuth: number; elevation: number; onChange: (azimuth: number, elevation: number) => void }
}

const textCss = (o: TextLikeOverlay, fontSize: number | undefined): CSSProperties => ({
  fontFamily: fontFamily(o.font),
  fontSize,
  fontSizeAdjust: 'from-font',
  fontWeight: o.weight,
  fontStyle: o.italic ? 'italic' : 'normal',
  color: o.color,
  textAlign: o.align,
  lineHeight: o.lineHeight,
  letterSpacing: `${o.letterSpacing}em`,
  textTransform: o.uppercase ? 'uppercase' : 'none',
  whiteSpace: 'pre-wrap',
  overflowWrap: 'break-word',
})

// Deterministic 4x4 luminance weights for crisp, export-safe pixelate redaction tiles.
const MOSAIC_CELLS: readonly { col: number; row: number; light: number; opacity: number }[] = [
  { col: 0, row: 0, light: 0.72, opacity: 0.92 },
  { col: 1, row: 0, light: 0.42, opacity: 0.88 },
  { col: 2, row: 0, light: 0.84, opacity: 0.94 },
  { col: 3, row: 0, light: 0.25, opacity: 0.9 },
  { col: 0, row: 1, light: 0.34, opacity: 0.88 },
  { col: 1, row: 1, light: 0.78, opacity: 0.95 },
  { col: 2, row: 1, light: 0.18, opacity: 0.92 },
  { col: 3, row: 1, light: 0.62, opacity: 0.88 },
  { col: 0, row: 2, light: 0.86, opacity: 0.94 },
  { col: 1, row: 2, light: 0.22, opacity: 0.9 },
  { col: 2, row: 2, light: 0.56, opacity: 0.88 },
  { col: 3, row: 2, light: 0.76, opacity: 0.94 },
  { col: 0, row: 3, light: 0.48, opacity: 0.9 },
  { col: 1, row: 3, light: 0.68, opacity: 0.92 },
  { col: 2, row: 3, light: 0.3, opacity: 0.9 },
  { col: 3, row: 3, light: 0.82, opacity: 0.95 },
]

function RedactView({
  overlay: o,
  stage,
  base,
  width,
  height,
}: {
  overlay: RedactOverlay
  stage: { width: number; height: number }
  base: CSSProperties
  width: number
  height: number
}) {
  const blur = redactBlurPx(o.intensity, stage.width)
  const common: CSSProperties = {
    ...base,
    width,
    height,
    borderRadius: o.radius,
    overflow: 'hidden',
  }

  if (o.mode === 'solid') {
    return <div data-overlay={o.id} style={{ ...common, backgroundColor: o.color }} />
  }

  if (o.mode === 'blur') {
    const filter = `blur(${blur}px)`
    return (
      <div
        data-overlay={o.id}
        style={{
          ...common,
          backdropFilter: filter,
          WebkitBackdropFilter: filter,
          backgroundColor: hexToRgba(o.color, 0.16),
          boxShadow: `inset 0 0 0 1px ${hexToRgba(o.color, 0.22)}`,
        }}
      />
    )
  }

  const cell = redactPixelCellPx(o.intensity, stage.width)
  const tile = cell * 4
  const patternId = `redact-mosaic-${o.id}`
  const backdrop = `blur(${Math.max(4, blur)}px)`

  return (
    <div
      data-overlay={o.id}
      style={{
        ...common,
        backdropFilter: backdrop,
        WebkitBackdropFilter: backdrop,
      }}
    >
      <svg
        aria-hidden="true"
        width="100%"
        height="100%"
        style={{ display: 'block', width: '100%', height: '100%' }}
      >
        <defs>
          <pattern id={patternId} width={tile} height={tile} patternUnits="userSpaceOnUse">
            {MOSAIC_CELLS.map((c) => (
              <rect
                key={`${c.col}-${c.row}`}
                x={c.col * cell}
                y={c.row * cell}
                width={cell}
                height={cell}
                fill={mixHex(o.color, '#ffffff', c.light)}
                fillOpacity={c.opacity}
              />
            ))}
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>
    </div>
  )
}

function ArrowView({
  overlay: o,
  stage,
  base,
  width,
  height,
}: {
  overlay: ArrowOverlay
  stage: { width: number; height: number }
  base: CSSProperties
  width: number
  height: number
}) {
  const strokePx = strokeWidthPx(o.strokeWidth, stage.width)
  const w = Math.max(4, width)
  const h = Math.max(4, height)
  const { shaft, endHead, startHead } = arrowGeometry(w, h, strokePx, o.curve, o.head)

  return (
    <div data-overlay={o.id} style={{ ...base, width, height }}>
      <svg
        aria-hidden="true"
        width={w}
        height={h}
        viewBox={`0 0 ${w} ${h}`}
        style={{ display: 'block', width: '100%', height: '100%', overflow: 'visible' }}
      >
        <path
          d={shaft}
          fill="none"
          stroke={o.color}
          strokeWidth={strokePx}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {endHead && (
          <path
            d={endHead}
            fill="none"
            stroke={o.color}
            strokeWidth={strokePx}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {startHead && (
          <path
            d={startHead}
            fill="none"
            stroke={o.color}
            strokeWidth={strokePx}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
    </div>
  )
}

function CalloutView({
  overlay: o,
  stage,
  base,
  width,
  height,
}: {
  overlay: CalloutOverlay
  stage: { width: number; height: number }
  base: CSSProperties
  width: number
  height: number
}) {
  const strokePx = strokeWidthPx(o.strokeWidth, stage.width)
  const w = Math.max(4, width)
  const h = Math.max(4, height)
  const fillCss = o.fillOpacity > 0 ? hexToRgba(o.fill, o.fillOpacity / 100) : 'none'
  const innerW = Math.max(1, w - strokePx)
  const innerH = Math.max(1, h - strokePx)
  const rx = Math.min(o.radius, innerW / 2, innerH / 2)

  return (
    <div data-overlay={o.id} style={{ ...base, width, height }}>
      <svg
        aria-hidden="true"
        width={w}
        height={h}
        viewBox={`0 0 ${w} ${h}`}
        style={{ display: 'block', width: '100%', height: '100%' }}
      >
        {o.shape === 'ellipse' ? (
          <ellipse
            cx={w / 2}
            cy={h / 2}
            rx={innerW / 2}
            ry={innerH / 2}
            fill={fillCss}
            stroke={o.color}
            strokeWidth={strokePx}
          />
        ) : (
          <rect
            x={strokePx / 2}
            y={strokePx / 2}
            width={innerW}
            height={innerH}
            rx={rx}
            ry={rx}
            fill={fillCss}
            stroke={o.color}
            strokeWidth={strokePx}
          />
        )}
      </svg>
    </div>
  )
}

function StepView({
  overlay: o,
  base,
  width,
  fontSize,
}: {
  overlay: StepOverlay
  base: CSSProperties
  width: number
  fontSize: number
}) {
  const ring = Math.max(2, Math.round(width * 0.06))
  return (
    <div
      data-overlay={o.id}
      style={{
        ...base,
        width,
        height: width,
        borderRadius: '50%',
        backgroundColor: o.fill,
        color: o.color,
        fontFamily: fontFamily('hanken-grotesk'),
        fontSize,
        fontWeight: 800,
        fontVariantNumeric: 'tabular-nums',
        lineHeight: 1,
        display: 'grid',
        placeItems: 'center',
        userSelect: 'none',
        boxShadow: `0 0 0 ${ring}px rgba(255, 255, 255, 0.9), 0 ${Math.round(width * 0.1)}px ${Math.round(width * 0.28)}px rgba(0, 0, 0, 0.28)`,
      }}
    >
      {o.step}
    </div>
  )
}

function HighlightView({
  overlay: o,
  base,
  width,
  height,
}: {
  overlay: HighlightOverlay
  base: CSSProperties
  width: number
  height: number
}) {
  return (
    <div
      data-overlay={o.id}
      style={{
        ...base,
        width,
        height,
        borderRadius: o.radius,
        backgroundColor: o.color,
      }}
    />
  )
}

/** One overlay inside the exported stage; while edited, its text becomes editable in place. */
function OverlayView({
  overlay: o,
  stage,
  editing,
  dragOffset,
  onCommit,
  onCancel,
}: {
  overlay: Overlay
  stage: { width: number; height: number }
  editing: boolean
  dragOffset?: { dx: number; dy: number }
  onCommit: (text: string) => void
  onCancel: () => void
}) {
  const px = overlayPx(o, stage)
  const transform = [
    dragOffset && (dragOffset.dx || dragOffset.dy) ? `translate(${dragOffset.dx}px, ${dragOffset.dy}px)` : '',
    o.rotation ? `rotate(${o.rotation}deg)` : '',
  ]
    .filter(Boolean)
    .join(' ')
  const base: CSSProperties = {
    position: 'absolute',
    left: px.left,
    top: px.top,
    opacity: o.opacity / 100,
    transform: transform || undefined,
  }
  if (o.kind === 'logo') {
    const style = { ...base, width: px.width, height: px.height }
    // A logo whose image was lost keeps its place without a broken-image icon.
    return o.src ? <img data-overlay={o.id} src={o.src} alt="" style={style} /> : <div data-overlay={o.id} style={style} />
  }
  if (o.kind === 'redact') {
    return <RedactView overlay={o} stage={stage} base={base} width={px.width} height={px.height!} />
  }
  if (o.kind === 'arrow') {
    return <ArrowView overlay={o} stage={stage} base={base} width={px.width} height={px.height!} />
  }
  if (o.kind === 'callout') {
    return <CalloutView overlay={o} stage={stage} base={base} width={px.width} height={px.height!} />
  }
  if (o.kind === 'step') {
    return <StepView overlay={o} base={base} width={px.width} fontSize={px.fontSize!} />
  }
  if (o.kind === 'highlight') {
    return <HighlightView overlay={o} base={base} width={px.width} height={px.height!} />
  }
  const box: CSSProperties =
    o.kind === 'text'
      ? { width: px.width }
      : {
          width: 'max-content',
          maxWidth: px.width,
          background: o.fill,
          borderRadius: `${o.radius}em`,
          padding: `${o.padY}em ${o.padX}em`,
          border: o.border ? `${o.border}em solid ${o.color}` : undefined,
        }
  return (
    // An empty text keeps one line of height so it can still be selected.
    <div data-overlay={o.id} style={{ ...base, ...textCss(o, px.fontSize), ...box, minHeight: `${o.lineHeight}em` }}>
      {editing ? <EditableText text={o.text} onCommit={onCommit} onCancel={onCancel} /> : o.text}
    </div>
  )
}

/** Plain-text editing in place: commits on blur (a click outside), Escape restores the text. */
function EditableText({ text, onCommit, onCancel }: { text: string; onCommit: (text: string) => void; onCancel: () => void }) {
  const ref = useRef<HTMLSpanElement>(null)
  // Runs once on mount; React renders no children here, so typing never fights reconciliation.
  useLayoutEffect(() => {
    const el = ref.current!
    el.textContent = text
    el.focus()
    const range = document.createRange()
    range.selectNodeContents(el)
    getSelection()?.removeAllRanges()
    getSelection()?.addRange(range)
  }, [])
  return (
    <span
      ref={ref}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      // Raw text while editing: innerText of uppercase-styled text would save it uppercased.
      style={{ textTransform: 'none', pointerEvents: 'auto', outline: 'none' }}
      // Chrome reports a trailing line break for the caret placeholder of a last empty line.
      onBlur={(e) => onCommit(e.currentTarget.innerText.replace(/\n$/, ''))}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape') {
          e.preventDefault()
          onCancel()
        }
      }}
    />
  )
}

/**
 * Editor-only hit boxes, selection outlines, and magnetic snap guides drawn over the stage in mat pixels.
 * It is a sibling of the exported node, so exports and thumbnails never include it.
 */
function SelectionLayer({
  items,
  fit,
  stage,
  guides,
  onDragChange,
}: {
  items: SelectionItem[]
  fit: number
  stage: { width: number; height: number }
  guides: SnapGuide[]
  onDragChange: (preview: { id: string; dx: number; dy: number } | null, guides: SnapGuide[]) => void
}) {
  return (
    <div className="selection-layer">
      {guides.map((g, i) =>
        g.orientation === 'v' ? (
          <div
            key={`v-${i}-${g.pos}`}
            className="snap-guide snap-guide-v"
            aria-hidden="true"
            style={{
              left: g.pos * fit,
              top: g.start * fit,
              height: Math.max(0, (g.end - g.start) * fit),
            }}
          />
        ) : (
          <div
            key={`h-${i}-${g.pos}`}
            className="snap-guide snap-guide-h"
            aria-hidden="true"
            style={{
              top: g.pos * fit,
              left: g.start * fit,
              width: Math.max(0, (g.end - g.start) * fit),
            }}
          />
        ),
      )}
      {items.map((item) => (
        <SelectionBox
          key={item.id}
          item={item}
          fit={fit}
          stage={stage}
          siblings={items.filter((other) => other.id !== item.id).map((other) => other.rect)}
          onDragChange={onDragChange}
        />
      ))}
    </div>
  )
}

function SelectionBox({
  item,
  fit,
  stage,
  siblings,
  onDragChange,
}: {
  item: SelectionItem
  fit: number
  stage: { width: number; height: number }
  siblings: Rect[]
  onDragChange: (preview: { id: string; dx: number; dy: number } | null, guides: SnapGuide[]) => void
}) {
  const drag = useRef<{ x: number; y: number; startRect: Rect } | null>(null)
  const orbit = useRef<{ x: number; y: number; az: number; el: number } | null>(null)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const resize = useRef<{ x: number; y: number } | null>(null)
  const [grow, setGrow] = useState({ x: 0, y: 0, shift: false })
  const { rect } = item

  const toLocal = (dx: number, dy: number) => {
    if (!item.rotation) return { x: dx, y: dy }
    const rad = (item.rotation * Math.PI) / 180
    const cos = Math.cos(rad)
    const sin = Math.sin(rad)
    return { x: dx * cos + dy * sin, y: -dx * sin + dy * cos }
  }

  const endResize = (e: ReactPointerEvent) => {
    if (!resize.current) return
    const local = toLocal(e.clientX - resize.current.x, e.clientY - resize.current.y)
    const dw = local.x / fit
    const dh = local.y / fit
    resize.current = null
    setGrow({ x: 0, y: 0, shift: false })
    if (dw || dh) item.onResize?.(dw, dh, e.shiftKey)
  }
  const transform = [
    offset.x || offset.y ? `translate(${offset.x}px, ${offset.y}px)` : '',
    item.rotation ? `rotate(${item.rotation}deg)` : '',
  ].join(' ')

  const resolveSnap = (e: ReactPointerEvent) => {
    const d = drag.current!
    const rawDx = (e.clientX - d.x) / fit
    const rawDy = (e.clientY - d.y) / fit
    if (e.altKey) return { dx: rawDx, dy: rawDy, guides: [] as SnapGuide[] }
    return computeSnap(d.startRect, rawDx, rawDy, stage, siblings)
  }

  const end = (e: ReactPointerEvent) => {
    if (orbit.current) {
      orbit.current = null
      return
    }
    if (!drag.current) return
    const snapped = resolveSnap(e)
    drag.current = null
    setOffset({ x: 0, y: 0 })
    onDragChange(null, [])
    if (snapped.dx || snapped.dy) item.onMove(snapped.dx, snapped.dy)
  }

  const cancel = () => {
    orbit.current = null
    if (!drag.current) return
    drag.current = null
    setOffset({ x: 0, y: 0 })
    onDragChange(null, [])
  }

  const baseW = rect.width * fit
  const baseH = rect.height * fit
  const freePreview = Boolean(item.freeResize && !grow.shift)
  const previewW = freePreview ? Math.max(12, baseW + grow.x) : Math.max(12, baseW + grow.x)
  const previewH = freePreview
    ? Math.max(12, baseH + grow.y)
    : Math.max(12, baseH * (1 + grow.x / Math.max(1, baseW)))

  return (
    <button
      type="button"
      aria-label={item.label}
      aria-pressed={item.selected}
      className={`selection-box${item.selected ? ' on' : ''}`}
      style={{
        left: rect.x * fit,
        top: rect.y * fit,
        width: previewW,
        height: previewH,
        transform: transform.trim() || undefined,
      }}
      onDoubleClick={item.onEdit}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        item.onSelect()
        if (e.shiftKey && item.orbit) {
          orbit.current = { x: e.clientX, y: e.clientY, az: item.orbit.azimuth, el: item.orbit.elevation }
        } else {
          drag.current = { x: e.clientX, y: e.clientY, startRect: rect }
        }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        if (orbit.current && item.orbit) {
          const dx = e.clientX - orbit.current.x
          const dy = e.clientY - orbit.current.y
          const az = Math.max(-180, Math.min(180, Math.round(orbit.current.az - dx * 0.45)))
          const el = Math.max(-45, Math.min(85, Math.round(orbit.current.el + dy * 0.35)))
          item.orbit.onChange(az, el)
          return
        }
        if (!drag.current) return
        const snapped = resolveSnap(e)
        setOffset({ x: snapped.dx * fit, y: snapped.dy * fit })
        onDragChange({ id: item.id, dx: snapped.dx, dy: snapped.dy }, snapped.guides)
      }}
      onPointerUp={end}
      onPointerCancel={cancel}
    >
      {item.placeholder && <span className="selection-placeholder">{item.placeholder}</span>}
      {item.selected && item.onResize && (
        <span
          className="resize-handle"
          aria-hidden="true"
          onPointerDown={(e) => {
            if (e.button !== 0) return
            e.stopPropagation()
            resize.current = { x: e.clientX, y: e.clientY }
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (!resize.current) return
            const local = toLocal(e.clientX - resize.current.x, e.clientY - resize.current.y)
            setGrow({ x: local.x, y: local.y, shift: e.shiftKey })
          }}
          onPointerUp={endResize}
          onPointerCancel={endResize}
        />
      )}
    </button>
  )
}
