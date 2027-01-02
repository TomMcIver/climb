import { describe, expect, it } from 'vitest'
import { analyseBody, measureSection, relativeFatMass } from './body'
import type { DepthGrid } from './lidar'

describe('Optional adult Relative Fat Mass estimate', () => {
  it('requires an explicit adult selection and uses the published height-to-waist equation', () => {
    expect(relativeFatMass(180, 90, false, 'men')).toBeNull()
    expect(relativeFatMass(180, 90, true, '')).toBeNull()
    expect(relativeFatMass(180, 90, true, 'men')).toBe(24)
    expect(relativeFatMass(180, 90, true, 'women')).toBe(36)
    expect(relativeFatMass(180, 0, true, 'men')).toBeNull()
    expect(relativeFatMass(0, 90, true, 'women')).toBeNull()
    expect(relativeFatMass(180, Infinity, true, 'men')).toBeNull()
    expect(relativeFatMass(175, 40, true, 'women')).toBeNull()
  })
})

function grid(span: number, distance = 1000): DepthGrid {
  const width = 100
  const height = 140
  return {
    width, height, fx: 109.545, fy: 109.545, cx: 50, cy: 70,
    millimetres: Array.from({ length: width * height }, (_, i) => {
      const x = i % width
      const y = Math.floor(i / width)
      return y >= 10 && y < 130 && x >= 50 - span / 2 && x < 50 + span / 2 ? distance : 3000
    }),
  }
}

describe('Front and side LiDAR measurements', () => {
  it('uses two calibrated views of the same section and reports physical size', () => {
    const scan = analyseBody({ empty: grid(0), front: grid(20), side: grid(20) })
    if ('error' in scan) throw new Error(scan.error)
    const mark = { x: 50, y: 70 }
    const result = measureSection(scan, mark, mark)
    if ('error' in result) throw new Error(result.error)
    // Silhouette of a cylinder with a 10 cm radius at 110 cm from the lens.
    expect(result.widthCm).toBeCloseTo(20, 1)
    expect(result.girthCm).toBeCloseTo(62.83, 1)
  })

  it('rejects an empty scene, cropped full-body views and inconsistent scale', () => {
    const empty = grid(0)
    expect(analyseBody({ empty, front: empty, side: empty })).toHaveProperty('error')
    const full = { empty, front: grid(20), side: grid(20) }
    expect(analyseBody(full, 125)).toHaveProperty('front')
    expect(analyseBody(full, 190)).toHaveProperty('error')
    full.front.millimetres.fill(1000, 0, 1000)
    expect(analyseBody(full, 125)).toHaveProperty('error')
  })

  it('keeps the selected limb separate from another visible limb and rejects gaps', () => {
    const limb = grid(12)
    for (let i = 10; i < 130; i++) limb.millimetres.fill(1000, i * 100 + 15, i * 100 + 35)
    const scan = analyseBody({ empty: grid(0), front: limb, side: limb })
    if ('error' in scan) throw new Error(scan.error)
    const mark = { x: 50, y: 70 }
    const result = measureSection(scan, mark, mark)
    if ('error' in result) throw new Error(result.error)
    expect(result.widthCm).toBeLessThan(12)
    expect(measureSection(scan, mark, { x: 40, y: 70 })).toHaveProperty('error')
  })
})
