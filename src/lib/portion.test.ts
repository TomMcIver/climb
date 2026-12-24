import { describe, expect, it } from 'vitest'
import { getFood, pileDensity } from '../data/foods'
import { areaCm2, polygonArea, volumeFromDepthCm3 } from './geometry'
import { estimatePortion, isPortionEstimate, plateAreaCm2, volumeFromSideView } from './portion'

const rice = getFood('rice-white')
const chicken = getFood('chicken-breast')
const salmon = getFood('salmon')

describe('portion measurement', () => {
  it('uses the USDA cup weight for cooked white rice', () => {
    expect(pileDensity(rice)).toBeCloseTo(158 / 236.588, 5)
  })

  it('turns a measured rice pile into grams and a range', () => {
    const area = plateAreaCm2(26) * 0.4
    const volume = volumeFromSideView(area, 3, 'mound', true)
    const estimate = estimatePortion({
      food: rice,
      form: 'pile',
      method: 'volume',
      plateDiameterCm: 26,
      areaCm2: area,
      heightCm: 3,
      shape: 'mound',
      heightIsPeak: true,
    })
    expect(isPortionEstimate(estimate)).toBe(true)
    if (!isPortionEstimate(estimate)) return
    expect(estimate.volumeCm3).toBeCloseTo(volume, 0)
    expect(estimate.grams).toBeCloseTo(volume * (158 / 236.588), 0)
    expect(estimate.gramsLow).toBeLessThan(estimate.grams)
    expect(estimate.gramsHigh).toBeGreaterThan(estimate.grams)
    expect(estimate.kcal).toBe(Math.round(rice.kcal * (estimate.grams / 100)))
  })

  it('refuses a photo estimate when the plate was not measured', () => {
    const estimate = estimatePortion({
      food: rice,
      form: 'pile',
      method: 'volume',
      areaCm2: 80,
      heightCm: 2,
      shape: 'flat',
    })
    expect(isPortionEstimate(estimate)).toBe(false)
  })

  it('uses solid density for a chicken fillet and pile density for chopped chicken', () => {
    const solid = estimatePortion({
      food: chicken,
      form: 'solid',
      method: 'volume',
      plateDiameterCm: 26,
      areaCm2: 40,
      heightCm: 2,
      shape: 'flat',
    })
    const pile = estimatePortion({
      food: chicken,
      form: 'pile',
      method: 'volume',
      plateDiameterCm: 26,
      areaCm2: 40,
      heightCm: 2,
      shape: 'flat',
    })
    expect(isPortionEstimate(solid) && isPortionEstimate(pile)).toBe(true)
    if (!isPortionEstimate(solid) || !isPortionEstimate(pile)) return
    expect(solid.grams).toBeGreaterThan(pile.grams * 1.4)
  })

  it('asks for a scale when salmon has no density', () => {
    const estimate = estimatePortion({
      food: salmon,
      form: 'solid',
      method: 'volume',
      plateDiameterCm: 26,
      areaCm2: 50,
      heightCm: 2,
      shape: 'flat',
    })
    expect(isPortionEstimate(estimate)).toBe(false)
  })

  it('collapses the range when the food was weighed', () => {
    const estimate = estimatePortion({ food: rice, form: 'pile', method: 'scale', grams: 180 })
    expect(isPortionEstimate(estimate)).toBe(true)
    if (!isPortionEstimate(estimate)) return
    expect(estimate.grams).toBe(180)
    expect(estimate.gramsLow).toBe(180)
    expect(estimate.gramsHigh).toBe(180)
    expect(estimate.kcal).toBe(234)
  })

  it('measures polygon area and depth volume from known geometry', () => {
    const square = polygonArea([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ])
    expect(square).toBe(100)
    expect(areaCm2(square, 0.5)).toBe(25)

    const width = 4
    const height = 4
    const depthM = new Float32Array(width * height).fill(0.4)
    const foodMask = new Uint8Array(width * height)
    const plateMask = new Uint8Array(width * height).fill(1)
    foodMask[5] = 1
    foodMask[6] = 1
    depthM[5] = 0.38
    depthM[6] = 0.38
    plateMask[5] = 0
    plateMask[6] = 0
    const volume = volumeFromDepthCm3({
      depthM,
      width,
      height,
      foodMask,
      plateMask,
      metresPerPixelX: 0.01,
      metresPerPixelY: 0.01,
    })
    expect(volume?.volumeCm3).toBeCloseTo(4, 5)
  })
})
