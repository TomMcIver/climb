import { polygonArea, type Point } from './geometry'

/** Portrait grid with intrinsics in grid pixels. Zero means no reliable reading. */
export interface DepthGrid {
  width: number
  height: number
  fx: number
  fy: number
  cx: number
  cy: number
  millimetres: number[]
}

export interface DepthPhoto extends DepthGrid {
  image: string
}

export function isDepthGrid(value: unknown): value is DepthGrid {
  if (typeof value !== 'object' || value === null) return false
  const { width, height, fx, fy, cx, cy, millimetres } = value as DepthGrid
  return [width, height].every((n) => Number.isInteger(n) && n >= 32 && n <= 1024) &&
    [fx, fy, cx, cy].every(Number.isFinite) && fx >= width / 3 && fy >= height / 3 &&
    fx <= width * 5 && fy <= height * 5 && cx > 0 && cx < width && cy > 0 && cy < height &&
    Array.isArray(millimetres) && millimetres.length === width * height &&
    millimetres.every((n) => Number.isInteger(n) && n >= 0 && n <= 6000)
}

export function median(values: number[]): number {
  values.sort((a, b) => a - b)
  return values[Math.floor(values.length / 2)] ?? 0
}

function plateDepth(photo: DepthGrid, point: Point): number {
  const depths = []
  const x = Math.floor(point.x)
  const y = Math.floor(point.y)
  for (let row = y - 2; row <= y + 2; row++) {
    for (let col = x - 2; col <= x + 2; col++) {
      if (col < 0 || col >= photo.width || row < 0 || row >= photo.height) continue
      const z = photo.millimetres[row * photo.width + col]
      if (z >= 180 && z <= 1200) depths.push(z)
    }
  }
  return depths.length >= 12 ? median(depths) : 0
}

function inside(x: number, y: number, points: Point[]): boolean {
  let hit = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i]
    const b = points[j]
    if ((a.y > y) !== (b.y > y) && x < a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y)) hit = !hit
  }
  return hit
}

export type DepthResult = { volumeCm3: number; samples: number } | { error: string }

function inFrame(photo: DepthGrid, point: Point) {
  return point.x >= 0 && point.x < photo.width && point.y >= 0 && point.y < photo.height
}

export function platePlane(photo: DepthGrid, plate: Point[]): { depthAt: (x: number, y: number) => number } | { error: string } {
  if (!isDepthGrid(photo) || plate.length !== 3 || !plate.every((point) => inFrame(photo, point)) ||
    polygonArea(plate) < photo.width * photo.height * 0.01) {
    return { error: 'Spread three marks around the food on the flat, empty part of the plate.' }
  }
  const reference = plate.map((point) => plateDepth(photo, point))
  if (reference.includes(0)) return { error: 'Unclear plate depth. Hold the phone steady above a flat plate and retry.' }
  // Inverse depth across a plane is affine in the pixel coordinates of a pinhole camera.
  const [a, b, c] = plate
  const [az, bz, cz] = reference.map((z) => 1 / z)
  const det = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)
  const dx = ((bz - az) * (c.y - a.y) - (cz - az) * (b.y - a.y)) / det
  const dy = ((cz - az) * (b.x - a.x) - (bz - az) * (c.x - a.x)) / det
  const centre = az + dx * (photo.cx - a.x) + dy * (photo.cy - a.y)
  if (!(Math.hypot(dx * photo.fx, dy * photo.fy) < centre * 0.45)) {
    return { error: 'The plate looks too steep. Scan from above and mark the flat part, away from the rim.' }
  }
  return { depthAt: (x: number, y: number) => 1 / (az + dx * (x - a.x) + dy * (y - a.y)) }
}

export function measureDepthPhoto(photo: DepthPhoto, plate: Point[], food: Point[], taken: Point[][] = []): DepthResult {
  const plane = platePlane(photo, plate)
  if ('error' in plane) return { error: plane.error }
  const { width, height, fx, fy, millimetres } = photo
  if (food.length < 3 || food.length > 100 || !food.every((point) => inFrame(photo, point)) || polygonArea(food) < 1) {
    return { error: 'Outline one food by tapping around its edge in order.' }
  }
  if (plate.some((p) => inside(p.x, p.y, food))) {
    return { error: 'Keep the green plate marks outside the food outline.' }
  }
  let samples = 0
  let selected = 0
  let overlap = 0
  let usable = 0
  let signedHeight = 0
  let volume = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!inside(x + 0.5, y + 0.5, food)) continue
      if (taken.some((outline) => inside(x + 0.5, y + 0.5, outline))) {
        overlap++
        continue
      }
      selected++
      const z = millimetres[y * width + x]
      const base = plane.depthAt(x + 0.5, y + 0.5)
      if (!z || base - z > 180 || z > base + 20) continue
      usable++
      // Include below-plane noise in the detection test. Summing only positive
      // values gives an empty, noisy plate a spurious volume.
      signedHeight += base - z
      if (base - z < 4) continue
      // Each pixel bounds a frustum between the measured surface and the plate.
      // Depth is in mm, so divide mm³ by 1000 to return cm³.
      volume += (base ** 3 - z ** 3) / (3 * fx * fy * 1000)
      samples++
    }
  }
  if (overlap > selected * 0.05) {
    return { error: 'This overlaps another food. Outline the unmarked portion only.' }
  }
  if (selected < 30 || usable < selected * 0.85) {
    return { error: 'Too few reliable depth readings. Move closer or outline the food again.' }
  }
  if (samples < 20 || samples < selected * 0.2 || signedHeight / usable < 4) {
    return { error: 'No clear height above the plate. Try another scan or weigh this food.' }
  }
  return { volumeCm3: volume * selected / usable, samples }
}
