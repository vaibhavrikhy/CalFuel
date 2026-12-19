export type WaterUnit = 'ml' | 'oz'

export const ML_PER_OZ = 29.5735

export const QUICK_ADD: Record<WaterUnit, number[]> = { ml: [250, 500, 750], oz: [8, 16, 24] }

export const DEFAULT_TARGET_ML = 2000

export const toMl = (n: number, unit: WaterUnit) => (unit === 'oz' ? n * ML_PER_OZ : n)
export const fromMl = (ml: number, unit: WaterUnit) => (unit === 'oz' ? ml / ML_PER_OZ : ml)

export function showWater(ml: number, unit: WaterUnit): string {
  if (unit === 'oz') return `${Math.round(ml / ML_PER_OZ)} oz`
  return ml >= 1000 ? `${Math.round(ml / 100) / 10} L` : `${Math.round(ml)} ml`
}
