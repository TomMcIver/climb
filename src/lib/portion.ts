import { pileDensity, type Food, type FoodForm } from '../data/foods'

export type ShapeKind = 'flat' | 'mound' | 'heap'
export type PortionMethod = 'scale' | 'volume' | 'depth' | 'count' | 'spoon'

export interface PortionRequest {
  food: Food
  form: FoodForm
  method: PortionMethod
  grams?: number
  count?: number
  spoons?: number
  areaCm2?: number
  heightCm?: number
  shape?: ShapeKind
  heightIsPeak?: boolean
  volumeCm3?: number
  plateDiameterCm?: number
}

export interface PortionEstimate {
  grams: number
  gramsLow: number
  gramsHigh: number
  volumeCm3: number | null
  density: number | null
  kcal: number
  kcalLow: number
  kcalHigh: number
  protein: number
  carb: number
  fat: number
  method: PortionMethod
  notes: string[]
}

const SHAPE_PEAK: Record<ShapeKind, number> = {
  flat: 0.95,
  mound: 0.52,
  heap: 0.68,
}

const SHAPE_SPREAD: Record<ShapeKind, number> = {
  flat: 0.08,
  mound: 0.18,
  heap: 0.22,
}

export function shapeFactor(shape: ShapeKind, heightIsPeak: boolean): number {
  if (!heightIsPeak) return shape === 'flat' ? 0.98 : 0.9
  return SHAPE_PEAK[shape]
}

export function volumeFromSideView(areaCm2: number, heightCm: number, shape: ShapeKind, heightIsPeak: boolean): number {
  return Math.max(0, areaCm2) * Math.max(0, heightCm) * shapeFactor(shape, heightIsPeak)
}

export function plateAreaCm2(diameterCm: number): number {
  const radius = diameterCm / 2
  return Math.PI * radius * radius
}

export function densityFor(food: Food, form: FoodForm): { density: number; spread: number } | null {
  if ((form === 'liquid') !== (food.defaultForm === 'liquid')) return null
  if (form === 'pile') {
    const density = pileDensity(food)
    if (!density) return null
    return { density, spread: food.pileSpread }
  }
  if (food.solidDensity) return { density: food.solidDensity, spread: food.solidSpread ?? 0.08 }
  if (form === 'liquid') {
    const density = pileDensity(food)
    if (!density) return null
    return { density, spread: food.pileSpread }
  }
  return null
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

function nutrition(food: Food, grams: number, gramsLow: number, gramsHigh: number, extras: Omit<PortionEstimate, 'grams' | 'gramsLow' | 'gramsHigh' | 'kcal' | 'kcalLow' | 'kcalHigh' | 'protein' | 'carb' | 'fat'>): PortionEstimate | { error: string } {
  if (!Number.isFinite(grams) || round1(grams) <= 0 || grams > 100_000) {
    return { error: 'Check the portion size. Enter a weight between 0.1 g and 100 kg.' }
  }
  const scale = grams / 100
  return {
    grams: round1(grams),
    gramsLow: round1(gramsLow),
    gramsHigh: round1(gramsHigh),
    kcal: Math.round(food.kcal * scale),
    kcalLow: Math.round(food.kcal * (gramsLow / 100)),
    kcalHigh: Math.round(food.kcal * (gramsHigh / 100)),
    protein: round1(food.protein * scale),
    carb: round1(food.carb * scale),
    fat: round1(food.fat * scale),
    ...extras,
  }
}

function band(grams: number, spread: number): { low: number; high: number } {
  const safe = Math.max(0.02, spread)
  return { low: grams * (1 - safe), high: grams * (1 + safe) }
}

export function estimatePortion(request: PortionRequest): PortionEstimate | { error: string } {
  const { food, form, method } = request
  const notes: string[] = [food.densityNote]

  if (method === 'scale') {
    const grams = request.grams ?? 0
    if (!(grams > 0)) return { error: 'Enter the scale weight in grams.' }
    notes.unshift('Using the weight you entered.')
    return nutrition(food, grams, grams, grams, {
      volumeCm3: null,
      density: null,
      method,
      notes,
    })
  }

  if (method === 'count') {
    if (!food.eachGrams || !food.eachLabel) return { error: `${food.name} has no standard piece weight. Weigh it.` }
    const count = request.count ?? 0
    if (!(count > 0)) return { error: 'Enter how many pieces.' }
    const grams = count * food.eachGrams
    const spread = 0.15
    const range = band(grams, spread)
    notes.unshift(`${food.eachLabel} is a typical weight, not a measurement of this piece.`)
    return nutrition(food, grams, range.low, range.high, {
      volumeCm3: null,
      density: null,
      method,
      notes,
    })
  }

  if (method === 'spoon') {
    if (!food.spoonGrams || !food.spoonLabel) return { error: `${food.name} has no spoon weight. Weigh it.` }
    const spoons = request.spoons ?? 0
    if (!(spoons > 0)) return { error: 'Enter how many spoons.' }
    const grams = spoons * food.spoonGrams
    const range = band(grams, 0.08)
    notes.unshift(`${food.spoonLabel} uses the USDA spoon weight. A heaped spoon weighs more.`)
    return nutrition(food, grams, range.low, range.high, {
      volumeCm3: null,
      density: null,
      method,
      notes,
    })
  }

  const density = densityFor(food, form)
  if (!density) {
    return { error: `${food.name} needs a scale weight for this form. Volume alone cannot become grams without a density.` }
  }

  let volume = request.volumeCm3 ?? 0
  let volumeSpread = 0.08
  if (method === 'volume') {
    const area = request.areaCm2 ?? 0
    const height = request.heightCm ?? 0
    const shape = request.shape ?? 'flat'
    if (!(request.plateDiameterCm && Number.isFinite(request.plateDiameterCm) && request.plateDiameterCm > 0)) {
      return { error: 'Measure the plate or bowl diameter. A photo has no size until something known is measured.' }
    }
    if (!(area > 0) || !(height > 0)) return { error: 'Enter a plate share or food area, then the peak height. You can also mark both photos.' }
    const plateArea = plateAreaCm2(request.plateDiameterCm)
    if (area > plateArea * 1.15) return { error: 'That food area is larger than the plate. Check the outline and the diameter.' }
    volume = volumeFromSideView(area, height, shape, request.heightIsPeak ?? true)
    volumeSpread = Math.hypot(0.08, 0.12, SHAPE_SPREAD[shape])
    notes.unshift('Top view gives area. Side view gives height. Shape turns peak height into volume.')
  } else if (method === 'depth') {
    if (!(volume > 0)) return { error: 'The depth capture did not produce a food volume.' }
    volumeSpread = 0.1
    notes.unshift('Estimated from the marked surface and food density. Check with a scale when possible.')
  }

  if (!(volume > 0)) return { error: 'Volume is missing.' }

  const grams = volume * density.density
  const spread = Math.hypot(volumeSpread, density.spread)
  const range = band(grams, spread)
  notes.push(`Density used: ${density.density.toFixed(3)} g/ml.`)
  return nutrition(food, grams, range.low, range.high, {
    volumeCm3: round1(volume),
    density: density.density,
    method,
    notes,
  })
}

export function isPortionEstimate(value: PortionEstimate | { error: string }): value is PortionEstimate {
  return !('error' in value)
}
