import type { GameState } from '../types'

const KEY = 'climb.game.v1'

export const EMPTY_STATE: GameState = {
  profile: null,
  bodyRecords: [],
  sessions: [],
  activeSession: null,
  claimedQuestIds: [],
  meals: [],
  health: null,
}

export function loadState(): GameState {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return EMPTY_STATE
    const parsed = JSON.parse(raw) as Partial<GameState>
    return {
      profile: parsed.profile ?? null,
      bodyRecords: Array.isArray(parsed.bodyRecords) ? parsed.bodyRecords : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      activeSession: parsed.activeSession ?? null,
      claimedQuestIds: Array.isArray(parsed.claimedQuestIds) ? parsed.claimedQuestIds : [],
      meals: Array.isArray(parsed.meals) ? parsed.meals : [],
      health: parsed.health ?? null,
    }
  } catch {
    return EMPTY_STATE
  }
}

const listeners = new Set<() => void>()
let unsaved = false

export function subscribeToSaves(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function hasUnsavedChanges() {
  return unsaved
}

export function saveState(state: GameState): void {
  const wasUnsaved = unsaved
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
    unsaved = false
  } catch {
    unsaved = true
  }
  if (unsaved !== wasUnsaved) listeners.forEach((listener) => listener())
}
