import { useState } from 'react'
import { distance, type Point } from '../lib/geometry'

interface PhotoProps {
  view: 'Top' | 'Side'
  name: string
  url: string
  edge: Point[]
  marks: Point[]
  onEdge: (points: Point[]) => void
  onMarks: (points: Point[]) => void
  onRemove: () => void
}

export function PortionPhoto({ view, name, url, edge, marks, onEdge, onMarks, onRemove }: PhotoProps) {
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [error, setError] = useState('')
  const top = view === 'Top'
  const { width, height } = size
  const measured = edge.length === 2
  const hint = !measured ? 'Tap opposite edges across the widest part of the plate.' :
    top ? 'Trace the food in order with at least three taps.' : 'Tap the base, then the top directly above it.'
  function mark(point: Point) {
    setError('')
    if (!measured) {
      if (edge.length && distance(edge[0], point) < width * 0.1) {
        setError('Choose opposite plate edges farther apart.')
        return
      }
      onEdge([...edge, point])
    } else if (!top && marks.length === 2) {
      onMarks([point])
    } else if (marks.length < 100) {
      onMarks([...marks, point])
    }
  }
  const dots = [...edge, ...marks]
  const unit = width / 180
  return (
    <section className="measure-block">
      <div className="section-head">
        <h3>{view} view</h3>
        <button className="text-btn" onClick={onRemove}>Remove photo</button>
      </div>
      <p className="muted" aria-live="polite">{measured && <strong>{name} · </strong>}{hint}</p>
      <button className="photo-stage" aria-label={`Mark ${view.toLowerCase()} photo`} onClick={(event) => {
        const rect = event.currentTarget.getBoundingClientRect()
        const x = (event.clientX - rect.left) * width / rect.width
        const y = (event.clientY - rect.top) * height / rect.height
        if (x >= 0 && y >= 0 && x < width && y < height) mark({ x, y })
      }}>
        <img src={url} alt={`${view} view of the meal`} draggable={false}
          onLoad={({ currentTarget }) => setSize({ width: currentTarget.naturalWidth, height: currentTarget.naturalHeight })}
          onError={() => setError('Cannot read this image. Choose a different photo or enter the measurements.')} />
        {width > 0 && <svg className="photo-marks" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
          {measured && <line x1={edge[0].x} y1={edge[0].y} x2={edge[1].x} y2={edge[1].y}
            stroke="#7ddea0" strokeWidth={unit} strokeDasharray={3 * unit} />}
          {marks.length > 1 && <polygon points={marks.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="rgba(255,106,26,0.22)" stroke="#ff6a1a" strokeWidth={unit * 1.4} />}
          {dots.map(({ x, y }, index) => <circle key={index} cx={x} cy={y} r={unit * 2.5}
            fill={index < 2 ? '#7ddea0' : '#ff6a1a'} stroke="#07070a" strokeWidth={unit * 0.8} />)}
        </svg>}
      </button>
      {error && <p className="warn" role="alert">{error}</p>}
      <div className="unit-toggle">
        <button disabled={!dots.length} onClick={() => {
          setError('')
          if (marks.length) onMarks(marks.slice(0, -1))
          else onEdge(edge.slice(0, -1))
        }}>Undo mark</button>
        <button disabled={!marks.length} onClick={() => onMarks([])}>Clear food</button>
      </div>
    </section>
  )
}
