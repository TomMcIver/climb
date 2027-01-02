import { useMemo, useState, type MouseEvent } from 'react'
import { BODY_GUIDES, BODY_SITES } from '../data/body'
import { measureSection, type BodyScan, type Silhouette } from '../lib/body'
import type { Point } from '../lib/geometry'
import type { BodyRecord, BodyRegion, BodySite } from '../types'

type Views = Partial<Record<'front' | 'side', Point>>

function Outline({ name, view, mark, onMark }: {
  name: string
  view: Silhouette
  mark?: Point
  onMark: (point: Point) => void
}) {
  const { width, height, rows } = view
  const path = useMemo(() => rows.map((row, y) =>
    row.map(({ left, right }) => `M${left} ${y + 0.5}H${right}`).join(''),
  ).join(''), [rows])
  const line = mark && rows[mark.y]?.find((s) => mark.x >= s.left && mark.x < s.right)

  function select(event: MouseEvent<HTMLButtonElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = Math.floor((event.clientX - rect.left) * width / rect.width)
    const y = Math.floor((event.clientY - rect.top) * height / rect.height)
    onMark(event.detail ? { x, y } : { x: Math.floor(width / 2), y: Math.floor(height / 2) })
  }

  return (
    <div className="body-view">
      <strong>{name}</strong>
      <button type="button" className="silhouette" onClick={select} aria-label={`Mark ${name.toLowerCase()} view`}>
        <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          <path d={path} stroke="#a7aaa9" strokeWidth={1.15} fill="none" />
          {mark && (
            <>
              <path d={`M0 ${mark.y}H${width}`} stroke="#ff8a3d" strokeDasharray="3 3" />
              {line && <path d={`M${line.left} ${mark.y}H${line.right}`} stroke="#ff6a1a" strokeWidth={3} />}
              <circle cx={mark.x} cy={mark.y} r={3.5} stroke="#07070a" fill="white" />
            </>
          )}
        </svg>
      </button>
      {mark && <div className="nudge">
        {([['↑', 'up', -1], ['↓', 'down', 1]] as const).map(([icon, direction, change]) =>
          <button key={direction} className="ghost-chip" aria-label={`Move ${name} ${direction}`}
            onClick={() => onMark({ ...mark, y: Math.max(0, Math.min(height - 1, mark.y + change)) })}>
            {icon}
          </button>,
        )}
      </div>}
    </div>
  )
}

export function BodyScanReview({ scan, region, onAccept, onRetry }: {
  scan: BodyScan
  region: BodyRegion
  onAccept: (values: BodyRecord['girthsCm']) => void
  onRetry: () => void
}) {
  const { sites } = BODY_GUIDES[region]
  const [site, setSite] = useState<BodySite>(sites[0])
  const [marks, setMarks] = useState<Partial<Record<BodySite, Views>>>({})
  const selected = marks[site] ?? {}
  const values: BodyRecord['girthsCm'] = {}

  function resultFor(item: BodySite) {
    const pair = marks[item]
    if (pair?.front && pair.side) return measureSection(scan, pair.front, pair.side)
    return null
  }
  const result = resultFor(site)
  for (const item of sites) {
    const value = resultFor(item)
    if (value && !('error' in value)) values[item] = Math.round(value.girthCm * 10) / 10
  }

  return (
    <section className="card body-stack">
      <h3>Match the two views</h3>
      <div className="chip-row">
        {sites.map((key) => <button key={key} className={`chip ${site === key ? 'on' : ''}`}
          aria-pressed={site === key} onClick={() => setSite(key)}>
          {BODY_SITES[key].label}{values[key] ? ` · ${values[key]} cm` : ''}
        </button>)}
      </div>
      <p className="muted">Tap inside the same part on both outlines. {BODY_SITES[site].guide}</p>
      <div className="outline-grid">
        {(['front', 'side'] as const).map((key) => <Outline key={key}
          name={key === 'front' ? 'Front' : 'Side'} view={scan[key]} mark={selected[key]}
          onMark={(point) => setMarks({ ...marks, [site]: { ...selected, [key]: point } })} />)}
      </div>
      <div aria-live="polite">
        {result && ('error' in result ? <p className="warn">{result.error}</p> : (
          <>
            <p className="metric-value">≈ {values[site]} cm</p>
            <p className="muted">Estimated circumference · {result.widthCm.toFixed(1)} cm wide × {result.depthCm.toFixed(1)} cm deep</p>
          </>
        ))}
      </div>
      <p className="muted">Check that each orange line spans only the selected part. Overlap, gaps or clothing can skew the estimate. Repeat with a tape to check.</p>
      <button className="btn primary" disabled={!Object.keys(values).length} onClick={() => onAccept(values)}>Review measurements</button>
      <button className="btn ghost" onClick={onRetry}>Discard scan</button>
    </section>
  )
}
