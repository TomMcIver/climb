import { describe, expect, it } from 'vitest'
import { measureDepthPhoto, type DepthPhoto } from './lidar'

function sample(): DepthPhoto {
  const width = 80
  const height = 100
  // A 20 by 20 pixel block at 40 cm in front of a level plate at 50 cm.
  const millimetres = Array.from({ length: width * height }, (_, i) => {
    const x = i % width
    const y = Math.floor(i / width)
    return x >= 30 && x < 50 && y >= 40 && y < 60 ? 400 : 500
  })
  return { width, height, fx: 100, fy: 100, cx: 40, cy: 50, millimetres, image: 'data:image/jpeg;base64,/9j/2Q==' }
}

const plate = [{ x: 15, y: 20 }, { x: 65, y: 20 }, { x: 40, y: 80 }]
const food = [{ x: 30, y: 40 }, { x: 50, y: 40 }, { x: 50, y: 60 }, { x: 30, y: 60 }]

describe('LiDAR meal measurement', () => {
  it('integrates only the outlined surface in physical units using camera calibration', () => {
    const result = measureDepthPhoto(sample(), plate, food)
    if ('error' in result) throw new Error(result.error)
    // A square frustum, 8 cm across the top, 10 cm across the base, 10 cm tall.
    expect(result.volumeCm3).toBeCloseTo(813.333, 2)
    expect(result.samples).toBe(400)
  })

  it('rejects a flat plate, poor coverage or a degenerate plate reference', () => {
    const frame = sample()
    expect(measureDepthPhoto(frame, [plate[0], plate[0], plate[1]], food)).toHaveProperty('error')
    for (let i = 0; i < frame.millimetres.length; i += 2) frame.millimetres[i] = 0
    expect(measureDepthPhoto(frame, plate, food)).toHaveProperty('error')
    frame.millimetres.fill(500)
    expect(measureDepthPhoto(frame, plate, food)).toHaveProperty('error')
  })

  it('does not mistake a tilted empty plate for a meal', () => {
    const frame = sample()
    frame.millimetres = frame.millimetres.map((_, i) => Math.round(500 / (1 + 0.002 * ((i % 80) - 40))))
    const emptyEdge = food.map(({ x, y }) => ({ x: x + 16, y }))
    expect(measureDepthPhoto(frame, plate, emptyEdge)).toHaveProperty('error')
  })

  it('rejects an empty plate with depth jitter while keeping a raised portion', () => {
    const frame = sample()
    // Alternating positive and negative noise has no average height.
    frame.millimetres = frame.millimetres.map((_, i) => 500 + [-6, 0, 6, 0][i % 4])
    expect(measureDepthPhoto(frame, plate, food)).toHaveProperty('error')
    for (let y = 40; y < 60; y++) {
      for (let x = 30; x < 50; x++) frame.millimetres[y * 80 + x] -= 30
    }
    const raised = measureDepthPhoto(frame, plate, food)
    if ('error' in raised) throw new Error(raised.error)
    expect(raised.volumeCm3).toBeCloseTo(282.36, 0)
  })
})
