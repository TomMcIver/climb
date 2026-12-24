import { useMemo, useState } from 'react'
import { CATEGORIES, EXERCISES, getExercise } from '../data/exercises'
import { formatXp, formatWeight, kgToDisplay, displayToKg } from '../lib/format'
import { scoreSet } from '../lib/xp'
import { useGame } from '../state/GameContext'
import type { ExerciseCategory, LoggedSet } from '../types'
import { CloseIcon } from '../components/Icons'

interface TrainProps {
  onFinished: () => void
}

function Stepper({
  label,
  value,
  step,
  min = 0,
  onChange,
}: {
  label: string
  value: number
  step: number
  min?: number
  onChange: (value: number) => void
}) {
  return (
    <div className="stepper">
      <span>{label}</span>
      <div>
        <button type="button" onClick={() => onChange(Math.max(min, Math.round((value - step) * 10) / 10))} aria-label={`Decrease ${label}`}>
          −
        </button>
        <strong>{value}</strong>
        <button type="button" onClick={() => onChange(Math.round((value + step) * 10) / 10)} aria-label={`Increase ${label}`}>
          +
        </button>
      </div>
    </div>
  )
}

function SetEditor({
  exerciseId,
  set,
  bodyWeightKg,
  unit,
}: {
  exerciseId: string
  set: LoggedSet
  bodyWeightKg: number
  unit: 'kg' | 'lb'
}) {
  const { updateSet, removeSet } = useGame()
  const exercise = getExercise(exerciseId)
  const score = scoreSet(exercise, set, bodyWeightKg)
  const displayWeight = kgToDisplay(set.weightKg, unit)

  return (
    <div className="set-card">
      <div className="set-top">
        <span>Set</span>
        <strong>+{score.xp} XP</strong>
        <button type="button" className="icon-btn" onClick={() => removeSet(exerciseId, set.id)} aria-label="Remove set">
          <CloseIcon />
        </button>
      </div>
      <div className="set-controls">
        {(exercise.kind === 'reps' || exercise.kind === 'weighted') && (
          <Stepper label="Reps" value={set.reps} step={1} onChange={(reps) => updateSet(exerciseId, set.id, { reps })} />
        )}
        {exercise.kind === 'weighted' && (
          <Stepper
            label={unit}
            value={displayWeight}
            step={unit === 'kg' ? 2.5 : 5}
            onChange={(value) => updateSet(exerciseId, set.id, { weightKg: displayToKg(value, unit) })}
          />
        )}
        {exercise.kind === 'timed' && (
          <Stepper label="Sec" value={set.seconds} step={5} onChange={(seconds) => updateSet(exerciseId, set.id, { seconds })} />
        )}
        {exercise.kind === 'cardio' && (
          <Stepper label="Min" value={set.minutes} step={1} onChange={(minutes) => updateSet(exerciseId, set.id, { minutes })} />
        )}
      </div>
    </div>
  )
}

export function Train({ onFinished }: TrainProps) {
  const game = useGame()
  const profile = game.state.profile
  const session = game.state.activeSession
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<ExerciseCategory | 'all'>('all')
  const [picking, setPicking] = useState(!session || session.exercises.length === 0)

  const filtered = useMemo(() => {
    return EXERCISES.filter((exercise) => {
      const matchesCategory = category === 'all' || exercise.category === category
      const matchesQuery = exercise.name.toLowerCase().includes(query.trim().toLowerCase())
      return matchesCategory && matchesQuery
    })
  }, [category, query])

  if (!profile) return null

  if (!session) {
    return (
      <div className="screen">
        <header className="topbar">
          <div>
            <p className="eyebrow">Train</p>
            <h2>Ready when you are</h2>
          </div>
        </header>
        <section className="card empty-card">
          <h3>One workout. One XP total.</h3>
          <p>Log the moves you actually did. Climb scores the work, your weight, and the effort, then shows XP.</p>
          <button
            className="btn primary"
            onClick={() => {
              game.startSession()
              setPicking(true)
            }}
          >
            Start workout
          </button>
        </section>
      </div>
    )
  }

  return (
    <div className="screen train-screen">
      <header className="topbar">
        <div>
          <p className="eyebrow">Live session</p>
          <h2>{formatXp(game.liveXp)} XP</h2>
        </div>
        <button className="ghost-chip" onClick={() => setPicking((value) => !value)}>
          {picking ? 'Session' : 'Add move'}
        </button>
      </header>

      {picking ? (
        <>
          <input
            className="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search push-ups, squats, runs..."
          />
          <div className="chip-row">
            {CATEGORIES.map((item) => (
              <button key={item.id} className={category === item.id ? 'chip on' : 'chip'} onClick={() => setCategory(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
          <ul className="exercise-list">
            {filtered.map((exercise) => {
              const added = session.exercises.some((block) => block.exerciseId === exercise.id)
              return (
                <li key={exercise.id}>
                  <div>
                    <strong>{exercise.name}</strong>
                    <p>{exercise.hint}</p>
                  </div>
                  <button
                    className={added ? 'chip on' : 'chip'}
                    onClick={() => {
                      game.addExercise(exercise.id)
                      setPicking(false)
                    }}
                  >
                    {added ? 'Added' : 'Add'}
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      ) : (
        <>
          {session.exercises.length === 0 && (
            <section className="card empty-card">
              <p>Add a move to start earning XP.</p>
              <button className="btn primary" onClick={() => setPicking(true)}>
                Choose exercise
              </button>
            </section>
          )}
          {session.exercises.map((block) => {
            const exercise = getExercise(block.exerciseId)
            return (
              <section className="card" key={block.exerciseId}>
                <div className="section-head">
                  <div>
                    <h3>{exercise.name}</h3>
                    <span>{exercise.hint}</span>
                  </div>
                  <button className="text-btn" onClick={() => game.removeExercise(block.exerciseId)}>
                    Remove
                  </button>
                </div>
                {block.sets.map((set) => (
                  <SetEditor
                    key={set.id}
                    exerciseId={block.exerciseId}
                    set={set}
                    bodyWeightKg={profile.bodyWeightKg}
                    unit={profile.unit}
                  />
                ))}
                <button className="btn secondary" onClick={() => game.addSet(block.exerciseId)}>
                  Add set
                </button>
              </section>
            )
          })}
          <p className="muted center">Body weight in play: {formatWeight(profile.bodyWeightKg, profile.unit)}</p>
        </>
      )}

      <div className="session-bar">
        <button className="btn ghost" onClick={game.discardSession}>
          Discard
        </button>
        <button
          className="btn primary"
          disabled={game.liveXp <= 0}
          onClick={() => {
            const result = game.finishSession()
            if (result) onFinished()
          }}
        >
          Finish workout
        </button>
      </div>
    </div>
  )
}
