import { Cancel01Icon, Download04Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useEffect, useId, useMemo, useRef, useState, type RefObject } from 'react'
import {
  BATCH_PACKS,
  RATIOS,
  RATIO_GROUPS,
  frameSize,
  getRatio,
  ratioDisplayLabel,
  type BatchPack,
  type RatioId,
} from '../domain/scene'
import { EXPORT_SCALES, exportBatchImages, type ExportScale, type ImageFormat } from '../export/exportImage'
import { isVideoFormat, useEditor } from '../state/editorStore'
import { PACK_ICONS } from './destinationIcons'
import { PlatformTile } from './Previews'

type Props = {
  stageRef: RefObject<HTMLDivElement | null>
  onClose: () => void
  onComplete?: (summary: string) => void
}

const IMAGE_FORMATS: { id: ImageFormat; label: string }[] = [
  { id: 'png', label: 'PNG' },
  { id: 'jpeg', label: 'JPEG' },
  { id: 'webp', label: 'WebP' },
]

function setsEqual(a: ReadonlySet<RatioId>, b: readonly RatioId[]): boolean {
  return a.size === b.length && b.every((id) => a.has(id))
}

export function BatchExportModal({ stageRef, onClose, onComplete }: Props) {
  const { ratio: currentRatio, exportFormat, exportScale, project } = useEditor()
  const titleId = useId()
  const closeRef = useRef<HTMLButtonElement>(null)

  const [selected, setSelected] = useState<Set<RatioId>>(() => {
    const initialPack = getRatio(currentRatio).group === 'store' ? 'app-store-pack' : 'launch-pack'
    const pack = BATCH_PACKS.find((p) => p.id === initialPack) ?? BATCH_PACKS[0]
    return new Set<RatioId>(pack.ratios)
  })
  const [format, setFormat] = useState<ImageFormat>(() => (isVideoFormat(exportFormat) ? 'png' : exportFormat))
  const [scale, setScale] = useState<ExportScale>(exportScale)
  const [exporting, setExporting] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number; ratioId: RatioId } | null>(null)
  const [error, setError] = useState('')

  // Return focus to the invoking button on unmount and place initial focus inside the dialog.
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    closeRef.current?.focus()
    return () => {
      previous?.focus()
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !exporting) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [exporting, onClose])

  const orderedSelection = useMemo(
    () => RATIOS.filter((r) => selected.has(r.id)).map((r) => r.id),
    [selected],
  )

  const toggleRatio = (id: RatioId) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const applyPack = (pack: BatchPack) => {
    setSelected(new Set<RatioId>(pack.ratios))
  }

  const handleExport = async () => {
    if (!stageRef.current || !orderedSelection.length || exporting) return
    setError('')
    setExporting(true)
    setProgress({ done: 0, total: orderedSelection.length, ratioId: orderedSelection[0] })
    try {
      const result = await exportBatchImages(
        stageRef.current,
        orderedSelection,
        format,
        scale,
        (done, total, ratioId) => setProgress({ done, total, ratioId }),
        project?.name,
      )
      onComplete?.(
        result.count === 1
          ? `Exported ${result.filename}`
          : `Batch exported ${result.count} files (${result.filename})`,
      )
      onClose()
    } catch (err) {
      setError(`Batch export failed: ${(err as Error).message}`)
    } finally {
      setExporting(false)
    }
  }

  const count = orderedSelection.length
  const pct = progress && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0

  return (
    <div className="modal-backdrop" onClick={() => !exporting && onClose()}>
      <div
        className="modal batch-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="modal-head">
          <div className="batch-title">
            <h1 id={titleId}>Batch export</h1>
            <p className="hint">Render this scene across multiple ratios and destination sizes in one go.</p>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="icon"
            aria-label="Close"
            disabled={exporting}
            onClick={onClose}
          >
            <HugeiconsIcon icon={Cancel01Icon} size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="batch-toolbar">
          <div className="batch-packs" role="group" aria-label="Quick-select packs">
            {BATCH_PACKS.map((pack) => (
              <button
                key={pack.id}
                type="button"
                aria-pressed={setsEqual(selected, pack.ratios)}
                title={pack.description}
                disabled={exporting}
                onClick={() => applyPack(pack)}
              >
                <HugeiconsIcon icon={PACK_ICONS[pack.id]} size={16} aria-hidden="true" />
                {pack.label}
                <span className="batch-pack-count">{pack.ratios.length}</span>
              </button>
            ))}
            <button
              type="button"
              className="ghost"
              disabled={exporting || count === RATIOS.length}
              onClick={() => setSelected(new Set(RATIOS.map((r) => r.id)))}
            >
              All
            </button>
            <button
              type="button"
              className="ghost"
              disabled={exporting || count === 0}
              onClick={() => setSelected(new Set())}
            >
              Clear
            </button>
          </div>

          <div className="batch-options">
            <div className="seg" role="group" aria-label="Export format">
              {IMAGE_FORMATS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={format === f.id}
                  disabled={exporting}
                  onClick={() => setFormat(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="seg" role="group" aria-label="Export scale">
              {EXPORT_SCALES.map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={scale === n}
                  disabled={exporting}
                  onClick={() => setScale(n)}
                >
                  {n}x
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="batch-groups">
          {RATIO_GROUPS.map((group) => {
            const items = RATIOS.filter((r) => r.group === group.id)
            return (
              <section key={group.id} className="batch-group">
                <h2 className="library-section-title">{group.label}</h2>
                <div className="batch-grid">
                  {items.map((r) => {
                    const { width, height } = frameSize(r.id)
                    const outW = width * scale
                    const outH = height * scale
                    const checked = selected.has(r.id)
                    return (
                      <label key={r.id} className={`batch-item${checked ? ' on' : ''}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={exporting}
                          onChange={() => toggleRatio(r.id)}
                        />
                        <PlatformTile ratio={r.id} />
                        <span className="batch-item-meta">
                          <span className="batch-item-name">
                            {r.label}
                            {r.id === currentRatio && <span className="batch-current">Current</span>}
                          </span>
                          <span className="batch-item-sub">
                            <span className="batch-item-size">
                              {outW}×{outH}
                            </span>
                            {r.usage && <span className="batch-item-usage"> · {r.usage}</span>}
                          </span>
                        </span>
                      </label>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </div>

        {(exporting || error) && (
          <div className="batch-status" aria-live="polite">
            {exporting && progress && (
              <>
                <div className="batch-progress-head">
                  <span>
                    Rendering {ratioDisplayLabel(progress.ratioId)} ({progress.done}/{progress.total})…
                  </span>
                  <span>{pct}%</span>
                </div>
                <div className="batch-progress-track" role="progressbar" aria-valuenow={progress.done} aria-valuemin={0} aria-valuemax={progress.total}>
                  <div className="batch-progress-fill" style={{ width: `${pct}%` }} />
                </div>
              </>
            )}
            {error && <p className="batch-error">{error}</p>}
          </div>
        )}

        <footer className="batch-footer">
          <span className="hint">
            {count === 0
              ? 'Select at least one destination size.'
              : count === 1
                ? `1 ${format.toUpperCase()} file at ${scale}x`
                : `${count} ${format.toUpperCase()} files at ${scale}x · packed as .zip`}
          </span>
          <div className="batch-footer-actions">
            <button type="button" disabled={exporting} onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="primary"
              disabled={exporting || count === 0}
              onClick={handleExport}
            >
              <HugeiconsIcon icon={Download04Icon} size={16} aria-hidden="true" />
              {exporting && progress
                ? `Exporting ${progress.done}/${progress.total}…`
                : count === 1
                  ? 'Export 1 file'
                  : `Export ${count} files (.zip)`}
            </button>
          </div>
        </footer>
      </div>
    </div>
  )
}
