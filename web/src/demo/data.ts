import { localDate, localDateTimeAt, shiftDate } from '../lib/dates'
import type { Score } from '../lib/skin'
import type { Profile } from '../lib/targets'

export interface DemoMeal {
  id: string
  date: string
  eatenAt: string
  label: string
  rawText: string
  items: { name: string; kcal: number; p: number; c: number; f: number; s?: number }[]
  kcal: number
  protein: number
  carbs: number
  fat: number
  sugar: number | null
  alcoholStd: number
  assumptions: string
  note: string
}

export interface DemoSkinNote {
  id: string
  date: string
  notedAt: string
  severity: 0 | 1 | 2 | 3 | null
  score: Score | null
  text: string
  tags: string[]
}

export interface DemoWater {
  id: string
  date: string
  loggedAt: string
  ml: number
}

export interface Food {
  label: string
  rawText: string
  kcal: number
  p: number
  c: number
  f: number
  s: number
  alcohol?: number
}

const food = (label: string, rawText: string, kcal: number, p: number, c: number, f: number, s: number, alcohol = 0): Food =>
  ({ label, rawText, kcal, p, c, f, s, alcohol })

export const BREAKFASTS = [
  food('Greek yogurt, berries and granola', 'greek yogurt with berries and granola', 380, 24, 48, 10, 24),
  food('Scrambled eggs on toast', '2 scrambled eggs on sourdough toast', 420, 22, 34, 21, 3),
  food('Oatmeal with banana', 'oatmeal with banana and peanut butter', 450, 14, 66, 15, 20),
  food('Protein smoothie', 'protein smoothie with banana and oat milk', 330, 28, 42, 6, 22),
]
export const LUNCHES = [
  food('Chicken burrito bowl', 'chicken burrito bowl with rice, beans and salsa', 680, 45, 78, 18, 6),
  food('Turkey avocado sandwich', 'turkey and avocado sandwich', 520, 32, 46, 22, 6),
  food('Salmon poke bowl', 'salmon poke bowl', 610, 34, 70, 20, 10),
  food('Chicken Caesar salad', 'chicken caesar salad', 540, 40, 18, 34, 4),
]
export const SNACKS = [
  food('Apple and almonds', 'apple and a handful of almonds', 260, 6, 28, 15, 19),
  food('Protein bar', 'protein bar', 210, 20, 22, 7, 6),
  food('Hummus and carrots', 'hummus and carrot sticks', 220, 7, 22, 12, 6),
]
export const DINNERS = [
  food('Grilled salmon, rice and greens', 'grilled salmon with rice and green beans', 640, 42, 55, 24, 4),
  food('Spaghetti bolognese', 'spaghetti bolognese', 760, 38, 88, 26, 12),
  food('Chicken stir-fry with noodles', 'chicken stir-fry with noodles', 690, 40, 75, 22, 14),
  food('Steak, potatoes and salad', 'steak with roast potatoes and salad', 780, 50, 50, 40, 5),
]
export const PIZZA = food('Margherita pizza, 3 slices', '3 slices of margherita pizza', 840, 33, 96, 33, 9)
export const WINE = food('Red wine, 2 glasses', '2 glasses of red wine', 250, 0, 8, 0, 2, 2.4)
export const BEER = food('Beer, 2 cans', '2 cans of beer', 300, 2, 26, 0, 0, 2.6)

const NOTES = [
  'Good protein start. Plenty of room left for lunch.',
  'Nice balance of protein and carbs.',
  'Solid dinner. You finished close to your calorie target.',
  'Lighter on protein than usual: a yogurt or shake later would help.',
]

export const PROFILE: Profile = {
  displayName: 'Sam',
  age: 29,
  sex: 'm',
  heightIn: 70,
  weightLb: 182,
  activity: 1.375,
  goal: 'lose',
  healthNotes: '',
  customKcal: null,
  customProtein: null,
  customCarbs: null,
  customFat: null,
  drinksAlcohol: true,
  tracksSkin: true,
}

