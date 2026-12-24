import type { Quest, QuestProgress, WorkoutSession } from '../types'
import { todayKey } from './format'

const QUEST_POOL: Omit<Quest, 'id'>[] = [
  { title: 'Push the floor', detail: '40 push-ups today', bonusXp: 45, target: 40, kind: 'exercise-reps', exerciseId: 'pushup' },
  { title: 'Diamond standard', detail: '20 diamond push-ups', bonusXp: 50, target: 20, kind: 'exercise-reps', exerciseId: 'diamond-pushup' },
  { title: 'Own the squat', detail: '40 bodyweight squats', bonusXp: 40, target: 40, kind: 'exercise-reps', exerciseId: 'bw-squat' },
  { title: 'Hang in there', detail: '8 pull-ups or chin-ups', bonusXp: 55, target: 8, kind: 'exercise-reps', exerciseId: 'pullup' },
  { title: 'Iron hold', detail: '90 seconds of plank', bonusXp: 40, target: 90, kind: 'exercise-seconds', exerciseId: 'plank' },
  { title: 'Wall of will', detail: '60 seconds of wall sit', bonusXp: 35, target: 60, kind: 'exercise-seconds', exerciseId: 'wall-sit' },
  { title: 'Get outside', detail: '15 minutes of running', bonusXp: 60, target: 15, kind: 'cardio-minutes', exerciseId: 'run' },
  { title: 'Keep it easy', detail: '20 minutes of walking', bonusXp: 35, target: 20, kind: 'cardio-minutes', exerciseId: 'walk' },
  { title: 'Rope work', detail: '8 minutes of jump rope', bonusXp: 50, target: 8, kind: 'cardio-minutes', exerciseId: 'jump-rope' },
  { title: 'Full send', detail: '25 burpees', bonusXp: 55, target: 25, kind: 'exercise-reps', exerciseId: 'burpee' },
  { title: 'Show up', detail: 'Finish any workout', bonusXp: 30, target: 1, kind: 'session' },
  { title: 'Volume day', detail: 'Log 8 working sets', bonusXp: 40, target: 8, kind: 'sets' },
  { title: 'Mixed bag', detail: 'Train 3 different moves', bonusXp: 45, target: 3, kind: 'variety' },
  { title: 'Core check', detail: '30 sit-ups', bonusXp: 30, target: 30, kind: 'exercise-reps', exerciseId: 'situp' },
  { title: 'Lunge lane', detail: '24 walking lunges', bonusXp: 40, target: 24, kind: 'exercise-reps', exerciseId: 'lunge' },
]

function hashString(value: string): number {
  let hash = 2166136261
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

export function questsForDay(day = todayKey()): Quest[] {
  const picked: Quest[] = []
  const used = new Set<number>()
  let cursor = hashString(`climb-${day}`)
  while (picked.length < 3) {
    cursor = Math.imul(cursor ^ (cursor >>> 13), 1274126177) >>> 0
    const index = cursor % QUEST_POOL.length
    if (used.has(index)) continue
    used.add(index)
    const quest = QUEST_POOL[index]
    picked.push({ ...quest, id: `${day}:${index}` })
  }
  if (!picked.some((quest) => quest.kind === 'session')) {
    const showUp = QUEST_POOL.find((quest) => quest.kind === 'session')
    if (showUp) picked[2] = { ...showUp, id: `${day}:show-up` }
  }
  return picked
}

function sessionsOnDay(sessions: WorkoutSession[], day: string): WorkoutSession[] {
  return sessions.filter((session) => todayKey(new Date(session.endedAt)) === day)
}

function questCurrent(quest: Quest, sessions: WorkoutSession[]): number {
  if (quest.kind === 'session') return sessions.length > 0 ? 1 : 0
  if (quest.kind === 'sets') {
    return sessions.reduce((sum, session) => sum + session.exercises.reduce((inner, block) => inner + block.sets.length, 0), 0)
  }
  if (quest.kind === 'variety') {
    const ids = new Set<string>()
    for (const session of sessions) {
      for (const block of session.exercises) ids.add(block.exerciseId)
    }
    return ids.size
  }

  let total = 0
  for (const session of sessions) {
    for (const block of session.exercises) {
      const matches =
        block.exerciseId === quest.exerciseId ||
        (quest.exerciseId === 'pullup' && block.exerciseId === 'chinup')
      if (!matches) continue
      for (const set of block.sets) {
        if (quest.kind === 'exercise-reps') total += set.reps
        if (quest.kind === 'exercise-seconds') total += set.seconds
        if (quest.kind === 'cardio-minutes') total += set.minutes
      }
    }
  }
  return total
}

export function questProgress(sessions: WorkoutSession[], day = todayKey()): QuestProgress[] {
  const todays = sessionsOnDay(sessions, day)
  return questsForDay(day).map((quest) => {
    const current = questCurrent(quest, todays)
    return { ...quest, current, done: current >= quest.target }
  })
}

export function newlyCompletedQuestXp(
  before: WorkoutSession[],
  after: WorkoutSession[],
  claimedQuestIds: string[],
  day = todayKey(),
): { xp: number; ids: string[] } {
  const previous = new Set(questProgress(before, day).filter((quest) => quest.done).map((quest) => quest.id))
  const claimed = new Set(claimedQuestIds)
  const ids: string[] = []
  let xp = 0
  for (const quest of questProgress(after, day)) {
    if (quest.done && !previous.has(quest.id) && !claimed.has(quest.id)) {
      ids.push(quest.id)
      xp += quest.bonusXp
    }
  }
  return { xp, ids }
}
