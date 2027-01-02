import type { Food, FoodForm } from '../data/foods'
import type { MealItem, MealLog, Nutrients, PortionMethod } from '../types'
import { uid } from './format'
import { areaCm2, cmPerPixel, distance, polygonArea, type Point } from './geometry'
import { densityFor, estimatePortion, plateAreaCm2, type PortionEstimate, type ShapeKind } from './portion'

export interface DraftFood {
  id: string
  food: Food
  form: FoodForm
  method: PortionMethod
  grams: string
  count: string
  spoons: string
  share: string
  area: string
  height: string
  shape: ShapeKind
  polygon: Point[]
  sideHeight: Point[]
  volumeCm3?: number
}

export interface Calibration {
  diameter: string
  top: Point[]
  side: Point[]
}

export function decimal(input: string): number {
  const value = input.trim().replace(',', '.')
  return /^(?:\d+\.?\d*|\.\d+)$/.test(value) ? Number(value) : NaN
}

export function blankDraft(food: Food, canScan: boolean): DraftFood {
  const canMeasure = densityFor(food, food.defaultForm)
  const defaultVolume = canScan && food.defaultForm !== 'liquid' ? 'depth' : 'volume'
  return {
    id: uid('food'), food, form: food.defaultForm,
    method: food.eachGrams ? 'count' : food.spoonGrams ? 'spoon' : canMeasure ? defaultVolume : 'scale',
    grams: '', count: '1', spoons: '1', share: '', area: '', height: '',
    shape: food.defaultForm === 'pile' ? 'mound' : 'flat',
    polygon: [], sideHeight: [],
  }
}

export function labelledFood(id: string, name: string, nutrients: Nutrients): Food {
  return {
    id, name, preparation: `Your label · ${Math.round(nutrients.kcal)} kcal per 100 g`,
    kcal: nutrients.kcal, protein: nutrients.protein, carb: nutrients.carb, fat: nutrients.fat,
    defaultForm: 'solid', pileSpread: 0,
    densityNote: 'Use the weight of your portion. A nutrition label gives nutrients per 100 g, without a volume density.',
  }
}

export function previousLabels(meals: MealLog[]) {
  const foods = new Map<string, Food>()
  for (const meal of meals) {
    for (const item of meal.items) {
      if (item.labelPer100g && !foods.has(item.foodId)) {
        foods.set(item.foodId, labelledFood(item.foodId, item.name, item.labelPer100g))
      }
    }
  }
  return [...foods.values()]
}

function scaleFor(diameter: number, edge: Point[]) {
  return edge.length === 2 ? cmPerPixel(diameter, distance(edge[0], edge[1])) : null
}

// Keep the original marks. Re-derive physical sizes whenever calibration changes,
// without rescaling measurements entered directly in centimetres.
export function measurements(draft: DraftFood, calibration: Calibration) {
  const diameter = decimal(calibration.diameter)
  const plate = plateAreaCm2(diameter)
  const top = scaleFor(diameter, calibration.top)
  const side = scaleFor(diameter, calibration.side)
  const share = decimal(draft.share)
  let area = decimal(draft.area)
  if (draft.polygon.length) {
    area = top ? areaCm2(polygonArea(draft.polygon), top) : NaN
  } else if (draft.share) {
    area = plate * share / 100
  }
  let height = decimal(draft.height)
  if (draft.sideHeight.length) {
    const [base, peak] = draft.sideHeight
    const [a, b] = calibration.side
    // Project onto the normal of the plate edge. Camera roll and sideways
    // differences between the base and peak taps must not inflate height.
    height = side && peak
      ? Math.abs((b.x - a.x) * (peak.y - base.y) - (b.y - a.y) * (peak.x - base.x)) * side / distance(a, b)
      : NaN
  }
  return { diameter, area, height, share: area / plate * 100 }
}

export function estimateDraft(draft: DraftFood, calibration: Calibration) {
  const { diameter, area, height } = measurements(draft, calibration)
  if (draft.method === 'volume' && draft.share && !(decimal(draft.share) <= 100)) {
    return { error: 'Enter a plate share between 0 and 100%.' }
  }
  return estimatePortion({
    food: draft.food, form: draft.form, method: draft.method,
    grams: decimal(draft.grams), count: decimal(draft.count), spoons: decimal(draft.spoons),
    areaCm2: area, heightCm: height, shape: draft.shape, heightIsPeak: true,
    plateDiameterCm: diameter, volumeCm3: draft.volumeCm3,
  })
}

// Keep camera data, outlines and unsaved inputs out of the persisted log.
export function mealItem(draft: DraftFood, estimate: PortionEstimate): MealItem {
  const { grams, gramsLow, gramsHigh, kcal, kcalLow, kcalHigh, protein, carb, fat, volumeCm3 } = estimate
  const food = draft.food
  return {
    id: draft.id, foodId: food.id, name: food.name, form: draft.form, method: draft.method,
    labelPer100g: food.fdcId ? undefined : { kcal: food.kcal, protein: food.protein, carb: food.carb, fat: food.fat },
    grams, gramsLow, gramsHigh, kcal, kcalLow, kcalHigh, protein, carb, fat, volumeCm3,
  }
}

export const methodLabel: Record<PortionMethod, string> = {
  scale: 'Weighed', volume: 'Measured', count: 'Pieces', spoon: 'Spoons', depth: 'LiDAR',
}

export function mealTotals(items: MealItem[]) {
  const totals = { kcal: 0, kcalLow: 0, kcalHigh: 0, grams: 0, protein: 0, carb: 0, fat: 0 }
  for (const item of items) {
    totals.kcal += item.kcal
    totals.kcalLow += item.kcalLow
    totals.kcalHigh += item.kcalHigh
    totals.grams += item.grams
    totals.protein += item.protein
    totals.carb += item.carb
    totals.fat += item.fat
  }
  return totals
}