export interface DemoState {
  profile: Profile
  meals: DemoMeal[]
  skin: DemoSkinNote[]
  water: DemoWater[]
  waterSettings: { targetMl: number | null; unit: 'ml' | 'oz'; remind: boolean; remindFrom: number; remindTo: number; remindEveryMin: number; timeZone: string }
}

let n = 0
export const newId = () => `demo-${++n}`

export function toMeal(f: Food, date: string, hour: number, note = ''): DemoMeal {
  return {
    id: newId(), date, eatenAt: localDateTimeAt(date, hour), label: f.label, rawText: f.rawText,
    items: [{ name: f.label, kcal: f.kcal, p: f.p, c: f.c, f: f.f, s: f.s }],
    kcal: f.kcal, protein: f.p, carbs: f.c, fat: f.f, sugar: f.s, alcoholStd: f.alcohol ?? 0,
    assumptions: '', note,
  }
}

export function seed(): DemoState {
  const today = localDate()
  const hourNow = new Date().getHours()
  const meals: DemoMeal[] = []
  const skin: DemoSkinNote[] = []
  const water: DemoWater[] = []
  const wineNights = new Set([2, 6, 10, 13])
  const pizzaNights = new Set([2, 10])
  const flareDays = new Map([[1, 4], [5, 3], [9, 4], [12, 3]])
  const calmDays = new Map([[3, 0], [7, 1], [11, 0], [14, 1]])

  for (let back = 14; back >= 0; back--) {
    const d = shiftDate(today, -back)
    const i = back
    if (back === 0) {
      meals.push(toMeal(BREAKFASTS[0], d, 8, NOTES[0]))
      if (hourNow >= 12) meals.push(toMeal(LUNCHES[0], d, 12, NOTES[1]))
      if (hourNow >= 16) meals.push(toMeal(SNACKS[0], d, 16))
    } else {
      meals.push(toMeal(BREAKFASTS[i % 4], d, 8))
      meals.push(toMeal(LUNCHES[(i + 1) % 4], d, 13))
      if (i % 2 === 0) meals.push(toMeal(SNACKS[i % 3], d, 16))
      meals.push(toMeal(pizzaNights.has(back) ? PIZZA : DINNERS[(i + 2) % 4], d, 19, i % 3 === 0 ? NOTES[2] : ''))
      if (wineNights.has(back)) meals.push(toMeal(WINE, d, 20))
      if (back === 8) meals.push(toMeal(BEER, d, 20))
    }

    const flare = flareDays.get(back)
    const calm = calmDays.get(back)
    if (flare !== undefined) {
      skin.push({ id: newId(), date: d, notedAt: localDateTimeAt(d, 9), severity: flare >= 4 ? 3 : 2, score: flare as Score,
        text: 'Itchy inner elbows and neck since waking up', tags: back === 5 || back === 12 ? ['Itchy', 'Poor sleep'] : ['Itchy'] })
    } else if (calm !== undefined) {
      skin.push({ id: newId(), date: d, notedAt: localDateTimeAt(d, 21), severity: calm === 0 ? 0 : 1, score: calm as Score,
        text: calm === 0 ? 'Skin calm today' : 'A little dry, otherwise fine', tags: [] })
    }

    const glasses = back === 0 ? 4 : 6 + (i % 4)
    for (let g = 0; g < glasses; g++) {
      water.push({ id: newId(), date: d, loggedAt: localDateTimeAt(d, Math.min(21, 8 + Math.floor(g * 1.5))), ml: 250 })
    }
  }

  return {
    profile: { ...PROFILE },
    meals,
    skin,
    water,
    waterSettings: { targetMl: 2500, unit: 'ml', remind: false, remindFrom: 9, remindTo: 21, remindEveryMin: 120, timeZone: 'UTC' },
  }
}
