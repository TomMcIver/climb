import { useState } from 'react'
import { displayToKg } from '../lib/format'
import { useGame } from '../state/GameContext'
import type { UnitSystem } from '../types'

export function Onboarding() {
  const { saveProfile } = useGame()
  const [step, setStep] = useState(0)
  const [name, setName] = useState('')
  const [unit, setUnit] = useState<UnitSystem>('kg')
  const [weight, setWeight] = useState('75')

  const weightValue = Number(weight)
  const canFinish = name.trim().length > 0 && Number.isFinite(weightValue) && weightValue > 0

  function finish() {
    if (!canFinish) return
    saveProfile({
      name: name.trim(),
      unit,
      bodyWeightKg: displayToKg(weightValue, unit),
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
              Level up
              <br />
              in <span>real life</span>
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
            <p className="lede">XP uses body weight so the same push-ups or run count fairly. The number you train against is XP.</p>
            <div className="unit-toggle" role="group" aria-label="Units">
              <button className={unit === 'kg' ? 'on' : ''} onClick={() => setUnit('kg')}>
                kg
              </button>
              <button className={unit === 'lb' ? 'on' : ''} onClick={() => setUnit('lb')}>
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
            <button className="btn primary" disabled={!canFinish} onClick={finish}>
              Enter the climb
            </button>
          </>
        )}
      </div>
    </div>
  )
}
