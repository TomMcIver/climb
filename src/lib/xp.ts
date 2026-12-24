import { getExercise } from '../data/exercises'
import type { Exercise, LoggedSet, SessionExercise, XpBreakdown } from '../types'

export interface SetScore {
  xp: number
  movementXp: number
  effortXp: number
  workKg: number
  kcal: number
}

function durationMinutes(exercise: Exercise, set: LoggedSet): number {
  if (exercise.kind === 'cardio') return Math.max(0, set.minutes)
  if (exercise.kind === 'timed') return Math.max(0, set.seconds) / 60
  const secondsPerRep = exercise.kind === 'weighted' ? 4 : 3
  return (Math.max(0, set.reps) * secondsPerRep) / 60
}

/** Mechanical work in kilogram-equivalents. Body weight scales bodyweight moves and loaded lifts. */
export function workKg(exercise: Exercise, set: LoggedSet, bodyWeightKg: number): number {
  const body = Math.max(30, bodyWeightKg)
  if (exercise.kind === 'reps') {
    return Math.max(0, set.reps) * body * exercise.loadShare * exercise.factor
  }
  if (exercise.kind === 'weighted') {
    const load = Math.max(0, set.weightKg) + body * exercise.loadShare
    return Math.max(0, set.reps) * load * exercise.factor
  }
  if (exercise.kind === 'timed') {
    return (Math.max(0, set.seconds) / 3) * body * exercise.loadShare * exercise.factor
  }
  return Math.max(0, set.minutes) * body * exercise.factor * 0.92
}

/** Internal energy estimate. Folded into XP and never shown as the score. */
export function estimateKcal(exercise: Exercise, set: LoggedSet, bodyWeightKg: number): number {
  const minutes = durationMinutes(exercise, set)
  const body = Math.max(30, bodyWeightKg)
  return (exercise.met * 3.5 * body * minutes) / 200
}

export function scoreSet(exercise: Exercise, set: LoggedSet, bodyWeightKg: number): SetScore {
  const work = workKg(exercise, set, bodyWeightKg)
  const kcal = estimateKcal(exercise, set, bodyWeightKg)
  const movementXp = work / 26
  const effortXp = kcal * 0.9
  const raw = movementXp + effortXp
  const xp = raw <= 0 ? 0 : Math.max(1, Math.round(raw))
  return { xp, movementXp, effortXp, workKg: work, kcal }
}

export function scoreSessionExercises(
  exercises: SessionExercise[],
  bodyWeightKg: number,
): { xp: number; movement: number; effort: number; sets: number } {
  let movement = 0
  let effort = 0
  let sets = 0
  for (const block of exercises) {
    const exercise = getExercise(block.exerciseId)
    for (const set of block.sets) {
      const score = scoreSet(exercise, set, bodyWeightKg)
      if (score.xp <= 0) continue
      movement += score.movementXp
      effort += score.effortXp
      sets += 1
    }
  }
  return {
    xp: Math.round(movement + effort),
    movement: Math.round(movement),
    effort: Math.round(effort),
    sets,
  }
}

export function streakBonus(baseXp: number, streakDays: number): number {
  if (baseXp <= 0 || streakDays < 2) return 0
  const rate = Math.min(0.2, (streakDays - 1) * 0.04)
  return Math.round(baseXp * rate)
}

export function finishBonus(setCount: number): number {
  if (setCount <= 0) return 0
  return 12 + Math.min(18, setCount)
}

export function buildBreakdown(
  exercises: SessionExercise[],
  bodyWeightKg: number,
  streakDays: number,
  questXp: number,
): { xp: number; breakdown: XpBreakdown } {
  const scored = scoreSessionExercises(exercises, bodyWeightKg)
  const finish = finishBonus(scored.sets)
  const streak = streakBonus(scored.xp, streakDays)
  const breakdown: XpBreakdown = {
    movement: scored.movement,
    effort: scored.effort,
    streak,
    quests: questXp,
    finish,
  }
  const xp = breakdown.movement + breakdown.effort + breakdown.streak + breakdown.quests + breakdown.finish
  return { xp, breakdown }
}

export function emptySet(exercise: Exercise): LoggedSet {
  return {
    id: `set_${Math.random().toString(36).slice(2, 9)}`,
    reps: exercise.kind === 'reps' || exercise.kind === 'weighted' ? 8 : 0,
    weightKg: exercise.kind === 'weighted' ? 40 : 0,
    seconds: exercise.kind === 'timed' ? 30 : 0,
    minutes: exercise.kind === 'cardio' ? 10 : 0,
  }
}
