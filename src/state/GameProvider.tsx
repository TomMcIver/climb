import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { getExercise } from '../data/exercises'
import { uid } from '../lib/format'
import { currentStreak, seasonXp, totalXp } from '../lib/progress'
import { newlyCompletedQuestXp, questProgress } from '../lib/quests'
import { EMPTY_STATE, hasUnsavedChanges, loadState, saveState, subscribeToSaves } from '../lib/storage'
import { buildBreakdown, emptySet, scoreSessionExercises } from '../lib/xp'
import type { ActiveSession, SessionExercise, WorkoutSession } from '../types'
import { GameContext, type FinishResult, type GameContextValue } from './GameContext'

function updateActive(
  session: ActiveSession,
  exerciseId: string,
  updater: (block: SessionExercise) => SessionExercise | null,
): ActiveSession {
  const exercises = session.exercises
    .map((block) => (block.exerciseId === exerciseId ? updater(block) : block))
    .filter((block): block is SessionExercise => block !== null)
  return { ...session, exercises }
}

export function GameProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(loadState)
  const previous = useRef(state)
  const unsaved = useSyncExternalStore(subscribeToSaves, hasUnsavedChanges)
  const [lastResult, setLastResult] = useState<FinishResult | null>(null)

  useEffect(() => {
    if (previous.current === state) return
    previous.current = state
    saveState(state)
  }, [state])

  const value = useMemo<GameContextValue>(() => {
    const bodyWeightKg = state.profile?.bodyWeightKg ?? 75
    const streak = currentStreak(state.sessions)
    const quests = questProgress(state.sessions)
    const live = state.activeSession
      ? scoreSessionExercises(state.activeSession.exercises, bodyWeightKg).xp
      : 0

    return {
      state,
      totalXp: totalXp(state.sessions),
      seasonXp: seasonXp(state.sessions),
      streak,
      quests,
      liveXp: live,
      lastResult,
      clearResult: () => setLastResult(null),
      startSession: () => {
        setState((current) => {
          if (current.activeSession) return current
          return {
            ...current,
            activeSession: { id: uid('session'), startedAt: new Date().toISOString(), exercises: [] },
          }
        })
      },
      addExercise: (exerciseId) => {
        setState((current) => {
          if (!current.activeSession) return current
          if (current.activeSession.exercises.some((block) => block.exerciseId === exerciseId)) return current
          const exercise = getExercise(exerciseId)
          return {
            ...current,
            activeSession: {
              ...current.activeSession,
              exercises: [...current.activeSession.exercises, { exerciseId, sets: [emptySet(exercise)] }],
            },
          }
        })
      },
      removeExercise: (exerciseId) => {
        setState((current) => {
          if (!current.activeSession) return current
          return {
            ...current,
            activeSession: updateActive(current.activeSession, exerciseId, () => null),
          }
        })
      },
      addSet: (exerciseId) => {
        setState((current) => {
          if (!current.activeSession) return current
          const exercise = getExercise(exerciseId)
          return {
            ...current,
            activeSession: updateActive(current.activeSession, exerciseId, (block) => {
              const previous = block.sets[block.sets.length - 1] ?? emptySet(exercise)
              return { ...block, sets: [...block.sets, { ...previous, id: uid('set') }] }
            }),
          }
        })
      },
      updateSet: (exerciseId, setId, patch) => {
        setState((current) => {
          if (!current.activeSession) return current
          return {
            ...current,
            activeSession: updateActive(current.activeSession, exerciseId, (block) => ({
              ...block,
              sets: block.sets.map((set) => (set.id === setId ? { ...set, ...patch } : set)),
            })),
          }
        })
      },
      removeSet: (exerciseId, setId) => {
        setState((current) => {
          if (!current.activeSession) return current
          return {
            ...current,
            activeSession: updateActive(current.activeSession, exerciseId, (block) => {
              const sets = block.sets.filter((set) => set.id !== setId)
              return sets.length === 0 ? null : { ...block, sets }
            }),
          }
        })
      },
      discardSession: () => {
        setState((current) => ({ ...current, activeSession: null }))
      },
      finishSession: () => {
        if (!state.profile || !state.activeSession) return null
        const scoredSets = scoreSessionExercises(state.activeSession.exercises, state.profile.bodyWeightKg)
        if (scoredSets.sets === 0) return null

        const endedAt = new Date().toISOString()
        const draft: WorkoutSession = {
          id: state.activeSession.id,
          startedAt: state.activeSession.startedAt,
          endedAt,
          exercises: state.activeSession.exercises,
          xp: 0,
          breakdown: { movement: 0, effort: 0, streak: 0, quests: 0, finish: 0 },
          bodyWeightKg: state.profile.bodyWeightKg,
        }
        const provisional = [...state.sessions, draft]
        const questGain = newlyCompletedQuestXp(state.sessions, provisional, state.claimedQuestIds)
        const streakAfter = currentStreak(provisional)
        const scored = buildBreakdown(
          state.activeSession.exercises,
          state.profile.bodyWeightKg,
          streakAfter,
          questGain.xp,
        )
        const session: WorkoutSession = { ...draft, xp: scored.xp, breakdown: scored.breakdown }
        const beforeLevel = totalXp(state.sessions)
        const afterSessions = [...state.sessions, session]
        const result: FinishResult = {
          session,
          leveledFrom: beforeLevel,
          leveledTo: totalXp(afterSessions),
          questIds: questGain.ids,
        }
        setState((current) => ({
          ...current,
          sessions: [...current.sessions, session],
          activeSession: null,
          claimedQuestIds: [...current.claimedQuestIds, ...questGain.ids],
        }))
        setLastResult(result)
        return result
      },
      saveProfile: (profile) => {
        setState((current) => ({ ...current, profile }))
      },
      saveBodyRecord: (record) => {
        setState((current) => ({
          ...current,
          profile: current.profile && record.heightCm ? { ...current.profile, heightCm: record.heightCm } : current.profile,
          bodyRecords: [record, ...current.bodyRecords],
        }))
      },
      deleteBodyRecord: (id) => {
        setState((current) => ({ ...current, bodyRecords: current.bodyRecords.filter((record) => record.id !== id) }))
      },
      logMeal: (meal) => {
        setState((current) => ({ ...current, meals: [meal, ...current.meals] }))
      },
      deleteMeal: (mealId) => {
        setState((current) => ({ ...current, meals: current.meals.filter((meal) => meal.id !== mealId) }))
      },
      saveHealth: (health) => {
        setState((current) => ({ ...current, health }))
      },
      applyHealthWeight: () => {
        setState((current) => {
          if (!current.profile || !current.health?.latestWeight) return current
          return {
            ...current,
            profile: { ...current.profile, bodyWeightKg: current.health.latestWeight.kg },
          }
        })
      },
      resetGame: () => {
        setLastResult(null)
        setState({ ...EMPTY_STATE })
      },
    }
  }, [state, lastResult])

  return <GameContext.Provider value={value}>
    {children}
    {unsaved && <div className="save-warning" role="alert">
      <span>Changes not saved. Check device storage before closing Climb.</span>
      <button className="ghost-chip" onClick={() => saveState(state)}>Retry save</button>
    </div>}
  </GameContext.Provider>
}
