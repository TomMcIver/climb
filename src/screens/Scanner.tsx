import { useMemo, useRef, useState, type MouseEvent } from 'react'
import { getFood, searchFoods, type FoodForm } from '../data/foods'
import { uid } from '../lib/format'
import { areaCm2, cmPerPixel, distance, polygonArea, volumeFromDepthCm3, type Point } from '../lib/geometry'
import { lidarAccessLabel, nativeBridge } from '../lib/native'
import { estimatePortion, isPortionEstimate, plateAreaCm2, type PortionEstimate, type ShapeKind } from '../lib/portion'
import { useGame } from '../state/GameContext'
import type { MealItem, PortionMethod } from '../types'

interface DraftFood {
  id: string
  foodId: string
  form: FoodForm
  method: PortionMethod
  grams: string
  count: string
  spoons: string
  share: string
  areaCm2: string
  heightCm: string
  shape: ShapeKind
  polygon: Point[]
  volumeCm3: string
}

function blankDraft(foodId: string): DraftFood {
  const food = getFood(foodId)
  return {
    id: uid('food'),
    foodId,
    form: food.defaultForm,
    method: food.eachGrams ? 'count' : 'volume',
    grams: '',
    count: '1',
    spoons: '1',
    share: '',
    areaCm2: '',
    heightCm: '',
    shape: food.defaultForm === 'pile' ? 'mound' : 'flat',
    polygon: [],
    volumeCm3: '',
  }
}

function estimateDraft(draft: DraftFood, plateDiameterCm: number): PortionEstimate | { error: string } {
  const food = getFood(draft.foodId)
  return estimatePortion({
    food,
    form: draft.form,
    method: draft.method,
    grams: Number(draft.grams),
    count: Number(draft.count),
    spoons: Number(draft.spoons),
    areaCm2: Number(draft.areaCm2),
    heightCm: Number(draft.heightCm),
    shape: draft.shape,
    heightIsPeak: true,
    plateDiameterCm,
    volumeCm3: Number(draft.volumeCm3),
  })
}

