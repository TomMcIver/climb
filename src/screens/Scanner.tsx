import { useEffect, useMemo, useState } from 'react'
import { searchFoods, type Food, type FoodForm } from '../data/foods'
import { uid } from '../lib/format'
import { volumeFromDepthCm3, type Point } from '../lib/geometry'
import { blankDraft, decimal, estimateDraft, labelledFood, mealItem, mealTotals, measurements, methodLabel, previousLabels, type Calibration, type DraftFood } from '../lib/meal'
import { nativeBridge } from '../lib/native'
import { densityFor, isPortionEstimate } from '../lib/portion'
import { useGame } from '../state/GameContext'
import type { PortionMethod } from '../types'
import { MealDepth, type PlateScan } from './MealDepth'
import { PortionPhoto } from './PortionPhoto'
import './scanner.css'

function display(value: number, places = 1) {
  return Number.isFinite(value) && value > 0 ? String(Number(value.toFixed(places))) : ''
}

function usePhoto() {
  const [url, setUrl] = useState('')
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  return { url, setUrl }
}

function NumberField({ label, value, change }: { label: string; value: string; change: (value: string) => void }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input inputMode="decimal" value={value} onChange={(event) => change(event.target.value)} />
    </label>
  )
}

const formLabel: Record<FoodForm, string> = { pile: 'Pile or chopped', solid: 'Whole piece', liquid: 'Liquid' }

function NutritionLabel({ name, onAdd, onCancel }: {
  name: string; onAdd: (food: Food) => void; onCancel: () => void
}) {
  const [unit, setUnit] = useState('kcal')
  const [energy, setEnergy] = useState('')
  const [protein, setProtein] = useState('')
  const [carbs, setCarbs] = useState('')
  const [fat, setFat] = useState('')
  const kcal = decimal(energy) / (unit === 'kJ' ? 4.184 : 1)
  const macros = [protein, carbs, fat].map(decimal)
  const valid = kcal >= 0 && kcal <= 1000 && macros.every((value) => value >= 0 && value <= 100) &&
    macros.reduce((total, grams) => total + grams, 0) <= 102
  return (
    <section className="card food-card">
      <h3>{name}</h3>
      <p className="muted">Use the per 100 g column on the packet. Enter zero for any listed as zero.</p>
      <div className="unit-toggle">
        {['kcal', 'kJ'].map((value) => <button key={value} className={value === unit ? 'on' : ''}
          aria-pressed={value === unit} onClick={() => setUnit(value)}>{value}</button>)}
      </div>
      <div className="portion-fields">
        <NumberField label={`Energy, ${unit}`} value={energy} change={setEnergy} />
        <NumberField label="Protein, g" value={protein} change={setProtein} />
        <NumberField label="Carbs, g" value={carbs} change={setCarbs} />
        <NumberField label="Fat, g" value={fat} change={setFat} />
      </div>
      {!valid && energy && protein && carbs && fat && <p className="warn">Check the energy unit and the grams per 100 g.</p>}
      <button className="btn primary" disabled={!valid} onClick={() => onAdd(labelledFood(uid('label'), name, {
        kcal, protein: macros[0], carb: macros[1], fat: macros[2],
      }))}>Add labelled food</button>
      <button className="btn ghost" onClick={onCancel}>Back to search</button>
    </section>
  )
}

