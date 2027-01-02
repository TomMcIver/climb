import type { DepthFrame } from './geometry'
import type { BodyCapture } from './body'
import { isDepthGrid, type DepthPhoto } from './lidar'
import type { BodyRegion, HealthSnapshot } from '../types'

export interface NativeMealCapture {
  depth: DepthFrame
}

export interface ClimbNative {
  healthAvailable?: boolean
  lidarAvailable?: boolean
  readHealth?: () => Promise<HealthSnapshot>
  captureMealDepth?: () => Promise<NativeMealCapture | DepthPhoto | null>
  captureBodyDepth?: (mode: BodyRegion, heightCm?: number) => Promise<BodyCapture | null>
}

declare global {
  interface Window {
    climbNative?: ClimbNative
  }
}

type Handler = { postMessage: (request: { mode: string; heightCm?: number }) => Promise<unknown> }

function healthSnapshot(value: unknown): HealthSnapshot {
  const snapshot = value as HealthSnapshot
  const time = (stamp: string) => typeof stamp === 'string' && Number.isFinite(Date.parse(stamp))
  const date = (day: string) => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)
  const quantity = (n: number | null) => n === null || (Number.isFinite(n) && n >= 0)
  const weight = snapshot?.latestWeight
  if (!snapshot || !time(snapshot.importedAt) ||
    (weight !== null && (!weight || !Number.isFinite(weight.kg) || weight.kg <= 0 || !time(weight.at) || !date(weight.day))) ||
    !Array.isArray(snapshot.days) || snapshot.days.length > 1 ||
    !snapshot.days.every((d) => d && date(d.day) && quantity(d.steps) && quantity(d.activeKcal) &&
      (d.steps !== null || d.activeKcal !== null)) ||
    !Array.isArray(snapshot.workouts) || snapshot.workouts.length > 5 ||
    !snapshot.workouts.every((w) => w && typeof w.activity === 'string' && time(w.start) && time(w.end) &&
      date(w.day) && Number.isFinite(w.minutes) && w.minutes >= 0 && quantity(w.energyKcal))) {
    throw new Error('Incomplete Apple Health response. Try again or import an export.')
  }
  const recordCount = (weight ? 1 : 0) + snapshot.days.length + snapshot.workouts.length
  if (!recordCount) throw new Error('No readable Health data. Check your sharing settings or use an export.')
  return {
    source: 'native', importedAt: snapshot.importedAt, latestWeight: weight,
    days: snapshot.days, workouts: snapshot.workouts, recordCount,
  }
}

export function nativeBridge(): ClimbNative | null {
  if (typeof window === 'undefined') return null
  const host = window as Window & { webkit?: { messageHandlers?: { climbDepth?: Handler; climbHealth?: Handler } } }
  const camera = host.webkit?.messageHandlers?.climbDepth
  const health = host.webkit?.messageHandlers?.climbHealth
  const bridge = { ...window.climbNative }
  if (typeof health?.postMessage === 'function') {
    bridge.healthAvailable = true
    bridge.readHealth = async () => healthSnapshot(await health.postMessage({ mode: 'snapshot' }))
  }
  if (typeof camera?.postMessage !== 'function') return bridge.readHealth ? bridge : window.climbNative ?? null
  return {
    ...bridge,
    lidarAvailable: true,
    async captureMealDepth() {
      const frame = await camera.postMessage({ mode: 'meal' })
      if (frame === null) return null
      if (!isDepthGrid(frame) || !('image' in frame) || typeof frame.image !== 'string' ||
        !frame.image.startsWith('data:image/jpeg;base64,/9j/') || frame.image.length > 5_000_000) {
        throw new Error('Incomplete depth photo. Retake the scan or use a scale.')
      }
      return { ...frame, image: frame.image }
    },
    async captureBodyDepth(mode, heightCm) {
      const result = await camera.postMessage(heightCm ? { mode, heightCm } : { mode })
      if (result === null) return null
      if (typeof result !== 'object' || !('empty' in result) || !('front' in result) || !('side' in result) ||
          !isDepthGrid(result.empty) || !isDepthGrid(result.front) || !isDepthGrid(result.side)) {
        throw new Error('Incomplete body scan. Try again with a clear background.')
      }
      return { empty: result.empty, front: result.front, side: result.side }
    },
  }
}

export function healthAccessLabel(): string {
  const bridge = nativeBridge()
  if (bridge?.healthAvailable && bridge.readHealth) return 'Live Apple Health'
  return 'Apple Health export'
}

export function lidarAccessLabel(): string {
  const bridge = nativeBridge()
  if (bridge?.lidarAvailable && bridge.captureMealDepth) return 'LiDAR depth'
  return 'Top and side photos'
}
