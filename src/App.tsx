import {
  ArrowDown01Icon,
  BubbleChatIcon,
  Copy01Icon,
  DashboardSquare01Icon,
  Download04Icon,
  FileAddIcon,
  Folder01Icon,
  Layers01Icon,
  PaintBoardIcon,
  PlayIcon,
  Redo02Icon,
  Undo02Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import type { LibraryTab } from './components/Library'
import { Sidebar } from './components/Sidebar'
import { Stage } from './components/Stage'
import { effectiveDuration } from './domain/animation'
import { canvasSize, frameSize, ratioDisplayLabel } from './domain/scene'
import { startAutosave } from './services/autosave'
import { readChatOpen, storeChatOpen } from './services/chatProviders'
import {
  MAX_SCREENS,
  hasUnsavedDesign,
  hasVideoMedia,
  isSupportedScreenFile,
  isVideoFormat,
  selectedScreenId,
  trimmedVideoDurations,
  useEditor,
  type ExportFormat,
} from './state/editorStore'

const BatchExportModal = lazy(() => import('./components/BatchExportModal').then((m) => ({ default: m.BatchExportModal })))
const ChatPanel = lazy(() => import('./components/ChatPanel').then((m) => ({ default: m.ChatPanel })))
const Library = lazy(() => import('./components/Library').then((m) => ({ default: m.Library })))

const EXPORT_SCALES = [1, 2, 3] as const

const confirmDiscard = () =>
  !hasUnsavedDesign(useEditor.getState()) ||
  window.confirm('Discard the current design? Unsaved changes will be lost.')

const FORMATS: { id: ExportFormat; label: string }[] = [
  { id: 'png', label: 'PNG' },
  { id: 'jpeg', label: 'JPEG' },
  { id: 'webp', label: 'WebP' },
  { id: 'mp4', label: 'MP4' },
  { id: 'webm', label: 'WebM' },
  { id: 'gif', label: 'GIF' },
]

/** Typing into a field or the text being edited on the stage must not trigger stage shortcuts or paste. */
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || !!target.closest('input, textarea, select'))

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

