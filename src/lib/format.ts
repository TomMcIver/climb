import type { UnitSystem } from '../types'

export function kgToDisplay(kg: number, unit: UnitSystem): number {
  if (unit === 'lb') return Math.round(kg * 2.2046226218 * 10) / 10
  return Math.round(kg * 10) / 10
}

export function displayToKg(value: number, unit: UnitSystem): number {
  if (unit === 'lb') return value / 2.2046226218
  return value
}

export function readHeight(value: string): number | undefined {
  const cm = Number(value.trim().replace(',', '.'))
  return cm >= 50 && cm <= 260 ? cm : undefined
}

export function formatWeight(kg: number, unit: UnitSystem): string {
  const value = kgToDisplay(kg, unit)
  const rounded = Number.isInteger(value) ? String(value) : value.toFixed(1)
  return `${rounded} ${unit}`
}

export function formatXp(value: number): string {
  return Math.round(value).toLocaleString('en-US')
}

export function todayKey(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function monthKey(date = new Date()): string {
  return todayKey(date).slice(0, 7)
}

export function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

export function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`
}
