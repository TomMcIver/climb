import { useState } from 'react'
import { displayToKg, formatWeight, kgToDisplay, readHeight } from '../lib/format'
import { useGame } from '../state/GameContext'
import type { UnitSystem } from '../types'

export function XpSheet({ onClose }: { onClose: () => void }) {
  return (
    <div className="overlay" onClick={onClose}>
      <div className="result-sheet" onClick={(event) => event.stopPropagation()}>
        <p className="eyebrow">The score</p>
        <h1>XP is the number</h1>
        <p className="lede">
          Every set becomes XP. Climb looks at the move, your reps or time, the weight on the bar, your body weight, and the effort of the work. That effort includes the energy cost of the set, folded into the same XP total.
        </p>
        <ul className="breakdown">
          <li>
            <span>Movement</span>
            <strong>Reps, load, holds</strong>
          </li>
          <li>
            <span>Effort</span>
            <strong>Harder work pays more</strong>
          </li>
          <li>
            <span>Body weight</span>
            <strong>Scales the same moves</strong>
          </li>
          <li>
            <span>Quests + streak</span>
            <strong>Bonus XP</strong>
          </li>
        </ul>
        <button className="btn primary" onClick={onClose}>
          Got it
        </button>
      </div>
    </div>
  )
}

export function ProfileSheet({ onClose }: { onClose: () => void }) {
  const { state, saveProfile, resetGame } = useGame()
  const profile = state.profile
  const [name, setName] = useState(profile?.name ?? '')
  const [unit, setUnit] = useState<UnitSystem>(profile?.unit ?? 'kg')
  const [weight, setWeight] = useState(profile ? String(kgToDisplay(profile.bodyWeightKg, profile.unit)) : '75')
  const [height, setHeight] = useState(String(profile?.heightCm ?? ''))
  const heightCm = readHeight(height)
  const value = Number(weight.replace(',', '.'))
  const invalid = !name.trim() || !Number.isFinite(value) || value <= 0 || (!!height.trim() && !heightCm)

  if (!profile) return null

  function save() {
    if (!profile || invalid) return
    saveProfile({
      ...profile,
      name: name.trim(),
      unit,
      bodyWeightKg: displayToKg(value, unit),
      heightCm,
    })
    onClose()
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="result-sheet" onClick={(event) => event.stopPropagation()}>
        <p className="eyebrow">Profile</p>
        <h1>{profile.name}</h1>
        <p className="lede">Current scale: {formatWeight(profile.bodyWeightKg, profile.unit)}. Update it when your weight changes so XP stays fair.</p>
        <label className="field">
          <span>Name</span>
          <input value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <div className="unit-toggle">
          <button
            className={unit === 'kg' ? 'on' : ''}
            onClick={() => {
              const kg = displayToKg(value || 0, unit)
              setUnit('kg')
              setWeight(String(kgToDisplay(kg, 'kg')))
            }}
          >
            kg
          </button>
          <button
            className={unit === 'lb' ? 'on' : ''}
            onClick={() => {
              const kg = displayToKg(value || 0, unit)
              setUnit('lb')
              setWeight(String(kgToDisplay(kg, 'lb')))
            }}
          >
            lb
          </button>
        </div>
        <label className="field">
          <span>Body weight</span>
          <input inputMode="decimal" value={weight} onChange={(event) => setWeight(event.target.value)} />
        </label>
        <label className="field">
          <span>Height in cm · optional</span>
          <input inputMode="decimal" value={height} onChange={(event) => setHeight(event.target.value)} />
        </label>
        {height.trim() && !heightCm && <p className="warn">Check your height in centimetres.</p>}
        <button className="btn primary" disabled={invalid} onClick={save}>
          Save
        </button>
        <button
          className="btn ghost"
          onClick={() => {
            if (window.confirm('Reset Climb and clear workouts, body measurements, meals, and imported Health data?')) {
              resetGame()
              onClose()
            }
          }}
        >
          Reset all data
        </button>
      </div>
    </div>
  )
}
