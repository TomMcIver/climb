import { describe, expect, it } from 'vitest'
import { getExercise } from '../data/exercises'
import { levelFromXp, rankLabel } from './levels'
import { currentStreak } from './progress'
import { questsForDay } from './quests'
import { buildBreakdown, scoreSet } from './xp'
import type { WorkoutSession } from '../types'

const pushup = getExercise('pushup')
const squat = getExercise('back-squat')
const run = getExercise('run')

describe('XP scoring', () => {
  it('turns a push-up set into a readable XP number', () => {
    const score = scoreSet(pushup, { id: '1', reps: 20, weightKg: 0, seconds: 0, minutes: 0 }, 75)
    expect(score.xp).toBeGreaterThan(30)
    expect(score.xp).toBeLessThan(90)
    expect(score.movementXp).toBeGreaterThan(score.effortXp)
  })

  it('gives more XP when body weight is higher for the same push-ups', () => {
    const light = scoreSet(pushup, { id: '1', reps: 15, weightKg: 0, seconds: 0, minutes: 0 }, 60)
    const heavy = scoreSet(pushup, { id: '1', reps: 15, weightKg: 0, seconds: 0, minutes: 0 }, 95)
    expect(heavy.xp).toBeGreaterThan(light.xp)
  })

  it('gives more XP when the bar is heavier', () => {
    const light = scoreSet(squat, { id: '1', reps: 5, weightKg: 60, seconds: 0, minutes: 0 }, 80)
    const heavy = scoreSet(squat, { id: '1', reps: 5, weightKg: 120, seconds: 0, minutes: 0 }, 80)
    expect(heavy.xp).toBeGreaterThan(light.xp)
  })

  it('lets a real run outscore a short set of push-ups', () => {
    const shortSet = scoreSet(pushup, { id: '1', reps: 10, weightKg: 0, seconds: 0, minutes: 0 }, 75)
    const runScore = scoreSet(run, { id: '2', reps: 0, weightKg: 0, seconds: 0, minutes: 30 }, 75)
    expect(runScore.xp).toBeGreaterThan(shortSet.xp * 3)
  })

  it('adds finish and streak bonuses on top of set XP', () => {
    const exercises = [
      {
        exerciseId: 'pushup',
        sets: [{ id: '1', reps: 20, weightKg: 0, seconds: 0, minutes: 0 }],
      },
    ]
    const plain = buildBreakdown(exercises, 75, 1, 0)
    const streaked = buildBreakdown(exercises, 75, 5, 40)
    expect(plain.breakdown.finish).toBeGreaterThan(0)
    expect(streaked.xp).toBeGreaterThan(plain.xp)
    expect(streaked.breakdown.quests).toBe(40)
  })
})

describe('levels and quests', () => {
  it('starts at level 1 and ranks up with XP', () => {
    expect(levelFromXp(0).level).toBe(1)
    expect(levelFromXp(5000).level).toBeGreaterThan(5)
    expect(rankLabel(1)).toBe('Bronze III')
    expect(rankLabel(13)).toBe('Gold II')
  })

  it('always offers three daily quests, including a show-up quest', () => {
    const quests = questsForDay('2026-12-25')
    expect(quests).toHaveLength(3)
    expect(quests.some((quest) => quest.kind === 'session')).toBe(true)
  })

  it('counts a streak through yesterday if today is still open', () => {
    const sessions = [
      { endedAt: '2026-12-23T18:00:00' },
      { endedAt: '2026-12-24T18:00:00' },
    ] as WorkoutSession[]
    expect(currentStreak(sessions, '2026-12-25')).toBe(2)
  })
})
