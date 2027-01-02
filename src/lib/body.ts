import type { Point } from './geometry'
import { isDepthGrid, median, type DepthGrid } from './lidar'

export type RfmEquation = 'men' | 'women' | ''

// Woolcott & Bergman (2018), https://doi.org/10.1038/s41598-018-29362-1
// This model was developed with tape measurements in adults. Only report whole points.
export function relativeFatMass(
  heightCm: number,
  waistCm: number,
  adultConfirmed: boolean,
  equation: RfmEquation,
): number | null {
  if (!adultConfirmed || (equation !== 'men' && equation !== 'women')) return null
  if (!(heightCm > 0 && waistCm > 0) || !Number.isFinite(waistCm)) return null
  const result = Math.round((equation === 'men' ? 64 : 76) - 20 * heightCm / waistCm)
  return result > 0 && result < 100 ? result : null
}

export interface BodyCapture {
  empty: DepthGrid
  front: DepthGrid
  side: DepthGrid
}

interface Span {
  left: number
  right: number
  near: number
}

export interface Silhouette {
  width: number
  height: number
  rows: Span[][]
  fx: number
  cx: number
}

export interface BodyScan {
  front: Silhouette
  side: Silhouette
}

// The phone stays on its stand. Keep separate runs so an arm, leg or torso can
// be selected without including the other shapes on the same scan line.
function silhouette(empty: DepthGrid, view: DepthGrid): Silhouette {
  const { width, height, cx, fx, millimetres } = view
  const rows: Span[][] = []
  for (let y = 0; y < height; y++) {
    const row: Span[] = []
    const start = y * width
    let left = -1
    let right = -1
    for (let x = 0; x <= width; x++) {
      const z = millimetres[start + x]
      if (x < width && z >= 350 && z <= 3500 && empty.millimetres[start + x] - z > 160) {
        if (left < 0) left = x
        right = x + 1
      } else if (left >= 0 && (x === width || x - right >= 1)) {
        if (right - left >= 4) {
          const trim = Math.floor((right - left) / 3)
          const depths = millimetres.slice(start + left + trim, start + right - trim).filter((v) => v > 0)
          row.push({ left, right, near: median(depths) })
        }
        left = -1
      }
    }
    rows.push(row)
  }
  return { width, height, rows, cx, fx }
}

export function analyseBody(capture: BodyCapture, fullHeightCm?: number): BodyScan | { error: string } {
  if (!capture || ![capture.empty, capture.front, capture.side].every(isDepthGrid)) {
    return { error: 'The scan is incomplete. Please retake both views.' }
  }
  const { empty, front, side } = capture
  if ([front, side].some((view) => view.width !== empty.width || view.height !== empty.height ||
      Math.abs(view.fx / empty.fx - 1) > 0.02 || Math.abs(view.fy / empty.fy - 1) > 0.02)) {
    return { error: 'The depth grids changed size. Keep the phone upright and retry.' }
  }
  const scan = { front: silhouette(empty, front), side: silhouette(empty, side) }
  for (const view of [scan.front, scan.side]) {
    const occupied = view.rows.map((row, y) => row.length ? y : -1).filter((y) => y >= 0)
    if (occupied.length < view.height * 0.18) {
      return { error: 'No clear silhouette. Start with an empty view and stand away from the wall.' }
    }
    if (fullHeightCm === undefined) continue
    const top = occupied[0]
    const bottom = occupied[occupied.length - 1]
    const span = bottom - top + 1
    if (top < 2 || bottom >= view.height - 2 || span < view.height * 0.53 || occupied.length < span * 0.84) {
      return { error: 'Fit your head and feet in both views. Keep a little space above and below.' }
    }
    // Rough framing check only. Never overwrite a measured standing height.
    const torso = view.rows.slice(top + Math.floor(span * 0.3), top + Math.floor(span * 0.55))
    const z = median(torso.flatMap((row) => row.map((s) => s.near)))
    const estimatedHeight = span * (z + 130) / empty.fy / 10
    if (!z || !Number.isFinite(fullHeightCm) || Math.abs(estimatedHeight / fullHeightCm - 1) > 0.22) {
      return { error: 'The scan and your height disagree. Check your height, framing and phone angle.' }
    }
  }
  return scan
}

function band(view: Silhouette, mark: Point) {
  const spans: Span[] = []
  const y = Math.floor(mark.y)
  for (let line = y - 2; line <= y + 2; line++) {
    const span = view.rows[line]?.find(({ left, right }) => mark.x >= left && mark.x < right)
    if (span && span.left > 1 && span.right < view.width - 1 && span.near > 0) spans.push(span)
  }
  if (spans.length < 4) return null
  const width = median(spans.map((s) => s.right - s.left))
  const near = median(spans.map((s) => s.near))
  if (width < 8 || width > view.fx * 0.95 ||
    spans.filter((s) => Math.abs((s.right - s.left) / width - 1) < 0.15 && Math.abs(s.near - near) < 50).length < 4) {
    return null
  }
  return { ratio: width / view.fx, near }
}

export interface Section {
  widthCm: number
  depthCm: number
  girthCm: number
}

/** Estimate an elliptical cross-section from two perpendicular, near-centred views. */
export function measureSection(scan: BodyScan, front: Point, side: Point): Section | { error: string } {
  const a = band(scan.front, front)
  const b = band(scan.side, side)
  if (!a || !b) return { error: 'Tap inside the same body part on both views. Both edges must be visible.' }
  // At the silhouette the rays are tangent to the ellipse. Correct for the
  // distance from the nearest surface to the centre using the opposite view.
  let width = 0
  let depth = 0
  for (let pass = 0; pass < 6; pass++) {
    width = a.ratio * Math.sqrt(a.near * (a.near + depth))
    depth = b.ratio * Math.sqrt(b.near * (b.near + width))
  }
  // Ramanujan's ellipse circumference approximation. Diameters are in mm.
  const h = ((width - depth) / (width + depth)) ** 2
  const girth = Math.PI * (width + depth) / 2 * (1 + 3 * h / (10 + Math.sqrt(4 - 3 * h)))
  if (width / depth > 2.5 || depth / width > 2.5 || girth > 3000 || girth < 50) {
    return { error: 'The two outlines disagree. Separate nearby limbs and check the marks.' }
  }
  return { widthCm: width / 10, depthCm: depth / 10, girthCm: girth / 10 }
}
