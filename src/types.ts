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
  heightCm?: number
  unit: UnitSystem
  createdAt: string
}

export type BodyRegion = 'full' | 'torso' | 'head' | 'arm' | 'thigh' | 'calf'
export type BodySite = 'chest' | 'waist' | 'hips' | 'head' | 'arm' | 'thigh' | 'calf'

export interface BodyRecord {
  id: string
  recordedAt: string
  method: BodyRegion | 'tape'
  side?: 'left' | 'right'
  weightKg: number
  heightCm?: number
  girthsCm: Partial<Record<BodySite, number>>
  estimatedFatPercent?: number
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

export type FoodForm = 'pile' | 'solid' | 'liquid'
export type PortionMethod = 'scale' | 'volume' | 'depth' | 'count' | 'spoon'

export interface Nutrients {
  kcal: number
  protein: number
  carb: number
  fat: number
}

export interface MealItem extends Nutrients {
  id: string
  foodId: string
  name: string
  form: FoodForm
  method: PortionMethod
  grams: number
  gramsLow: number
  gramsHigh: number
  kcalLow: number
  kcalHigh: number
  labelPer100g?: Nutrients
  volumeCm3: number | null
}

export interface MealLog {
  id: string
  eatenAt: string
  title: string
  items: MealItem[]
}

export interface HealthWeight {
  kg: number
  at: string
  day: string
}

export interface HealthWorkout {
  activity: string
  start: string
  end: string
  day: string
  minutes: number
  energyKcal: number | null
}

export interface HealthDay {
  day: string
  steps: number | null
  activeKcal: number | null
}

export interface HealthSnapshot {
  importedAt: string
  source: 'export' | 'native'
  latestWeight: HealthWeight | null
  days: HealthDay[]
  workouts: HealthWorkout[]
  recordCount: number
}

export interface GameState {
  profile: Profile | null
  bodyRecords: BodyRecord[]
  sessions: WorkoutSession[]
  activeSession: ActiveSession | null
  claimedQuestIds: string[]
  meals: MealLog[]
  health: HealthSnapshot | null
}

export interface RankInfo {
  name: string
  tier: string
  minLevel: number
}
