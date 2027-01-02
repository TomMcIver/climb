import { useState } from 'react'
import type { Point } from '../lib/geometry'
import { measureDepthPhoto, platePlane, type DepthPhoto } from '../lib/lidar'
import { estimatePortion } from '../lib/portion'
import type { DraftFood } from '../lib/meal'

export interface PlateScan {
  photo: DepthPhoto
  reference: Point[]
  outlines: Record<string, Point[]>
}

export function MealDepth({ scan, draft, taken, onAccept, onCancel }: {
  scan: PlateScan
  draft: DraftFood
  taken: Point[][]
  onAccept: (volumeCm3: number, scan: PlateScan) => void
  onCancel: () => void
}) {
  const { photo } = scan
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  const [points, setPoints] = useState<Point[]>([...scan.reference, ...(scan.outlines[draft.id] ?? [])])
  const reference = points.slice(0, 3)
  const food = points.slice(3)
  const plane = reference.length === 3 ? platePlane(photo, reference) : null
  const plateError = plane && 'error' in plane ? plane.error : null
  const result = food.length >= 3 ? measureDepthPhoto(photo, reference, food, taken) : null
  const estimate = result && 'volumeCm3' in result ? estimatePortion({
    food: draft.food, form: draft.form, method: 'depth', volumeCm3: result.volumeCm3,
  }) : null
  const error = failed ? 'The camera image did not load. Discard this scan and try again.' :
    plateError || (result && 'error' in result ? result.error : estimate && 'error' in estimate ? estimate.error : null)

  return (
    <div className="overlay scanner-overlay" role="dialog" aria-modal="true" aria-label="Review LiDAR scan">
      <div className="result-sheet scanner-sheet depth-sheet">
        <p className="eyebrow">LiDAR · {draft.food.name}</p>
        <h2>{reference.length < 3 || plateError ? 'Mark the bare plate' : 'Outline the food'}</h2>
        <p className="muted" aria-live="polite">{reference.length < 3 ?
          `Tap three flat, empty spots around the food, away from the rim. ${reference.length} of 3 marked.` :
          'Tap around this food in order. Use at least three points. Blue areas are already counted.'}</p>
        <button className="photo-stage depth-photo" disabled={!loaded || !!plateError} aria-label="Mark the depth photo" onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect()
          const x = (event.clientX - rect.left) * photo.width / rect.width
          const y = (event.clientY - rect.top) * photo.height / rect.height
          if (x >= 0 && y >= 0 && x < photo.width && y < photo.height && points.length < 100) {
            setPoints([...points, { x, y }])
          }
        }}>
          <img src={photo.image} alt="Captured plate" draggable={false} onLoad={({ currentTarget: image }) => {
            if (Math.abs(image.naturalWidth / image.naturalHeight - photo.width / photo.height) > 0.01) setFailed(true)
            else setLoaded(true)
          }} onError={() => setFailed(true)} />
          <svg viewBox={`0 0 ${photo.width} ${photo.height}`} className="photo-marks" preserveAspectRatio="none" aria-hidden="true">
            {taken.map((outline, index) => <polygon key={index} points={outline.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="rgba(85,155,255,0.4)" stroke="#91bcfa" strokeWidth={1} />)}
            {food.length > 1 && <polygon points={food.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="rgba(255,106,26,0.22)" stroke="#ff6a1a" strokeWidth={1.3} />}
            {points.map(({ x, y }, index) => <circle key={index} cx={x} cy={y} r={2.8}
              fill={index < 3 ? '#7ddea0' : '#ff6a1a'} stroke="#07070a" strokeWidth={0.8} />)}
          </svg>
        </button>
        <div className="unit-toggle">
          <button disabled={points.length <= (taken.length ? 3 : 0)} onClick={() => setPoints(points.slice(0, -1))}>Undo mark</button>
          <button disabled={!points.length} onClick={() => setPoints(taken.length ? reference : [])}>Clear marks</button>
        </div>
        {error && <p className="warn" role="alert">{error}</p>}
        {estimate && 'grams' in estimate && <p role="status">
          ≈ {estimate.grams} g · {estimate.kcal} kcal · {estimate.volumeCm3} cm³
        </p>}
        <button className="btn primary" disabled={!loaded || !estimate || !!error}
          onClick={() => {
            if (result && 'volumeCm3' in result) onAccept(result.volumeCm3, {
              photo, reference, outlines: { ...scan.outlines, [draft.id]: food },
            })
          }}>Use volume</button>
        <button className="btn ghost" onClick={onCancel}>Discard scan</button>
      </div>
    </div>
  )
}
