import { useState } from 'react'
import { displayToKg, kgToDisplay, readHeight } from '../lib/format'
import { useGame } from '../state/GameContext'
import type { UnitSystem } from '../types'

export function Onboarding() {
  const { saveProfile } = useGame()
  const [step, setStep] = useState(0)
  const [name, setName] = useState('')
  const [unit, setUnit] = useState<UnitSystem>('kg')
  const [weight, setWeight] = useState('75')
  const [height, setHeight] = useState('')

  const weightValue = Number(weight.replace(',', '.'))
  const heightCm = readHeight(height)
  const canFinish = name.trim().length > 0 && Number.isFinite(weightValue) && weightValue > 0 &&
    (!height.trim() || heightCm !== undefined)

  function changeUnit(next: UnitSystem) {
    if (unit === next) return
    if (weightValue > 0) setWeight(String(kgToDisplay(displayToKg(weightValue, unit), next)))
    setUnit(next)
  }

  function finish() {
    if (!canFinish) return
    saveProfile({
      name: name.trim(),
      unit,
      bodyWeightKg: displayToKg(weightValue, unit),
      heightCm,
      createdAt: new Date().toISOString(),
    })
  }

  return (
    <div className={`onboard ${step === 0 ? 'art-onboard' : ''}`}>
      {step === 0 && <img className="onboard-art" src="/art/duo.jpg" alt="" />}
      <div className="onboard-copy">
        <p className="eyebrow">Climb</p>
        {step === 0 && (
          <>
            <h1>
              Train like
              <br />
              a <span>game</span>
            </h1>
            <p className="lede">
              Push-ups, weights, runs, and holds all become one number: XP. Your body weight and the work you do are already inside that score.
            </p>
            <button className="btn primary" onClick={() => setStep(1)}>
              Create hunter
            </button>
          </>
        )}

        {step === 1 && (
          <>
            <h1>
              What should
              <br />
              we call you?
            </h1>
            <label className="field">
              <span>Name</span>
              <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" autoFocus />
            </label>
            <button className="btn primary" disabled={!name.trim()} onClick={() => setStep(2)}>
              Continue
            </button>
          </>
        )}

        {step === 2 && (
          <>
            <h1>
              Your weight
              <br />
              sets the scale
            </h1>
            <p className="lede">Weight affects workout XP. Height helps check the fit of a full-body scan.</p>
            <div className="unit-toggle" role="group" aria-label="Units">
              <button className={unit === 'kg' ? 'on' : ''} onClick={() => changeUnit('kg')}>
                kg
              </button>
              <button className={unit === 'lb' ? 'on' : ''} onClick={() => changeUnit('lb')}>
                lb
              </button>
            </div>
            <label className="field">
              <span>Body weight</span>
              <input
                inputMode="decimal"
                value={weight}
                onChange={(event) => setWeight(event.target.value)}
                placeholder={unit === 'kg' ? '75' : '165'}
              />
            </label>
            <label className="field">
              <span>Height in cm · optional</span>
              <input inputMode="decimal" value={height} onChange={(event) => setHeight(event.target.value)} placeholder="e.g. 175" />
            </label>
            {height.trim() && !heightCm && <p className="warn">Check your height in centimetres.</p>}
            <button className="btn primary" disabled={!canFinish} onClick={finish}>
              Enter the climb
            </button>
          </>
        )}
      </div>
    </div>
  )
}
