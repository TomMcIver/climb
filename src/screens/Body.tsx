import { useRef, useState } from 'react'
import { BODY_GUIDES, BODY_SITES, bodyRegions, bodySites } from '../data/body'
import { analyseBody, relativeFatMass, type BodyScan, type RfmEquation } from '../lib/body'
import { formatDay, formatTime, formatWeight, readHeight, uid } from '../lib/format'
import { nativeBridge } from '../lib/native'
import { useGame } from '../state/GameContext'
import type { BodyRecord, BodyRegion, BodySite } from '../types'
import { BodyScanReview } from './BodyScan'
import './body.css'

type MeasurementInput = Partial<Record<BodySite, string>>

function SideControl({ side, onChange }: {
  side: 'left' | 'right'
  onChange: (value: 'left' | 'right') => void
}) {
  return (
    <div className="unit-toggle" role="group" aria-label="Side of body">
      {(['left', 'right'] as const).map((item) =>
        <button key={item} aria-pressed={item === side} className={item === side ? 'on' : ''}
          onClick={() => onChange(item)}>{item === 'left' ? 'Left' : 'Right'}</button>,
      )}
    </div>
  )
}

function RecordHistory() {
  const { state, deleteBodyRecord } = useGame()
  if (!state.profile || !state.bodyRecords.length) return null
  const unit = state.profile.unit
  return (
    <section className="card body-stack">
      <div className="section-head">
        <h3>Measurement history</h3>
        <span>{state.bodyRecords.length}</span>
      </div>
      {state.bodyRecords.map((record, index) => (
        <article key={record.id} className="body-entry">
          <div className="section-head">
            <strong>{record.method === 'tape' ? 'Tape' : BODY_GUIDES[record.method].label} {record.side}</strong>
            <button className="text-btn" onClick={() => {
              if (window.confirm('Delete this measurement?')) deleteBodyRecord(record.id)
            }}>Delete</button>
          </div>
          <p className="muted">{formatDay(record.recordedAt)} · {formatTime(record.recordedAt)} · {formatWeight(record.weightKg, unit)}
            {record.heightCm && ` · ${record.heightCm} cm tall`}</p>
          {bodySites.map((key) => {
            const current = record.girthsCm[key]
            if (!current) return null
            const previous = state.bodyRecords.slice(index + 1).find((other) =>
              other.method === record.method && other.side === record.side && other.girthsCm[key],
            )?.girthsCm[key]
            const delta = previous ? Math.round(10 * (current - previous)) / 10 : null
            return <p key={key}>{BODY_SITES[key].label} · {current} cm
              {delta !== null && <small> ({delta > 0 ? '+' : ''}{delta} cm since last)</small>}</p>
          })}
          {record.estimatedFatPercent != null && <p>Rough body fat estimate · ≈ {record.estimatedFatPercent}%</p>}
        </article>
      ))}
    </section>
  )
}

