import { getExercise } from '../data/exercises'
import type { StatKey, WorkoutSession } from '../types'
import { todayKey } from './format'
import { scoreSet } from './xp'

export const STAT_META: { key: StatKey; label: string; blurb: string }[] = [
  { key: 'strength', label: 'Strength', blurb: 'Lifts, push-ups, pull-ups, squats' },
  { key: 'endurance', label: 'Endurance', blurb: 'Runs, rides, ropes, long efforts' },
  { key: 'power', label: 'Power', blurb: 'Deadlifts, burpees, explosive work' },
  { key: 'mobility', label: 'Mobility', blurb: 'Stretching and controlled movement' },
  { key: 'discipline', label: 'Discipline', blurb: 'Holds, showing up, finishing quests' },
]

export function totalXp(sessions: WorkoutSession[]): number {
  return sessions.reduce((sum, session) => sum + session.xp, 0)
}

export function seasonXp(sessions: WorkoutSession[], month = todayKey().slice(0, 7)): number {
  return sessions
    .filter((session) => session.endedAt.slice(0, 7) === month)
    .reduce((sum, session) => sum + session.xp, 0)
}

export function trainedDays(sessions: WorkoutSession[]): string[] {
  return [...new Set(sessions.map((session) => todayKey(new Date(session.endedAt))))].sort()
}

export function currentStreak(sessions: WorkoutSession[], today = todayKey()): number {
  const days = new Set(trainedDays(sessions))
  if (days.size === 0) return 0
  const cursor = new Date(`${today}T12:00:00`)
  if (!days.has(today)) {
    cursor.setDate(cursor.getDate() - 1)
  }
  let streak = 0
  while (days.has(todayKey(cursor))) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return streak
}

export function statScores(sessions: WorkoutSession[]): Record<StatKey, number> {
  const scores: Record<StatKey, number> = {
    strength: 0,
    endurance: 0,
    power: 0,
    mobility: 0,
    discipline: 0,
  }
  for (const session of sessions) {
    scores.discipline += 8
    for (const block of session.exercises) {
      const exercise = getExercise(block.exerciseId)
      for (const set of block.sets) {
        scores[exercise.stat] += scoreSet(exercise, set, session.bodyWeightKg).xp
      }
    }
    scores.discipline += session.breakdown.quests > 0 ? 6 : 0
  }
  return scores
}

export function dailyXp(sessions: WorkoutSession[], days = 14): { day: string; xp: number }[] {
  const map = new Map<string, number>()
  for (const session of sessions) {
    const day = todayKey(new Date(session.endedAt))
    map.set(day, (map.get(day) ?? 0) + session.xp)
  }
  const result: { day: string; xp: number }[] = []
  const cursor = new Date()
  cursor.setHours(12, 0, 0, 0)
  for (let i = days - 1; i >= 0; i -= 1) {
    const date = new Date(cursor)
    date.setDate(cursor.getDate() - i)
    const day = todayKey(date)
    result.push({ day, xp: map.get(day) ?? 0 })
  }
  return result
}

export interface Rival {
  name: string
  xp: number
  you?: boolean
}

export function seasonRivals(yourXp: number, month = todayKey().slice(0, 7)): Rival[] {
  const seed = month.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0)
  const names = ['Rin', 'Cass', 'Jules', 'Niko', 'Amari', 'Pax', 'Eden', 'Soren']
  const rivals: Rival[] = names.map((name, index) => {
    const wave = ((seed * (index + 3)) % 170) + index * 38
    const xp = Math.max(40, Math.round(yourXp * (0.42 + index * 0.11) + wave + 80))
    return { name, xp }
  })
  rivals.push({ name: 'You', xp: yourXp, you: true })
  return rivals.sort((a, b) => b.xp - a.xp)
}
