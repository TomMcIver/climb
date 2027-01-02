import { useEffect, useState } from 'react'
import { formatDay, formatTime, todayKey } from '../lib/format'
import { parseHealthFile } from '../lib/healthImport'
import { healthAccessLabel, nativeBridge } from '../lib/native'
import { mealTotals, methodLabel } from '../lib/meal'
import { useGame } from '../state/GameContext'
import { Scanner } from './Scanner'

export function Fuel() {
  const { state, saveHealth, applyHealthWeight, deleteMeal } = useGame()
  const [scannerOpen, setScannerOpen] = useState(false)
  const [healthError, setHealthError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const profile = state.profile
  const [today, setToday] = useState(() => todayKey())
  const [chosenDay, setChosenDay] = useState('')
  useEffect(() => {
    const refresh = () => setToday(todayKey())
    const interval = window.setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  const days = [...new Set(state.meals.map((meal) => todayKey(new Date(meal.eatenAt))))].filter((day) => day !== today)
  const day = days.includes(chosenDay) ? chosenDay : today
  const meals = state.meals.filter((meal) => todayKey(new Date(meal.eatenAt)) === day)
  const totals = mealTotals(meals.flatMap((meal) => meal.items))

  function openScanner() {
    setToday(todayKey())
    setChosenDay('')
    setScannerOpen(true)
  }

  const health = state.health
  const liveHealth = nativeBridge()?.readHealth
  const recentDays = health?.days.slice(-7) ?? []
  const latestDay = recentDays[recentDays.length - 1]
  const healthWeightKg = health?.latestWeight?.kg
  const usingHealthWeight =
    profile != null && healthWeightKg != null && Math.abs(profile.bodyWeightKg - healthWeightKg) < 0.05

  async function importHealth(file: File) {
    setBusy(true)
    setHealthError(null)
    try {
      saveHealth(await parseHealthFile(file))
    } catch (error) {
      setHealthError(error instanceof Error ? error.message : 'Could not read that Health export.')
    } finally {
      setBusy(false)
    }
  }

  async function readLiveHealth() {
    const bridge = nativeBridge()
    if (!bridge?.readHealth) return
    setBusy(true)
    setHealthError(null)
    try {
      saveHealth(await bridge.readHealth())
    } catch (error) {
      setHealthError(error instanceof Error ? error.message : 'Apple Health did not return data.')
    } finally {
      setBusy(false)
    }
  }

  if (!profile) return null

  return (
    <>
    <div className="screen fuel-screen" inert={scannerOpen}>
      <header className="topbar">
        <div>
          <p className="eyebrow">Fuel</p>
          <h2>Meals</h2>
        </div>
        <button className="ghost-chip" onClick={openScanner}>
          Scan
        </button>
      </header>

      <section className="hero-card compact">
        <div className="section-head">
          <p className="eyebrow">{day === today ? 'Today' : 'Daily totals'}</p>
          {days.length > 0 && <select className="meal-day" aria-label="Meal history date" value={day}
            onChange={(event) => setChosenDay(event.target.value === today ? '' : event.target.value)}>
            <option value={today}>Today</option>
            {days.map((key) => <option key={key} value={key}>{key}</option>)}
          </select>}
        </div>
        <h1>{Math.round(totals.kcal)} kcal</h1>
        <p className="lede">
          {totals.kcalLow !== totals.kcalHigh
            ? `Range ${Math.round(totals.kcalLow)}–${Math.round(totals.kcalHigh)} kcal. `
            : ''}
          {Math.round(totals.grams)} g food
        </p>
        <div className="meal-macros">
          <span>{Math.round(totals.protein)} g protein</span>
          <span>{Math.round(totals.carb)} g carbs</span>
          <span>{Math.round(totals.fat)} g fat</span>
        </div>
      </section>

      <button className="btn primary" onClick={openScanner}>
        {day === today ? 'Measure a meal' : 'Log a meal for today'}
      </button>

      <section className="card">
        <div className="section-head">
          <h3>{day === today ? 'Logged today' : 'Logged meals'}</h3>
          <span>{meals.length}</span>
        </div>
        {meals.length === 0 ? (
          <p className="muted">Nothing logged yet. Pick a food to weigh or measure your first portion.</p>
        ) : (
          <ul className="history-list">
            {meals.map((meal) => (
              <li key={meal.id}>
                <details className="meal-log">
                  <summary>
                    <strong>{meal.title}</strong>
                    <p>{formatTime(meal.eatenAt)} · {mealTotals(meal.items).kcal} kcal</p>
                  </summary>
                  {meal.items.map((item) => <div className="meal-item" key={item.id}>
                    <strong>{item.name}</strong>
                    <p>{methodLabel[item.method]} · {item.grams} g
                      {item.gramsLow !== item.gramsHigh && ` (${item.gramsLow}–${item.gramsHigh} g)`}
                      {item.volumeCm3 != null && ` · ${item.volumeCm3} cm³`}</p>
                    <p>{item.kcal} kcal · {item.protein} g protein · {item.carb} g carbs · {item.fat} g fat</p>
                  </div>)}
                  <button className="text-btn" onClick={() => {
                    if (window.confirm('Delete this meal and its portions?')) deleteMeal(meal.id)
                  }}>
                    Delete
                  </button>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <div className="section-head">
          <h3>Apple Health</h3>
          <span>{healthAccessLabel()}</span>
        </div>
        <p className="muted">
          {liveHealth ? 'Read your latest weight, today’s steps and active energy, and up to five workouts. Climb only reads what you share.' :
            'In Health, tap your picture, choose Export All Health Data and import the ZIP here.'}
          {' '}Choose Use for XP to apply your weight. Steps and workouts stay separate from logged sets.
        </p>
        <div className="chip-row">
          <label className="btn ghost file-btn">
            {busy ? 'Reading…' : 'Import Health export'}
            <input
              type="file"
              disabled={busy}
              accept=".zip,.xml,application/zip,application/x-zip-compressed,text/xml,application/xml,application/octet-stream"
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) void importHealth(file)
              }}
            />
          </label>
          {liveHealth && (
            <button className="btn ghost" disabled={busy} onClick={() => void readLiveHealth()}>
              Read Apple Health
            </button>
          )}
        </div>
        {healthError && <p className="warn">{healthError}</p>}
        {health && (
          <div className="health-summary">
            <p className="muted">{health.source === 'native' ? 'Read' : 'Imported'} {formatDay(health.importedAt)} · {health.recordCount} records</p>
            {health.latestWeight && (
              <div className="health-weight">
                <div>
                  <strong>{health.latestWeight.kg.toFixed(1)} kg</strong>
                  <p>Latest Health weight, {health.latestWeight.day || formatDay(health.latestWeight.at)}</p>
                </div>
                <button className="btn ghost" disabled={usingHealthWeight} onClick={applyHealthWeight}>
                  {usingHealthWeight ? `Using ${health.latestWeight.kg.toFixed(1)} kg` : 'Use for XP'}
                </button>
                {usingHealthWeight && <p className="muted">Workout XP now uses this Health weight.</p>}
              </div>
            )}
            {latestDay && (
              <p>
                {latestDay.day} · {latestDay.steps === null ? '—' : Math.round(latestDay.steps).toLocaleString('en-US')} steps · {latestDay.activeKcal === null ? '—' : Math.round(latestDay.activeKcal)} active kcal
              </p>
            )}
            {health.workouts.length > 0 && (
              <ul className="history-list">
                {health.workouts.slice(0, 5).map((workout) => (
                  <li key={`${workout.start}-${workout.activity}`}>
                    <div>
                      <strong>{workout.activity}</strong>
                      <p>
                        {workout.day || formatDay(workout.start)} · {Math.round(workout.minutes)} min
                      </p>
                    </div>
                    <strong>{workout.energyKcal != null ? `${Math.round(workout.energyKcal)} kcal` : '—'}</strong>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

    </div>
    {scannerOpen && <Scanner onClose={() => setScannerOpen(false)} />}
    </>
  )
}