export function App() {
  const {
    media,
    screens,
    exportFormat,
    exportScale,
    project,
    animation,
    playhead,
    ratio,
    panels,
    locales,
    notice,
    editing,
    canUndo,
    canRedo,
    addScreens,
    undo,
    redo,
    set,
    newProject,
  } = useEditor()
  const [busy, setBusy] = useState(false)
  const animated = animation.preset !== 'none'
  const hasVideo = hasVideoMedia(media)
  const canVideoExport = animated || hasVideo
  const exportDuration = effectiveDuration(animation, trimmedVideoDurations(screens, media))
  const video = isVideoFormat(exportFormat)
  const [library, setLibrary] = useState<LibraryTab | null>(null)
  const [batchOpen, setBatchOpen] = useState(false)
  const [chatOpen, setChatOpen] = useState(readChatOpen)
  const [chatMounted, setChatMounted] = useState(readChatOpen)
  const [dragging, setDragging] = useState(false)

  const setChat = (next: boolean) => {
    if (next) setChatMounted(true)
    setChatOpen(next)
    storeChatOpen(next)
  }
  const stageRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState('')
  // While text is edited in place, its caret and focus must never reach an export.
  const locked = busy || playhead !== null || editing !== null

  useEffect(() => {
    let clearTimer: ReturnType<typeof setTimeout> | undefined
    const stop = startAutosave({
      onRestored: () => {
        setStatus('Draft restored')
        clearTimer = setTimeout(() => setStatus((cur) => (cur === 'Draft restored' ? '' : cur)), 3000)
      },
    })
    return () => {
      clearTimeout(clearTimer)
      stop()
    }
  }, [])

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      // Pasting into a text field (project name, watermark) must not add a screen.
      if (isTyping(e.target)) return
      const file = [...(e.clipboardData?.files ?? [])].find(isSupportedScreenFile)
      if (!file) return
      const { screens, selection, replaceScreenMedia } = useEditor.getState()
      const selected = selectedScreenId(selection)
      // With every slot used, a paste replaces the selected screen instead of being refused.
      if (screens.length >= MAX_SCREENS && selected && media[selected]) replaceScreenMedia(selected, file)
      else addScreens([file])
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [addScreens, media])

  // Global history shortcuts (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl+Y) and shortcuts for the selected screen or overlay.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || document.querySelector('[role="dialog"]')) return
      const st = useEditor.getState()
      if (st.editing) return
      const mod = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()
      if (mod && !e.altKey) {
        if (key === 'z' && !e.shiftKey) {
          e.preventDefault()
          st.undo()
          return
        }
        if ((key === 'z' && e.shiftKey) || (e.ctrlKey && !e.metaKey && !e.shiftKey && key === 'y')) {
          e.preventDefault()
          st.redo()
          return
        }
      }
      const step = e.shiftKey ? 5 : 0.5
      const nudge: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      }
      if (st.selection?.kind === 'screen') {
        const screen = st.screens.find((sc) => sc.id === st.selection!.id)
        if (!screen) return
        if (e.key === 'Delete' || e.key === 'Backspace') {
          if (st.screens.length === 1 && !st.media[screen.id]) return
          st.removeScreen(screen.id)
        } else if (nudge[e.key]) {
          st.setScreen(screen.id, { dx: screen.dx + nudge[e.key][0], dy: screen.dy + nudge[e.key][1] })
        } else {
          return
        }
        e.preventDefault()
        return
      }
      const overlay = st.selection?.kind === 'overlay' && st.overlays.find((o) => o.id === st.selection!.id)
      if (!overlay) return
      if (e.key === 'Delete' || e.key === 'Backspace') st.removeOverlay(overlay.id)
      else if (nudge[e.key]) st.setOverlay(overlay.id, { x: overlay.x + nudge[e.key][0], y: overlay.y + nudge[e.key][1] })
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') st.duplicateOverlay(overlay.id)
      // Enter on a sidebar button clicks it; only Enter on the stage starts editing.
      else if (e.key === 'Enter' && !(e.target as HTMLElement).closest?.('button:not(.selection-box)'))
        st.startEditing(overlay.id)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const run = async (label: string, job: (node: HTMLElement) => Promise<void>) => {
    if (!stageRef.current) return
    setStatus(`${label}…`)
    setBusy(true)
    try {
      await job(stageRef.current)
      setStatus(`${label} done`)
    } catch (err) {
      setStatus(`${label} failed: ${(err as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  const exportCurrent = async (node: HTMLElement) => {
    if (!isVideoFormat(exportFormat)) {
      const { downloadImage, exportImageSet, isImageSet } = await import('./export/exportImage')
      if (!isImageSet({ panels, locales })) return downloadImage(node, exportFormat, exportScale, project?.name)
      await exportImageSet(node, exportFormat, exportScale, project?.name)
      return
    }
    // The video encoders are large; load them only when a video is exported.
    const { exportVideo } = await import('./export/exportVideo')
    await exportVideo(
      node,
      exportFormat,
      exportDuration,
      (done, total) => setStatus(`Rendering frame ${done}/${total}…`),
      project?.name,
    )
  }

  const preview = () => {
    const start = performance.now()
    const dur = exportDuration
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / (dur * 1000))
      set({ playhead: t })
      if (t < 1) requestAnimationFrame(tick)
      else setTimeout(() => set({ playhead: null }), 500)
    }
    requestAnimationFrame(tick)
  }

  // The wall label states what Export will produce; GIFs are downscaled by the encoder, so they show no size.
  const { width, height } = video ? canvasSize(ratio, panels) : frameSize(ratio)
  const scale = video ? 1 : exportScale
  const label = [
    exportFormat === 'gif' ? null : `${width * scale} × ${height * scale}`,
    ratioDisplayLabel(ratio),
    // Image exports slice the panoramic canvas into one file per panel (and per locale), packed as a ZIP.
    !video && panels > 1 ? `${panels} panels` : null,
    !video && locales.length ? `${locales.length + 1} languages` : null,
    video ? `${exportFormat.toUpperCase()} · ${exportDuration}s` : `${exportFormat.toUpperCase()} · ${exportScale}x`,
  ].filter(Boolean)

  return (
    <div
      className={`app${dragging ? ' dragging' : ''}${chatOpen ? ' chat-open' : ''}`}
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={(e) => e.relatedTarget === null && setDragging(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        addScreens([...e.dataTransfer.files])
      }}
    >
      <header className="topbar">
        <div className="brand-wrap">
          <a className="brand" href="/">
            <img className="brand-icon" src="/favicon.svg" alt="" width={40} height={40} />
            Monkups
          </a>
          {project && <span className="project">{project.name}</span>}
        </div>
        <nav className="topnav" aria-label="Editor tools">
          <button className="ghost" onClick={() => confirmDiscard() && newProject()}>
            <HugeiconsIcon icon={FileAddIcon} size={18} aria-hidden="true" />
            New
          </button>
          <button className="ghost" onClick={() => setLibrary('templates')}>
            <HugeiconsIcon icon={DashboardSquare01Icon} size={18} aria-hidden="true" />
            Templates
          </button>
          <button className="ghost" onClick={() => setLibrary('brand-kits')}>
            <HugeiconsIcon icon={PaintBoardIcon} size={18} aria-hidden="true" />
            Brand Kits
          </button>
          <button className="ghost" onClick={() => setLibrary('projects')}>
            <HugeiconsIcon icon={Folder01Icon} size={18} aria-hidden="true" />
            Projects
          </button>
          <button
            type="button"
            className="ghost chat-toggle"
            aria-expanded={chatOpen}
            aria-pressed={chatOpen}
            aria-controls="chat-panel"
            onClick={() => setChat(!chatOpen)}
          >
            <HugeiconsIcon icon={BubbleChatIcon} size={18} aria-hidden="true" />
            AI Assistant
          </button>
          <span className="topnav-sep" aria-hidden="true" />
          <div className="history-actions" role="group" aria-label="History">
            <button
              type="button"
              className="icon"
              aria-label="Undo"
              title={isMac ? 'Undo (⌘Z)' : 'Undo (Ctrl+Z)'}
              disabled={!canUndo}
              onClick={undo}
            >
              <HugeiconsIcon icon={Undo02Icon} size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon"
              aria-label="Redo"
              title={isMac ? 'Redo (⇧⌘Z)' : 'Redo (Ctrl+Shift+Z)'}
              disabled={!canRedo}
              onClick={redo}
            >
              <HugeiconsIcon icon={Redo02Icon} size={18} aria-hidden="true" />
            </button>
          </div>
        </nav>
        <div className="export" role="group" aria-label="Export">
          {canVideoExport && (
            <button disabled={busy || playhead !== null || editing !== null} onClick={preview}>
              <HugeiconsIcon icon={PlayIcon} size={16} aria-hidden="true" />
              Preview
            </button>
          )}
          <button
            // A panoramic set is several images; the clipboard holds one, so Copy waits for a single panel.
            disabled={locked || panels > 1}
            title={panels > 1 ? 'Copy works with a single panel; Export saves every panel as a ZIP' : undefined}
            onClick={() => run('Copy', async (n) => (await import('./export/exportImage')).copyImage(n, exportScale))}
          >
            <HugeiconsIcon icon={Copy01Icon} size={16} aria-hidden="true" />
            Copy
          </button>
          <button disabled={locked} onClick={() => setBatchOpen(true)}>
            <HugeiconsIcon icon={Layers01Icon} size={16} aria-hidden="true" />
            Batch
          </button>
          {/* Format and scale live in this popover; it opens under the Export button and closes on Esc or outside click. */}
          <button className="primary export-toggle" disabled={locked} popoverTarget="export-menu">
            <HugeiconsIcon icon={Download04Icon} size={16} aria-hidden="true" />
            Export
            <HugeiconsIcon icon={ArrowDown01Icon} size={14} aria-hidden="true" />
          </button>
          <div id="export-menu" className="export-menu" popover="auto" role="group" aria-label="Export options">
            <span className="export-menu-label">Format</span>
            <div className="seg" role="group" aria-label="Format">
              {FORMATS.map((f) => {
                const needsMotion = isVideoFormat(f.id) && !canVideoExport
                return (
                  <button
                    key={f.id}
                    aria-pressed={exportFormat === f.id}
                    disabled={needsMotion}
                    title={needsMotion ? 'Add a video or pick an animation in Extras to export video' : undefined}
                    onClick={() => set({ exportFormat: f.id })}
                  >
                    {f.label}
                  </button>
                )
              })}
            </div>
            <span className="export-menu-label">Scale</span>
            <div className="seg" role="group" aria-label="Scale">
              {EXPORT_SCALES.map((n) => (
                <button
                  key={n}
                  aria-pressed={!video && exportScale === n}
                  disabled={video}
                  title={`${width * n} × ${height * n}`}
                  onClick={() => set({ exportScale: n })}
                >
                  {n}x
                </button>
              ))}
            </div>
            <button
              className="primary"
              disabled={locked}
              popoverTarget="export-menu"
              popoverTargetAction="hide"
              // run() disables this button mid-click, which cancels popoverTargetAction, so hide it explicitly.
              onClick={() => {
                document.getElementById('export-menu')?.hidePopover()
                void run('Export', exportCurrent)
              }}
            >
              <HugeiconsIcon icon={Download04Icon} size={16} aria-hidden="true" />
              Export {exportFormat.toUpperCase()}
              {video ? '' : ` · ${exportScale}x`}
            </button>
          </div>
        </div>
      </header>
      {chatMounted && (
        <Suspense fallback={null}>
          <ChatPanel open={chatOpen} onCollapse={() => setChat(false)} />
        </Suspense>
      )}
      <main className="wall">
        <h1 className="sr-only">Monkups Device Mockup Editor</h1>
        <Stage ref={stageRef} />
        <p className="wall-label" aria-live="polite">
          {label.map((part) => (
            <span key={part}>{part}</span>
          ))}
          {status && <span className="status">{status}</span>}
          {notice && <span className="status notice">{notice}</span>}
        </p>
      </main>
      <Sidebar />
      {library && (
        <Suspense fallback={null}>
          <Library tab={library} stageRef={stageRef} onClose={() => setLibrary(null)} />
        </Suspense>
      )}
      {batchOpen && (
        <Suspense fallback={null}>
          <BatchExportModal
            stageRef={stageRef}
            onClose={() => setBatchOpen(false)}
            onComplete={(summary) => setStatus(summary)}
          />
        </Suspense>
      )}
    </div>
  )
}