export function Scanner({ onClose }: { onClose: () => void }) {
  const { logMeal } = useGame()
  const [plate, setPlate] = useState('26')
  const [query, setQuery] = useState('')
  const [drafts, setDrafts] = useState<DraftFood[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [topUrl, setTopUrl] = useState<string | null>(null)
  const [sideUrl, setSideUrl] = useState<string | null>(null)
  const [topScale, setTopScale] = useState<Point[]>([])
  const [sideScale, setSideScale] = useState<Point[]>([])
  const [sideHeight, setSideHeight] = useState<Point[]>([])
  const [markMode, setMarkMode] = useState<'plate' | 'food' | 'side-scale' | 'side-height'>('plate')
  const [depthNote, setDepthNote] = useState<string | null>(null)
  const topImage = useRef<HTMLImageElement | null>(null)
  const sideImage = useRef<HTMLImageElement | null>(null)
  const [topSize, setTopSize] = useState<{ w: number; h: number } | null>(null)
  const [sideSize, setSideSize] = useState<{ w: number; h: number } | null>(null)

  const plateDiameterCm = Number(plate)
  const foods = searchFoods(query).slice(0, 8)
  const active = drafts.find((draft) => draft.id === activeId) ?? null

  const estimates = useMemo(
    () => drafts.map((draft) => ({ draft, result: estimateDraft(draft, plateDiameterCm) })),
    [drafts, plateDiameterCm],
  )
  const ready = estimates.length > 0 && estimates.every((item) => isPortionEstimate(item.result))
  const shareTotal = drafts.reduce((sum, draft) => sum + (Number(draft.share) || 0), 0)

  function updateDraft(id: string, patch: Partial<DraftFood>) {
    setDrafts((current) => current.map((draft) => (draft.id === id ? { ...draft, ...patch } : draft)))
  }

  function addFood(foodId: string) {
    const draft = blankDraft(foodId)
    setDrafts((current) => [...current, draft])
    setActiveId(draft.id)
    setQuery('')
  }

  function applyShare(draft: DraftFood, sharePercent: number) {
    if (!(plateDiameterCm > 0) || !(sharePercent > 0)) return
    const area = plateAreaCm2(plateDiameterCm) * (sharePercent / 100)
    updateDraft(draft.id, { share: String(sharePercent), areaCm2: area.toFixed(1) })
  }

  function onTopClick(event: MouseEvent<HTMLDivElement>) {
    const image = topImage.current
    if (!image || !topUrl) return
    const point = imagePoint(event, image)
    if (!point) return
    if (markMode === 'plate') {
      const next = topScale.length >= 2 ? [point] : [...topScale, point]
      setTopScale(next)
      if (next.length === 2 && plateDiameterCm > 0) {
        setMarkMode('food')
      }
      return
    }
    if (!active) return
    const polygon = [...active.polygon, point]
    const scale = topScale.length === 2 ? cmPerPixel(plateDiameterCm, distance(topScale[0], topScale[1])) : null
    const area = scale ? areaCm2(polygonArea(polygon), scale) : 0
    const share = plateDiameterCm > 0 && area > 0 ? (area / plateAreaCm2(plateDiameterCm)) * 100 : Number(active.share) || 0
    updateDraft(active.id, {
      polygon,
      areaCm2: area > 0 ? area.toFixed(1) : active.areaCm2,
      share: share > 0 ? share.toFixed(0) : active.share,
      method: 'volume',
    })
  }

  function onSideClick(event: MouseEvent<HTMLDivElement>) {
    const image = sideImage.current
    if (!image || !sideUrl) return
    const point = imagePoint(event, image)
    if (!point) return
    if (markMode === 'side-scale') {
      const next = sideScale.length >= 2 ? [point] : [...sideScale, point]
      setSideScale(next)
      if (next.length === 2) setMarkMode('side-height')
      return
    }
    if (!active) return
    const next = sideHeight.length >= 2 ? [point] : [...sideHeight, point]
    setSideHeight(next)
    const scale = sideScale.length === 2 ? cmPerPixel(plateDiameterCm, distance(sideScale[0], sideScale[1])) : null
    if (next.length === 2 && scale) {
      updateDraft(active.id, { heightCm: (distance(next[0], next[1]) * scale).toFixed(2), method: 'volume' })
    }
  }

  async function captureDepth() {
    const bridge = nativeBridge()
    if (!bridge?.captureMealDepth || !active) {
      setDepthNote('This browser cannot read iPhone LiDAR. Use the plate diameter, top view, and side height.')
      return
    }
    const capture = await bridge.captureMealDepth()
    const volume = capture.depth
    const measured = volumeFromDepthCm3(volume)
    if (!measured) {
      setDepthNote('The depth capture did not separate the food from the plate.')
      return
    }
    updateDraft(active.id, {
      method: 'depth',
      volumeCm3: measured.volumeCm3.toFixed(1),
      heightCm: measured.meanHeightCm.toFixed(2),
    })
    setDepthNote(`LiDAR volume ${measured.volumeCm3.toFixed(0)} cm³ from ${measured.samples} points.`)
  }

  function saveMeal() {
    if (!ready) return
    const items: MealItem[] = estimates.flatMap(({ draft, result }) => {
      if (!isPortionEstimate(result)) return []
      const food = getFood(draft.foodId)
      return [
        {
          id: draft.id,
          foodId: food.id,
          name: food.name,
          form: draft.form,
          method: draft.method,
          grams: result.grams,
          gramsLow: result.gramsLow,
          gramsHigh: result.gramsHigh,
          kcal: result.kcal,
          kcalLow: result.kcalLow,
          kcalHigh: result.kcalHigh,
          protein: result.protein,
          carb: result.carb,
          fat: result.fat,
          volumeCm3: result.volumeCm3,
        },
      ]
    })
    logMeal({
      id: uid('meal'),
      eatenAt: new Date().toISOString(),
      title: items.map((item) => item.name).join(', '),
      items,
    })
    onClose()
  }

  return (
    <div className="overlay scanner-overlay">
      <div className="result-sheet scanner-sheet">
        <p className="eyebrow">Measure the meal</p>
        <h1>Weight first</h1>
        <p className="lede">
          A photo does not know grams. Climb uses a measured plate, the top area, and the side height, then density. If you have a scale, that weight wins. {lidarAccessLabel()}.
        </p>

        <label className="field">
          <span>Plate or bowl diameter, cm</span>
          <input inputMode="decimal" value={plate} onChange={(event) => setPlate(event.target.value)} />
        </label>

        <label className="field">
          <span>Add a food</span>
          <input value={query} placeholder="Rice, chicken, oil…" onChange={(event) => setQuery(event.target.value)} />
        </label>
        {query && (
          <ul className="food-pick">
            {foods.map((food) => (
              <li key={food.id}>
                <button onClick={() => addFood(food.id)}>
                  <strong>{food.name}</strong>
                  <span>{food.preparation}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="chip-row">
          <label className="btn ghost file-btn">
            Top photo
            <input
              type="file"
              accept="image/*"
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (!file) return
                setTopUrl(URL.createObjectURL(file))
                setTopScale([])
                setTopSize(null)
                setMarkMode('plate')
              }}
            />
          </label>
          <label className="btn ghost file-btn">
            Side photo
            <input
              type="file"
              accept="image/*"
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (!file) return
                setSideUrl(URL.createObjectURL(file))
                setSideScale([])
                setSideHeight([])
                setSideSize(null)
                setMarkMode('side-scale')
              }}
            />
          </label>
          <button className="btn ghost" onClick={() => void captureDepth()}>
            LiDAR
          </button>
        </div>
        {depthNote && <p className="muted">{depthNote}</p>}

        {topUrl && (
          <div className="measure-block">
            <div className="section-head">
              <h3>Top view</h3>
              <span>{markMode === 'plate' ? 'Tap both plate edges' : 'Tap around the food'}</span>
            </div>
            <div className="photo-stage" onClick={onTopClick}>
              <img
                ref={topImage}
                src={topUrl}
                alt="Top view of the meal"
                onLoad={(event) => setTopSize({ w: event.currentTarget.naturalWidth, h: event.currentTarget.naturalHeight })}
              />
              {topSize && (
                <PhotoMarks
                  width={topSize.w}
                  height={topSize.h}
                  points={topScale}
                  polygon={active?.polygon ?? []}
                />
              )}
            </div>
            <p className="muted">
              {topScale.length < 2
                ? 'Mark the plate diameter on the photo so pixels become centimetres.'
                : 'Plate scale is set. Outline each food, or type its share of the plate.'}
            </p>
          </div>
        )}

        {sideUrl && (
          <div className="measure-block">
            <div className="section-head">
              <h3>Side view</h3>
              <span>{markMode === 'side-scale' ? 'Tap the plate width' : 'Tap base and top of the food'}</span>
            </div>
            <div className="photo-stage" onClick={onSideClick}>
              <img
                ref={sideImage}
                src={sideUrl}
                alt="Side view of the meal"
                onLoad={(event) => setSideSize({ w: event.currentTarget.naturalWidth, h: event.currentTarget.naturalHeight })}
              />
              {sideSize && (
                <PhotoMarks
                  width={sideSize.w}
                  height={sideSize.h}
                  points={[...sideScale, ...sideHeight]}
                  polygon={[]}
                />
              )}
            </div>
          </div>
        )}

        {shareTotal > 100 && <p className="warn">The foods add up to {shareTotal.toFixed(0)}% of the plate. Check the outlines.</p>}

        {drafts.map((draft) => {
          const food = getFood(draft.foodId)
          const result = estimateDraft(draft, plateDiameterCm)
          return (
            <article key={draft.id} className={`card food-card ${draft.id === activeId ? 'active' : ''}`}>
              <div className="section-head">
                <h3>{food.name}</h3>
                <button className="text-btn" onClick={() => setDrafts((current) => current.filter((item) => item.id !== draft.id))}>
                  Remove
                </button>
              </div>
              <button className="text-btn" onClick={() => setActiveId(draft.id)}>
                {draft.id === activeId ? 'Marking this food' : 'Mark this food on the photos'}
              </button>
              <div className="chip-row">
                {(['scale', 'volume', 'count', 'spoon'] as PortionMethod[]).map((method) => {
                  if (method === 'count' && !food.eachGrams) return null
                  if (method === 'spoon' && !food.spoonGrams) return null
                  return (
                    <button
                      key={method}
                      className={`chip ${draft.method === method ? 'on' : ''}`}
                      onClick={() => updateDraft(draft.id, { method })}
                    >
                      {method === 'scale' ? 'Weighed' : method === 'volume' ? 'Measured' : method === 'count' ? 'Pieces' : 'Spoons'}
                    </button>
                  )
                })}
              </div>
              <div className="chip-row">
                {(['pile', 'solid', 'liquid'] as FoodForm[]).map((form) => (
                  <button key={form} className={`chip ${draft.form === form ? 'on' : ''}`} onClick={() => updateDraft(draft.id, { form })}>
                    {form === 'pile' ? 'Pile or chopped' : form === 'solid' ? 'Whole piece' : 'Liquid'}
                  </button>
                ))}
              </div>

              {draft.method === 'scale' && (
                <label className="field">
                  <span>Scale, grams</span>
                  <input inputMode="decimal" value={draft.grams} onChange={(event) => updateDraft(draft.id, { grams: event.target.value })} />
                </label>
              )}
              {draft.method === 'count' && (
                <label className="field">
                  <span>{food.eachLabel}</span>
                  <input inputMode="decimal" value={draft.count} onChange={(event) => updateDraft(draft.id, { count: event.target.value })} />
                </label>
              )}
              {draft.method === 'spoon' && (
                <label className="field">
                  <span>{food.spoonLabel}</span>
                  <input inputMode="decimal" value={draft.spoons} onChange={(event) => updateDraft(draft.id, { spoons: event.target.value })} />
                </label>
              )}
              {draft.method === 'volume' && (
                <>
                  <label className="field">
                    <span>Share of plate, %</span>
                    <input
                      inputMode="decimal"
                      value={draft.share}
                      onChange={(event) => {
                        updateDraft(draft.id, { share: event.target.value })
                        applyShare(draft, Number(event.target.value))
                      }}
                    />
                  </label>
                  <label className="field">
                    <span>Food area, cm²</span>
                    <input inputMode="decimal" value={draft.areaCm2} onChange={(event) => updateDraft(draft.id, { areaCm2: event.target.value })} />
                  </label>
                  <label className="field">
                    <span>Peak height from the side, cm</span>
                    <input inputMode="decimal" value={draft.heightCm} onChange={(event) => updateDraft(draft.id, { heightCm: event.target.value })} />
                  </label>
                  <div className="chip-row">
                    {(['flat', 'mound', 'heap'] as ShapeKind[]).map((shape) => (
                      <button key={shape} className={`chip ${draft.shape === shape ? 'on' : ''}`} onClick={() => updateDraft(draft.id, { shape })}>
                        {shape}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {isPortionEstimate(result) ? (
                <div className="portion-result">
                  <strong>
                    {result.grams} g
                    {result.gramsLow !== result.gramsHigh ? ` · ${result.gramsLow}–${result.gramsHigh} g` : ''}
                  </strong>
                  <p>
                    {result.kcal} kcal
                    {result.kcalLow !== result.kcalHigh ? ` · ${result.kcalLow}–${result.kcalHigh}` : ''}
                    {result.volumeCm3 ? ` · ${result.volumeCm3} cm³` : ''}
                  </p>
                  <p className="muted">{result.notes[0]}</p>
                </div>
              ) : (
                <p className="warn">{result.error}</p>
              )}
            </article>
          )
        })}

        <button className="btn primary" disabled={!ready} onClick={saveMeal}>
          Save meal
        </button>
        <button className="btn ghost" onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  )
}

function PhotoMarks({
  width,
  height,
  points,
  polygon,
}: {
  width: number
  height: number
  points: Point[]
  polygon: Point[]
}) {
  return (
    <svg className="photo-marks" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
      {polygon.length > 1 && (
        <polyline
          points={[...polygon, polygon[0]].map((point) => `${point.x},${point.y}`).join(' ')}
          fill="rgba(255, 106, 26, 0.18)"
          stroke="#ff6a1a"
          strokeWidth={Math.max(3, width / 180)}
        />
      )}
      {points.map((point, index) => (
        <circle key={`${point.x}-${point.y}-${index}`} cx={point.x} cy={point.y} r={Math.max(6, width / 90)} fill="#ff6a1a" />
      ))}
      {polygon.map((point, index) => (
        <circle key={`food-${point.x}-${point.y}-${index}`} cx={point.x} cy={point.y} r={Math.max(5, width / 110)} fill="#e7c27a" />
      ))}
    </svg>
  )
}

function imagePoint(event: MouseEvent<HTMLDivElement>, image: HTMLImageElement): Point | null {
  const rect = image.getBoundingClientRect()
  if (rect.width === 0 || rect.height === 0 || image.naturalWidth === 0) return null
  const x = ((event.clientX - rect.left) / rect.width) * image.naturalWidth
  const y = ((event.clientY - rect.top) / rect.height) * image.naturalHeight
  if (x < 0 || y < 0 || x > image.naturalWidth || y > image.naturalHeight) return null
  return { x, y }
}
