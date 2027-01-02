import { createContext, useContext } from 'react'
import { statScores } from '../lib/progress'
import type {
  BodyRecord,
  GameState,
  HealthSnapshot,
  LoggedSet,
  MealLog,
  Profile,
  QuestProgress,
  WorkoutSession,
} from '../types'

export interface FinishResult {
  session: WorkoutSession
  leveledFrom: number
  leveledTo: number
  questIds: string[]
}

export interface GameContextValue {
  state: GameState
  totalXp: number
  seasonXp: number
  streak: number
  quests: QuestProgress[]
  liveXp: number
  startSession: () => void
  addExercise: (exerciseId: string) => void
  removeExercise: (exerciseId: string) => void
  addSet: (exerciseId: string) => void
  updateSet: (exerciseId: string, setId: string, patch: Partial<LoggedSet>) => void
  removeSet: (exerciseId: string, setId: string) => void
  discardSession: () => void
  finishSession: () => FinishResult | null
  saveProfile: (profile: Profile) => void
  saveBodyRecord: (record: BodyRecord) => void
  deleteBodyRecord: (id: string) => void
  resetGame: () => void
  logMeal: (meal: MealLog) => void
  deleteMeal: (mealId: string) => void
  saveHealth: (health: HealthSnapshot) => void
  applyHealthWeight: () => void
  lastResult: FinishResult | null
  clearResult: () => void
}

export const GameContext = createContext<GameContextValue | null>(null)

export function useGame(): GameContextValue {
  const value = useContext(GameContext)
  if (!value) throw new Error('useGame must be used within GameProvider')
  return value
}

export function useStats() {
  const { state } = useGame()
  return statScores(state.sessions)
}