export function Body({ onBack }: { onBack: () => void }) {
  const { state, saveBodyRecord } = useGame()
  const screen = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState(String(state.profile?.heightCm ?? ''))
  const [region, setRegion] = useState<BodyRegion>('full')
  const [side, setSide] = useState<'left' | 'right'>('left')
  const [step, setStep] = useState<'start' | 'guide' | 'outline' | 'review' | 'tape'>('start')
  const [scan, setScan] = useState<BodyScan | null>(null)
  const [draft, setDraft] = useState<MeasurementInput>({})
  const [adult, setAdult] = useState(false)
  const [equation, setEquation] = useState<RfmEquation>('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const profile = state.profile
  if (!profile) return null
  const bridge = nativeBridge()
  const canScan = !!(bridge?.lidarAvailable && bridge.captureBodyDepth)
  const heightCm = readHeight(height)
  const guide = BODY_GUIDES[region]
  const tape = step === 'tape'
  const girthsCm: BodyRecord['girthsCm'] = {}
  let invalid = false
  for (const site of bodySites) {
    const text = draft[site]?.trim()
    if (!text) continue
    const value = Number(text.replace(',', '.'))
    if (!(value >= 5 && value <= 300)) invalid = true
    else girthsCm[site] = Math.round(value * 10) / 10
  }
  const hasSide = !!(girthsCm.arm || girthsCm.thigh || girthsCm.calf)
  const waist = girthsCm.waist
  const fat = heightCm && waist ? relativeFatMass(heightCm, waist, adult, equation) : null
  const heightError = !!height.trim() && !heightCm

  function go(next: typeof step) {
    setMessage('')
    setStep(next)
    screen.current?.scrollTo(0, 0)
  }

  function clear() {
    setScan(null)
    setDraft({})
    setAdult(false)
    setEquation('')
    go('start')
  }

  async function begin() {
    if (!bridge?.captureBodyDepth || busy) return
    setBusy(true)
    setMessage('')
    try {
      const capture = await bridge.captureBodyDepth(region, heightCm)
      if (!capture) return
      const result = analyseBody(capture, region === 'full' ? heightCm : undefined)
      if ('error' in result) { setMessage(result.error); return }
      setScan(result)
      go('outline')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Camera unavailable. Try a tape measurement instead.')
    } finally {
      setBusy(false)
    }
  }

  const editHeight = (
    <label className="field">
      <span>Standing height in cm{region === 'full' && step === 'guide' ? ' · required' : ''}</span>
      <input inputMode="decimal" placeholder="e.g. 175" value={height} onChange={(event) => setHeight(event.target.value)} />
      {heightError && <span className="warn">Check your height in centimetres.</span>}
    </label>
  )

  return (
    <div className="screen body-screen" ref={screen} data-editing={step !== 'start'}>
      <header className="topbar">
        <div><p className="eyebrow">Measurements</p><h2>Body</h2></div>
        <button className="ghost-chip" disabled={busy} onClick={step === 'start' ? onBack : clear}>
          {step === 'start' ? 'Stats' : 'Cancel'}
        </button>
      </header>

      {step === 'start' && <>
        <section className="hero-card body-stack">
          <p className="eyebrow">Your profile</p>
          <h1>{formatWeight(profile.bodyWeightKg, profile.unit)}</h1>
          <p className="muted">{profile.heightCm ? `${profile.heightCm} cm tall` : 'Height is optional for manual entries.'}</p>
          {canScan ? <button className="btn primary" onClick={() => go('guide')}>Scan with LiDAR</button> :
            <p className="muted">LiDAR scans require the installed Climb iPhone app on a supported device. You can log tape measurements here.</p>}
          <button className={`btn ${canScan ? 'secondary' : 'primary'}`} onClick={() => go('tape')}>Log with a tape</button>
        </section>
        <p className="muted">Measurements stay on this device. Compare the same method and pose over time. Body measurements do not change your XP.</p>
        <RecordHistory />
      </>}

      {step === 'guide' && <>
        <section className="card body-stack">
          <h3>Choose your view</h3>
          <div className="chip-row">{bodyRegions.map((key) =>
            <button key={key} className={`chip ${key === region ? 'on' : ''}`} aria-pressed={key === region}
              onClick={() => { setRegion(key); setMessage('') }}>{BODY_GUIDES[key].label}</button>,
          )}</div>
          {guide.paired && <SideControl side={side} onChange={setSide} />}
          {editHeight}
          <p className="muted">{guide.framing}</p>
        </section>
        <section className="card body-stack">
          <h3>Set up a steady stand</h3>
          <ol className="body-steps">
            <li>Use the rear camera, upright and level. Face a plain wall about a metre behind where you’ll stand.</li>
            <li>Wear fitted clothes. Start with nobody in view. Turn up the volume.</li>
            <li>Follow the spoken cues. You have 12 seconds to face the phone and 10 to turn sideways. Stay still at each count.</li>
          </ol>
          <p className="muted">Only depth outlines are used. Climb discards them after review. Check estimates with a tape.</p>
          {message && <p className="warn" role="alert">{message}</p>}
          <button className="btn primary" disabled={busy || heightError || (region === 'full' && !heightCm)} onClick={() => void begin()}>
            {busy ? 'Scanning…' : 'Open rear camera'}
          </button>
        </section>
      </>}

      {step === 'outline' && scan && <BodyScanReview scan={scan} region={region}
        onRetry={() => { setScan(null); go('guide') }}
        onAccept={(values) => {
          setDraft(Object.fromEntries(Object.entries(values).map(([key, value]) => [key, String(value)])))
          setScan(null)
          go('review')
        }} />}

      {(step === 'review' || tape) && <>
        <section className="card body-stack">
          <h3>{tape ? 'Tape measurements' : `${guide.label} · review`}</h3>
          {editHeight}
          <p className="muted">{tape ? 'Enter any circumferences in cm. Keep the tape level and snug without squeezing.' :
            'These estimates assume an oval cross-section. Check them against a tape and discard poor scans.'}</p>
          <div className="body-fields">
            {bodySites.filter((site) => tape || draft[site]).map((site) =>
              <label key={site} className="field">
                <span>{BODY_SITES[site].label} (cm)</span>
                <input inputMode="decimal" readOnly={!tape} placeholder="—" value={draft[site] ?? ''}
                  onChange={(event) => setDraft({ ...draft, [site]: event.target.value })} />
              </label>,
            )}
          </div>
          {hasSide && <SideControl side={side} onChange={setSide} />}
          {invalid && <p className="warn">Check each circumference in centimetres.</p>}
        </section>
        <section className="card body-stack">
          <h3>Body fat estimate · optional</h3>
          <p className="muted">Relative Fat Mass uses height and waist at the top of your hip bones after a normal breath out. It was developed with tape measurements. LiDAR estimates add uncertainty.</p>
          {heightCm && waist ? <>
            <label className="body-opt-in">
              <input type="checkbox" checked={adult} onChange={(event) => { setAdult(event.target.checked); setEquation('') }} />
              I’m 20 or older and want a rough estimate.
            </label>
            {adult && <>
              <p>Choose the study equation to use.</p>
              <div className="unit-toggle">
                {(['men', 'women'] as const).map((key) =>
                  <button key={key} className={equation === key ? 'on' : ''} aria-pressed={equation === key}
                    onClick={() => setEquation(key)}>{key === 'men' ? 'Men' : 'Women'}</button>,
                )}
              </div>
              {equation && <div aria-live="polite">{fat !== null ?
                <p className="metric-value">≈ {fat}%</p> : <p className="warn">Check your height and waist. No estimate available.</p>}</div>}
              <p className="muted">This estimate can be off by several percentage points. It does not measure fat directly or guide medical decisions. The equation selection is not saved.</p>
            </>}
          </> : <p className="muted">Add both height and waist to make this available.</p>}
        </section>
        <button className="btn primary" disabled={invalid || heightError || !Object.keys(girthsCm).length}
          onClick={() => {
            saveBodyRecord({
              id: uid('body'), recordedAt: new Date().toISOString(), method: tape ? 'tape' : region,
              heightCm, weightKg: profile.bodyWeightKg, girthsCm, side: hasSide ? side : undefined,
              estimatedFatPercent: fat ?? undefined,
            })
            clear()
          }}>Save measurements</button>
        <button className="btn ghost" onClick={clear}>Discard measurements</button>
      </>}
    </div>
  )
}
