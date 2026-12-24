import type { HealthSnapshot } from './healthImport'
import type { DepthFrame } from './geometry'

export interface NativeMealCapture {
  depth: DepthFrame
}

export interface ClimbNative {
  healthAvailable?: boolean
  lidarAvailable?: boolean
  readHealth?: () => Promise<HealthSnapshot>
  captureMealDepth?: () => Promise<NativeMealCapture>
}

declare global {
  interface Window {
    climbNative?: ClimbNative
  }
}

export function nativeBridge(): ClimbNative | null {
  if (typeof window === 'undefined') return null
  return window.climbNative ?? null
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
