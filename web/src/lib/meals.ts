export interface MealItem {
  name: string
  kcal: number
}

export interface Meal {
  id: string
  date: string
  at: string
  text: string
  raw?: string
  kcal: number
  p: number
  c: number
  f: number
  sugar?: number
  alcohol?: number
  items?: MealItem[]
  assumptions?: string
  note?: string
}

export const SLOTS = ['Breakfast', 'Lunch', 'Snacks', 'Dinner'] as const
export type Slot = (typeof SLOTS)[number]

export const SLOT_HOUR: Record<Slot, number> = { Breakfast: 8, Lunch: 13, Snacks: 17, Dinner: 20 }

export function slotOf(m: Meal): Slot {
  const h = new Date(m.at).getHours()
  return h < 11 ? 'Breakfast' : h < 16 ? 'Lunch' : h < 19 ? 'Snacks' : 'Dinner'
}

export function sumMeals(list: Meal[]) {
  return list.reduce(
    (a, m) => ({ kcal: a.kcal + m.kcal, p: a.p + m.p, c: a.c + m.c, f: a.f + m.f }),
    { kcal: 0, p: 0, c: 0, f: 0 },
  )
}
