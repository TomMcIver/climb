export type UnitSystem = 'kg' | 'lb'

export type StatKey = 'strength' | 'endurance' | 'power' | 'mobility' | 'discipline'

export type ExerciseKind = 'reps' | 'weighted' | 'timed' | 'cardio'

export type ExerciseCategory = 'push' | 'pull' | 'legs' | 'core' | 'cardio' | 'mobility'

export interface Exercise {
  id: string
  name: string
  category: ExerciseCategory
  kind: ExerciseKind
  /** Share of body weight moved by the exercise. */
  loadShare: number
  /** Difficulty multiplier. */
  factor: number
  met: number
  stat: StatKey
  hint: string
}

export interface LoggedSet {
  id: string
  reps: number
  weightKg: number
  seconds: number
  minutes: number
}

export interface SessionExercise {
  exerciseId: string
  sets: LoggedSet[]
}

export interface XpBreakdown {
  movement: number
  effort: number
  streak: number
  quests: number
  finish: number
}

export interface WorkoutSession {
  id: string
  startedAt: string
  endedAt: string
  exercises: SessionExercise[]
  xp: number
  breakdown: XpBreakdown
  bodyWeightKg: number
}

export interface ActiveSession {
  id: string
  startedAt: string
  exercises: SessionExercise[]
}

export interface Profile {
  name: string
  bodyWeightKg: number
  unit: UnitSystem
  createdAt: string
}

export interface Quest {
  id: string
  title: string
  detail: string
  bonusXp: number
  target: number
  kind: 'exercise-reps' | 'exercise-seconds' | 'cardio-minutes' | 'session' | 'sets' | 'variety'
  exerciseId?: string
}

export interface QuestProgress extends Quest {
  current: number
  done: boolean
}

export interface GameState {
  profile: Profile | null
  sessions: WorkoutSession[]
  activeSession: ActiveSession | null
  claimedQuestIds: string[]
}

export interface RankInfo {
  name: string
  tier: string
  minLevel: number
}
