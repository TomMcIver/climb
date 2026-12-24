export interface Point {
  x: number
  y: number
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

export function polygonArea(points: Point[]): number {
  if (points.length < 3) return 0
  let sum = 0
  for (let i = 0; i < points.length; i += 1) {
    const current = points[i]
    const next = points[(i + 1) % points.length]
    sum += current.x * next.y - next.x * current.y
  }
  return Math.abs(sum) / 2
}

export function cmPerPixel(knownCm: number, pixelSpan: number): number | null {
  if (!(knownCm > 0) || !(pixelSpan > 1)) return null
  return knownCm / pixelSpan
}

export function areaCm2(pixelArea: number, scale: number): number {
  return pixelArea * scale * scale
}

export interface DepthFrame {
  depthM: ArrayLike<number>
  width: number
  height: number
  /** Food pixels are 1. */
  foodMask: ArrayLike<number>
  /** Plate or bowl support pixels are 1. */
  plateMask: ArrayLike<number>
  metresPerPixelX: number
  metresPerPixelY: number
}

function median(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]
}

/**
 * Volume above the plate plane. Depth is metres from the camera, so a nearer
 * food surface has a smaller depth than the plate under it.
 */
export function volumeFromDepthCm3(frame: DepthFrame): { volumeCm3: number; meanHeightCm: number; samples: number } | null {
  const plateDepths: number[] = []
  const count = frame.width * frame.height
  if (frame.depthM.length < count || frame.foodMask.length < count || frame.plateMask.length < count) return null

  for (let i = 0; i < count; i += 1) {
    if (frame.plateMask[i] && frame.depthM[i] > 0) plateDepths.push(frame.depthM[i])
  }
  const plateDepth = median(plateDepths)
  if (plateDepth == null) return null

  const pixelAreaM2 = frame.metresPerPixelX * frame.metresPerPixelY
  let volumeM3 = 0
  let heightSum = 0
  let samples = 0
  for (let i = 0; i < count; i += 1) {
    if (!frame.foodMask[i]) continue
    const depth = frame.depthM[i]
    if (!(depth > 0)) continue
    const heightM = plateDepth - depth
    if (heightM <= 0.001 || heightM > 0.18) continue
    volumeM3 += heightM * pixelAreaM2
    heightSum += heightM
    samples += 1
  }
  if (samples === 0) return null
  return {
    volumeCm3: volumeM3 * 1_000_000,
    meanHeightCm: (heightSum / samples) * 100,
    samples,
  }
}
