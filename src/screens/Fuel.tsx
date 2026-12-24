import { useMemo, useState } from 'react'
import { formatDay, formatTime, todayKey } from '../lib/format'
import { parseHealthFile } from '../lib/healthImport'
import { healthAccessLabel, nativeBridge } from '../lib/native'
import { useGame } from '../state/GameContext'
import { Scanner } from './Scanner'

export function Fuel() {
  const { state, saveHealth, applyHealthWeight, deleteMeal } = useGame()
  const [scannerOpen, setScannerOpen] = useState(false)
  const [healthError, setHealthError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const profile = state.profile
  const today = todayKey()

  const todaysMeals = state.meals.filter((meal) => todayKey(new Date(meal.eatenAt)) === today)
  const totals = useMemo(() => {
    return todaysMeals.reduce(
      (sum, meal) => {
        for (const item of meal.items) {
          sum.kcal += item.kcal
          sum.kcalLow += item.kcalLow
          sum.kcalHigh += item.kcalHigh
          sum.protein += item.protein
          sum.grams += item.grams
        }
        return sum
      },
      { kcal: 0, kcalLow: 0, kcalHigh: 0, protein: 0, grams: 0 },
    )
  }, [todaysMeals])

  const health = state.health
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
    <div className="screen fuel-screen">
      <header className="topbar">
        <div>
          <p className="eyebrow">Fuel</p>
          <h2>Meals</h2>
        </div>
        <button className="ghost-chip" onClick={() => setScannerOpen(true)}>
          Scan
        </button>
      </header>

      <section className="hero-card compact">
        <p className="eyebrow">Today</p>
        <h1>{Math.round(totals.kcal)} kcal</h1>
        <p className="lede">
          {totals.kcalLow !== totals.kcalHigh
            ? `Range ${Math.round(totals.kcalLow)}–${Math.round(totals.kcalHigh)} kcal. `
            : ''}
          {Math.round(totals.protein)} g protein · {Math.round(totals.grams)} g food
        </p>
      </section>

      <button className="btn primary" onClick={() => setScannerOpen(true)}>
        Measure a meal
      </button>

      <section className="card">
        <div className="section-head">
          <h3>Logged today</h3>
          <span>{todaysMeals.length}</span>
        </div>
        {todaysMeals.length === 0 ? (
          <p className="muted">Nothing logged yet. Weigh the food, or measure the plate, top, and side.</p>
        ) : (
          <ul className="history-list">
            {todaysMeals.map((meal) => (
              <li key={meal.id}>
                <div>
                  <strong>{meal.title}</strong>
                  <p>
                    {formatTime(meal.eatenAt)} · {meal.items.map((item) => `${item.grams} g`).join(' · ')}
                  </p>
                </div>
                <div className="meal-side">
                  <strong>{meal.items.reduce((sum, item) => sum + item.kcal, 0)}</strong>
                  <button className="text-btn" onClick={() => deleteMeal(meal.id)}>
                    Delete
                  </button>
                </div>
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
          On iPhone, open Health, tap your picture, then Export All Health Data. Save the zip, then import it here. Body weight from Health is what workout XP uses. Steps and workouts stay on this screen. Workout XP still comes from the sets you log, because Health does not include reps and load.
        </p>
        <div className="chip-row">
          <label className="btn ghost file-btn">
            {busy ? 'Reading…' : 'Import Health export'}
            <input
              type="file"
              accept=".zip,.xml,application/zip,application/x-zip-compressed,text/xml,application/xml,application/octet-stream"
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) void importHealth(file)
              }}
            />
          </label>
          {nativeBridge()?.readHealth && (
            <button className="btn ghost" onClick={() => void readLiveHealth()}>
              Read Apple Health
            </button>
          )}
        </div>
        {healthError && <p className="warn">{healthError}</p>}
        {health && (
          <div className="health-summary">
            <p className="muted">Imported {formatDay(health.importedAt)} · {health.recordCount} records</p>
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
                {latestDay.day}: {Math.round(latestDay.steps).toLocaleString('en-US')} steps · {Math.round(latestDay.activeKcal)} active kcal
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

      {scannerOpen && <Scanner onClose={() => setScannerOpen(false)} />}
    </div>
  )
}