export function Scanner({ onClose }: { onClose: () => void }) {
  const { logMeal, state } = useGame()
  const [query, setQuery] = useState('')
  const [labelling, setLabelling] = useState(false)
  const [drafts, setDrafts] = useState<DraftFood[]>([])
  const [activeId, setActiveId] = useState('')
  const [calibration, setCalibration] = useState<Calibration>({ diameter: '', top: [], side: [] })
  const photos = { top: usePhoto(), side: usePhoto() }
  const [lastScan, setLastScan] = useState<PlateScan | null>(null)
  const [review, setReview] = useState<PlateScan | null>(null)
  const [capturing, setCapturing] = useState(false)
  const [depthNote, setDepthNote] = useState('')
  const bridge = nativeBridge()
  const canScan = !!(bridge?.lidarAvailable && bridge.captureMealDepth)
  const labels = useMemo(() => previousLabels(state.meals), [state.meals])
  const matches = labels.filter((food) => food.name.toLowerCase().includes(query.trim().toLowerCase()))
  const foods = [...matches, ...searchFoods(query)]
  const active = drafts.find((item) => item.id === activeId) ?? drafts[0]
  const food = active?.food
  const forms = food ? (Object.keys(formLabel) as FoodForm[]).filter((form) => densityFor(food, form)) : []
  const canScanFood = canScan && forms.length > 0 && food.defaultForm !== 'liquid'
  const measured = active && measurements(active, calibration)
  const estimates = drafts.map((draft) => ({ draft, result: estimateDraft(draft, calibration) }))
  const result = estimates.find((entry) => entry.draft === active)?.result
  const items = estimates.flatMap(({ draft, result }) => isPortionEstimate(result) ? [mealItem(draft, result)] : [])
  const ready = items.length > 0 && items.length === drafts.length
  const totals = mealTotals(items)
  const shareTotal = drafts.reduce((sum, draft) =>
    sum + (draft.method === 'volume' ? measurements(draft, calibration).share || 0 : 0), 0)

  function select(id: string) {
    setLabelling(false)
    setActiveId(id)
    setDepthNote('')
    setQuery('')
  }

  function update(patch: Partial<DraftFood>) {
    setDrafts((current) => current.map((draft) => draft.id === active.id ? { ...draft, ...patch } : draft))
  }

  function addFood(food: Food) {
    const draft = blankDraft(food, canScan)
    setDrafts([...drafts, draft])
    select(draft.id)
  }

  function changeMethod(method: PortionMethod) {
    setDepthNote('')
    const form = densityFor(food, active.form) ? active.form : forms[0] ?? food.defaultForm
    update({ method, form: method === 'volume' || method === 'depth' ? form : active.form })
  }

  function replacePhoto(view: 'top' | 'side', file?: File) {
    photos[view].setUrl(file ? URL.createObjectURL(file) : '')
    setCalibration({ ...calibration, [view]: [] })
    // A retake invalidates only marks made on the replaced image, across all foods.
    setDrafts(drafts.map((draft) => view === 'top' ? { ...draft, polygon: [] } : { ...draft, sideHeight: [] }))
  }

  async function captureDepth() {
    if (!canScanFood || !bridge?.captureMealDepth || capturing) return
    setCapturing(true)
    setDepthNote('')
    try {
      const capture = await bridge.captureMealDepth()
      if (!capture) return
      if ('image' in capture) {
        setReview({ photo: capture, reference: [], outlines: {} })
        return
      }
      const measured = volumeFromDepthCm3(capture.depth)
      if (!measured) throw new Error('Could not separate the food from the plate. Try again.')
      update({ method: 'depth', volumeCm3: measured.volumeCm3 })
      setLastScan(null)
    } catch (error) {
      setDepthNote(error instanceof Error ? error.message : 'Depth capture failed. Use a scale or photos.')
    } finally {
      setCapturing(false)
    }
  }

  function saveMeal() {
    if (!ready || capturing) return
    logMeal({
      id: uid('meal'), eatenAt: new Date().toISOString(),
      title: items.map((item) => item.name).join(', '), items,
    })
    onClose()
  }

  if (review && active) {
    const taken = drafts.flatMap((draft) => draft !== active && review.outlines[draft.id]
      ? [review.outlines[draft.id]] : [])
    return <MealDepth scan={review} draft={active} taken={taken}
      onAccept={(volumeCm3, scan) => {
        update({ volumeCm3, method: 'depth' })
        setLastScan(scan)
        setReview(null)
      }}
      onCancel={() => setReview(null)} />
  }

  return (
    <div className="overlay scanner-overlay" role="dialog" aria-modal="true" aria-label="Measure a meal">
      <div className="result-sheet scanner-sheet" inert={capturing}>
        <header className="section-head">
          <div>
            <p className="eyebrow">Fuel</p>
            <h2>Measure a meal</h2>
          </div>
          <button className="ghost-chip" onClick={onClose}>Cancel</button>
        </header>
        {labelling ? <NutritionLabel name={query.trim()} onAdd={addFood} onCancel={() => setLabelling(false)} /> : <>
        <label className="field">
          <span>Add a food</span>
          <input type="search" maxLength={80} value={query} placeholder="Rice, chicken, oil…" onChange={(event) => setQuery(event.target.value)} />
        </label>
        {query.trim() && <button className="btn ghost" onClick={() => setLabelling(true)}>Use nutrition label</button>}
        {!active && !query.trim() && (
          <p className="muted">{canScan ? 'Pick a food to scan with LiDAR, weigh it or use two photos.' :
            'Choose a food to weigh it or use two photos. LiDAR needs the installed iPhone app on a supported device.'}</p>
        )}
        {(query.trim() || !active) && (
          foods.length ? <ul className="food-pick" aria-label="Choose a food">
            {foods.map((food) => (
              <li key={food.id}>
                <button onClick={() => addFood(food)}>
                  <strong>{food.name}</strong>
                  <span>{food.preparation}
                    {canScan && food.defaultForm !== 'liquid' && (food.cupGrams || food.solidDensity) ? ' · LiDAR' : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul> : <p className="muted">No matching foods. Try a shorter name or use the packet label.</p>
        )}

        {drafts.length > 1 && <div className="chip-row" aria-label="Foods in this meal">
          {estimates.map(({ draft, result }) => <button key={draft.id}
            className={`chip ${draft === active ? 'on' : ''}`} aria-pressed={draft === active}
            onClick={() => select(draft.id)}>
            {draft.food.name} · {isPortionEstimate(result) ? `${result.grams} g` : 'Incomplete'}
          </button>)}
        </div>}

        {active && result && <article className="card food-card">
          <div className="section-head">
            <h3>{food.name}</h3>
            <button className="text-btn" onClick={() => {
              const others = drafts.filter((draft) => draft !== active)
              setDrafts(others)
              select(others[0]?.id ?? '')
              if (!others.length) setLastScan(null)
            }}>Remove</button>
          </div>
          <div className="chip-row" role="group" aria-label="Measurement method">
            {(['scale', 'depth', 'volume', 'count', 'spoon'] as const).map((method) => {
              if (method === 'count' && !food.eachGrams) return null
              if (method === 'spoon' && !food.spoonGrams) return null
              if (method === 'volume' && !forms.length) return null
              if (method === 'depth' && !canScanFood) return null
              return <button key={method} className={`chip ${active.method === method ? 'on' : ''}`}
                aria-pressed={active.method === method} onClick={() => changeMethod(method)}>{methodLabel[method]}</button>
            })}
          </div>

          {active.method === 'scale' && <NumberField label="Scale, grams" value={active.grams} change={(grams) => update({ grams })} />}
          {active.method === 'count' && <NumberField label={food.eachLabel!} value={active.count} change={(count) => update({ count })} />}
          {active.method === 'spoon' && <NumberField label={food.spoonLabel!} value={active.spoons} change={(spoons) => update({ spoons })} />}
          {!forms.length && <p className="muted">{food.densityNote}</p>}
          {(active.method === 'volume' || active.method === 'depth') && <>
            {forms.length > 1 && <div className="chip-row" role="group" aria-label="Food form">
              {forms.map((form) => <button key={form} className={`chip ${active.form === form ? 'on' : ''}`}
                aria-pressed={active.form === form} onClick={() => update({ form, shape: form === 'pile' ? 'mound' : 'flat' })}>
                {formLabel[form]}
              </button>)}
            </div>}
            <p className="muted">{food.densityNote}</p>
          </>}

          {active.method === 'depth' && <>
            <p className="muted">Use a flat plate. Leave three bare spots around the food and hold the phone directly above it.</p>
            {lastScan && <button className="btn primary" onClick={() => { setDepthNote(''); setReview(lastScan) }}>
              {lastScan.outlines[active.id] ? 'Edit outline' : 'Use same plate'}
            </button>}
            <button className={`btn ${lastScan ? 'ghost' : 'primary'}`} disabled={capturing} onClick={() => void captureDepth()}>
              {capturing ? 'Scanning…' : lastScan ? 'Scan again' : 'Scan with LiDAR'}
            </button>
            {depthNote && <p className="warn" role="alert">{depthNote}</p>}
          </>}

          {active.method === 'volume' && <>
            <NumberField label="Plate or bowl diameter, cm" value={calibration.diameter}
              change={(diameter) => setCalibration({ ...calibration, diameter })} />
            <p className="muted">Enter a share or area and the peak height below, or mark top and side photos of the same plate.</p>
            <div className="photo-inputs">
              {(['top', 'side'] as const).map((view) => (
                <label key={view} className="btn ghost file-btn">
                  {view === 'top' ? 'Top photo' : 'Side photo'}
                  <input type="file" accept="image/*" onChange={(event) => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    if (file) replacePhoto(view, file)
                  }} />
                </label>
              ))}
            </div>
            {(['top', 'side'] as const).map((view) => photos[view].url && (
              <PortionPhoto key={photos[view].url} view={view === 'top' ? 'Top' : 'Side'} name={food.name}
                url={photos[view].url} edge={calibration[view]} marks={view === 'top' ? active.polygon : active.sideHeight}
                onEdge={(points: Point[]) => setCalibration({ ...calibration, [view]: points })}
                onMarks={(marks) => update(view === 'top' ? { polygon: marks, share: '', area: '' } : { sideHeight: marks, height: '' })}
                onRemove={() => replacePhoto(view)} />
            ))}
            <div className="portion-fields">
              <NumberField label="Share of plate, %" value={active.share || display(measured.share)}
                change={(share) => update({ share, area: '', polygon: [] })} />
              <NumberField label="Food area, cm²" value={active.area || display(measured.area)}
                change={(area) => update({ area, share: '', polygon: [] })} />
            </div>
            <NumberField label="Peak height from the side, cm" value={active.height || display(measured.height, 2)}
              change={(height) => update({ height, sideHeight: [] })} />
            <div className="chip-row" role="group" aria-label="Shape">
              {(['flat', 'mound', 'heap'] as const).map((shape) => (
                <button key={shape} className={`chip ${active.shape === shape ? 'on' : ''}`}
                  aria-pressed={active.shape === shape} onClick={() => update({ shape })}>{shape}</button>
              ))}
            </div>
          </>}

          {isPortionEstimate(result) ? (
            <div className="portion-result" role="status">
              <strong>{result.grams} g{result.gramsLow !== result.gramsHigh && ` · ${result.gramsLow}–${result.gramsHigh} g`}</strong>
              <p>{result.kcal} kcal{result.kcalLow !== result.kcalHigh && ` · ${result.kcalLow}–${result.kcalHigh} kcal`}
                {result.volumeCm3 && ` · ${result.volumeCm3} cm³`}</p>
              <p className="muted">{result.protein} g protein · {result.carb} g carbs · {result.fat} g fat</p>
              <p className="muted">{result.notes[0]}</p>
            </div>
          ) : active.method !== 'depth' && <p className="muted" role="status">{result.error}</p>}
        </article>}

        {shareTotal > 100.1 && <p className="warn">Foods cover {shareTotal.toFixed(0)}% of the plate. Check for overlap.</p>}
        {active && <>
          <p className="muted">Add oils and sauces separately. Only the meal details are saved.</p>
          {drafts.length > 1 && <strong>{items.length} of {drafts.length} ready · {totals.kcal} kcal</strong>}
          <button className="btn primary" disabled={!ready} onClick={saveMeal}>Save meal</button>
        </>}
        </>}
      </div>
    </div>
  )
}
