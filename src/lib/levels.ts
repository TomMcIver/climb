import type { RankInfo } from '../types'

export const RANKS: RankInfo[] = [
  { name: 'Bronze', tier: 'III', minLevel: 1 },
  { name: 'Bronze', tier: 'II', minLevel: 2 },
  { name: 'Bronze', tier: 'I', minLevel: 3 },
  { name: 'Silver', tier: 'III', minLevel: 5 },
  { name: 'Silver', tier: 'II', minLevel: 7 },
  { name: 'Silver', tier: 'I', minLevel: 9 },
  { name: 'Gold', tier: 'III', minLevel: 11 },
  { name: 'Gold', tier: 'II', minLevel: 13 },
  { name: 'Gold', tier: 'I', minLevel: 15 },
  { name: 'Platinum', tier: 'II', minLevel: 18 },
  { name: 'Platinum', tier: 'I', minLevel: 21 },
  { name: 'Diamond', tier: 'I', minLevel: 25 },
  { name: 'Champion', tier: '', minLevel: 30 },
]

export function xpToAdvance(level: number): number {
  return Math.round(260 + level * 64)
}

export function levelFromXp(totalXp: number): {
  level: number
  intoLevel: number
  needed: number
  remaining: number
  progress: number
} {
  let level = 1
  let remainingXp = Math.max(0, Math.floor(totalXp))
  let needed = xpToAdvance(level)
  while (remainingXp >= needed && level < 99) {
    remainingXp -= needed
    level += 1
    needed = xpToAdvance(level)
  }
  return {
    level,
    intoLevel: remainingXp,
    needed,
    remaining: Math.max(0, needed - remainingXp),
    progress: needed === 0 ? 1 : remainingXp / needed,
  }
}

export function rankForLevel(level: number): RankInfo {
  let current = RANKS[0]
  for (const rank of RANKS) {
    if (level >= rank.minLevel) current = rank
  }
  return current
}

export function rankLabel(level: number): string {
  const rank = rankForLevel(level)
  return rank.tier ? `${rank.name} ${rank.tier}` : rank.name
}

export function nextRank(level: number): RankInfo | null {
  const current = rankForLevel(level)
  return RANKS.find((rank) => rank.minLevel > current.minLevel && (rank.name !== current.name || rank.tier !== current.tier)) ?? null
}
