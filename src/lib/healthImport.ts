import { Unzip, UnzipInflate, UnzipPassThrough, unzipSync } from 'fflate'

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
const FALLBACK_ZIP_BYTES = 32 * 1024 * 1024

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

function isHealthExportXml(name: string): boolean {
  const base = name.split('/').pop() ?? name
  return base === 'export.xml'
}

interface HealthParser {
  push: (text: string) => void
  finish: () => HealthSnapshot
}

function createHealthParser(source: HealthSnapshot['source']): HealthParser {
  let latestWeight: HealthWeight | null = null
  const days = new Map<string, HealthDay>()
  const workouts: HealthWorkout[] = []
  let recordCount = 0
  let sawHealth = false
  let tail = ''

  const touch = (day: string): HealthDay => {
    const current = days.get(day) ?? { day, steps: 0, activeKcal: 0 }
    days.set(day, current)
    return current
  }

  const takeTag = (tag: string) => {
    if (tag.startsWith('<HealthData') || tag.startsWith('<Record') || tag.startsWith('<Workout')) sawHealth = true
    if (tag.startsWith('<Record')) {
      const row = attrs(tag)
      recordCount += 1
      const start = parseAppleDate(row.startDate ?? '')
      if (!start) return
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
      return
    }
    if (!tag.startsWith('<Workout')) return
    const row = attrs(tag)
    const start = parseAppleDate(row.startDate ?? '')
    const end = parseAppleDate(row.endDate ?? '')
    if (!start) return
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
    push(text: string) {
      tail += text
      let cursor = 0
      while (cursor < tail.length) {
        const start = tail.indexOf('<', cursor)
        if (start < 0) {
          tail = ''
          return
        }
        const end = tail.indexOf('>', start)
        if (end < 0) {
          tail = tail.slice(start)
          return
        }
        takeTag(tail.slice(start, end + 1))
        cursor = end + 1
      }
      tail = ''
    },
    finish() {
      if (tail.includes('<')) takeTag(tail)
      if (!sawHealth) throw new Error('That file is not an Apple Health export.')
      return {
        importedAt: new Date().toISOString(),
        source,
        latestWeight,
        days: [...days.values()].sort((a, b) => a.day.localeCompare(b.day)).slice(-60),
        workouts: workouts.sort((a, b) => b.start.localeCompare(a.start)).slice(0, 40),
        recordCount,
      }
    },
  }
}

export function parseHealthXml(xml: string, source: HealthSnapshot['source'] = 'export'): HealthSnapshot {
  const parser = createHealthParser(source)
  parser.push(xml)
  return parser.finish()
}

async function* fileChunks(file: Blob): AsyncGenerator<Uint8Array> {
  if (typeof file.stream === 'function') {
    const reader = file.stream().getReader()
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (value) yield value
    }
    return
  }
  yield new Uint8Array(await file.arrayBuffer())
}

async function parseXmlChunks(chunks: AsyncIterable<Uint8Array>): Promise<HealthSnapshot> {
  const parser = createHealthParser('export')
  const decoder = new TextDecoder()
  for await (const chunk of chunks) parser.push(decoder.decode(chunk, { stream: true }))
  parser.push(decoder.decode())
  return parser.finish()
}

async function parseHealthZipStream(chunks: AsyncIterable<Uint8Array>): Promise<HealthSnapshot | null> {
  const parser = createHealthParser('export')
  const decoder = new TextDecoder()
  let found = false
  let zipError: Error | null = null

  const unzipper = new Unzip((file) => {
    if (!isHealthExportXml(file.name)) return
    found = true
    file.ondata = (error, data, final) => {
      if (error) {
        zipError = error
        return
      }
      parser.push(decoder.decode(data, { stream: !final }))
      if (final) parser.push(decoder.decode())
    }
    file.start()
  })
  unzipper.register(UnzipInflate)
  unzipper.register(UnzipPassThrough)

  for await (const chunk of chunks) {
    unzipper.push(chunk, false)
    if (zipError) throw zipError
  }
  unzipper.push(new Uint8Array(0), true)
  if (zipError) throw zipError
  if (!found) return null
  return parser.finish()
}

function xmlFromZip(bytes: Uint8Array): string {
  const files = unzipSync(bytes)
  const name = Object.keys(files).find((path) => isHealthExportXml(path))
  if (!name) throw new Error('That zip has no export.xml. In Health, use Export All Health Data.')
  return new TextDecoder().decode(files[name])
}

async function readAll(chunks: AsyncIterable<Uint8Array>, limit: number): Promise<Uint8Array | null> {
  const parts: Uint8Array[] = []
  let size = 0
  for await (const chunk of chunks) {
    size += chunk.byteLength
    if (size > limit) return null
    parts.push(chunk)
  }
  const out = new Uint8Array(size)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.byteLength
  }
  return out
}

export async function parseHealthFile(file: File): Promise<HealthSnapshot> {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer())
  const zipped = file.name.toLowerCase().endsWith('.zip') || (head[0] === 0x50 && head[1] === 0x4b)
  if (!zipped) return parseXmlChunks(fileChunks(file))

  try {
    const streamed = await parseHealthZipStream(fileChunks(file))
    if (streamed) return streamed
  } catch (error) {
    if (file.size > FALLBACK_ZIP_BYTES) {
      throw error instanceof Error ? error : new Error('Could not read that Health export.')
    }
  }

  if (file.size > FALLBACK_ZIP_BYTES) {
    throw new Error('That zip has no export.xml. In Health, use Export All Health Data.')
  }
  const bytes = await readAll(fileChunks(file), FALLBACK_ZIP_BYTES)
  if (!bytes) throw new Error('That zip has no export.xml. In Health, use Export All Health Data.')
  return parseHealthXml(xmlFromZip(bytes), 'export')
}
