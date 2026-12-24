import type { GameState } from '../types'

const KEY = 'climb.game.v1'

export const EMPTY_STATE: GameState = {
  profile: null,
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

export function saveState(state: GameState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    // iPhone Safari private mode can refuse storage. The session still runs in memory.
  }
}

export function clearState(): void {
  localStorage.removeItem(KEY)
}
