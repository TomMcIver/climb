import { unzipSync } from 'fflate'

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
  steps: number
  activeKcal: number
}

export interface HealthSnapshot {
  importedAt: string
  source: 'export' | 'native'
  latestWeight: HealthWeight | null
  days: HealthDay[]
  workouts: HealthWorkout[]
  recordCount: number
}

const LB_TO_KG = 0.45359237

function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const match of tag.matchAll(/([A-Za-z:]+)="([^"]*)"/g)) out[match[1]] = match[2]
  return out
}

export function parseAppleDate(value: string): Date | null {
  const match = value.match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) ([+-]\d{2})(\d{2})$/)
  if (!match) {
    const fallback = new Date(value)
    return Number.isNaN(fallback.getTime()) ? null : fallback
  }
  const date = new Date(`${match[1]}T${match[2]}${match[3]}:${match[4]}`)
  return Number.isNaN(date.getTime()) ? null : date
}

function dayKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function activityLabel(raw: string): string {
  return raw.replace(/^HKWorkoutActivityType/, '').replace(/([a-z])([A-Z])/g, '$1 $2')
}

function weightKg(value: number, unit: string): number | null {
  if (!Number.isFinite(value) || value <= 0) return null
  if (unit === 'kg') return value
  if (unit === 'lb') return value * LB_TO_KG
  if (unit === 'g') return value / 1000
  return null
}

function energyKcal(value: number, unit: string): number | null {
  if (!Number.isFinite(value)) return null
  if (unit === 'kcal' || unit === 'Cal') return value
  if (unit === 'kJ') return value / 4.184
  return null
}

function durationMinutes(value: number, unit: string): number {
  if (unit === 'min') return value
  if (unit === 'hr') return value * 60
  if (unit === 'sec') return value / 60
  return value
}

export function parseHealthXml(xml: string, source: HealthSnapshot['source'] = 'export'): HealthSnapshot {
  let latestWeight: HealthWeight | null = null
  const days = new Map<string, HealthDay>()
  const workouts: HealthWorkout[] = []
  let recordCount = 0

  const touch = (day: string): HealthDay => {
    const current = days.get(day) ?? { day, steps: 0, activeKcal: 0 }
    days.set(day, current)
    return current
  }

  for (const match of xml.matchAll(/<Record\b([^>]*)\/?>/g)) {
    const row = attrs(match[1])
    recordCount += 1
    const start = parseAppleDate(row.startDate ?? '')
    if (!start) continue
    const day = (row.startDate ?? '').slice(0, 10) || dayKey(start)
    const value = Number(row.value)
    if (row.type === 'HKQuantityTypeIdentifierBodyMass') {
      const kg = weightKg(value, row.unit ?? '')
      if (kg && (!latestWeight || start.getTime() >= new Date(latestWeight.at).getTime())) {
        latestWeight = { kg, at: start.toISOString(), day: (row.startDate ?? '').slice(0, 10) }
      }
    } else if (row.type === 'HKQuantityTypeIdentifierStepCount' && Number.isFinite(value)) {
      touch(day).steps += value
    } else if (row.type === 'HKQuantityTypeIdentifierActiveEnergyBurned') {
      const kcal = energyKcal(value, row.unit ?? '')
      if (kcal != null) touch(day).activeKcal += kcal
    }
  }

  for (const match of xml.matchAll(/<Workout\b([^>]*)>/g)) {
    const row = attrs(match[1])
    const start = parseAppleDate(row.startDate ?? '')
    const end = parseAppleDate(row.endDate ?? '')
    if (!start) continue
    const energy = row.totalEnergyBurned ? energyKcal(Number(row.totalEnergyBurned), row.totalEnergyBurnedUnit ?? 'kcal') : null
    workouts.push({
      activity: activityLabel(row.workoutActivityType ?? 'Workout'),
      start: start.toISOString(),
      end: (end ?? start).toISOString(),
      day: (row.startDate ?? '').slice(0, 10),
      minutes: durationMinutes(Number(row.duration ?? 0), row.durationUnit ?? 'min'),
      energyKcal: energy,
    })
  }

  return {
    importedAt: new Date().toISOString(),
    source,
    latestWeight,
    days: [...days.values()].sort((a, b) => a.day.localeCompare(b.day)).slice(-60),
    workouts: workouts.sort((a, b) => b.start.localeCompare(a.start)).slice(0, 40),
    recordCount,
  }
}

function xmlFromZip(bytes: Uint8Array): string {
  const files = unzipSync(bytes)
  const name = Object.keys(files).find((path) => path.endsWith('export.xml'))
  if (!name) throw new Error('That zip has no export.xml. In Health, use Export All Health Data.')
  return new TextDecoder().decode(files[name])
}

export async function parseHealthFile(file: File): Promise<HealthSnapshot> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const zipped = file.name.toLowerCase().endsWith('.zip') || (bytes[0] === 0x50 && bytes[1] === 0x4b)
  const xml = zipped ? xmlFromZip(bytes) : new TextDecoder().decode(bytes)
  if (!xml.includes('<HealthData') && !xml.includes('<Record')) {
    throw new Error('That file is not an Apple Health export.')
  }
  return parseHealthXml(xml, 'export')
}
