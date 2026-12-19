export type Goal = 'lose' | 'lose_slow' | 'maintain' | 'gain'

export interface Profile {
  age: number
  sex: 'm' | 'f'
  heightIn: number
  weightLb: number
  activity: number
  goal: Goal
  healthNotes: string
  displayName: string
  customKcal: number | null
  customProtein: number | null
  customCarbs: number | null
  customFat: number | null
  drinksAlcohol: boolean | null
  tracksSkin: boolean | null
}

type CustomKey = 'customKcal' | 'customProtein' | 'customCarbs' | 'customFat'

export const CUSTOM_LIMITS: Record<CustomKey, { min: number; max: number; name: string }> = {
  customKcal: { min: 800, max: 6000, name: 'Calorie goal' },
  customProtein: { min: 0, max: 600, name: 'Protein goal' },
  customCarbs: { min: 0, max: 1000, name: 'Carb goal' },
  customFat: { min: 0, max: 400, name: 'Fat goal' },
}
const CUSTOM_KEYS = Object.keys(CUSTOM_LIMITS) as CustomKey[]

export const ACTIVITY_LEVELS = [1.2, 1.375, 1.55, 1.725]

const PREVIEW: Profile = {
  age: 30,
  sex: 'm',
  heightIn: 68,
  weightLb: 170,
  activity: 1.375,
  goal: 'maintain',
  healthNotes: '',
  displayName: '',
  customKcal: null,
  customProtein: null,
  customCarbs: null,
  customFat: null,
  drinksAlcohol: null,
  tracksSkin: null,
}

export const GOALS: Record<Goal, { name: string; delta: number; protein: number }> = {
  lose: { name: 'Lose ~1 lb/wk', delta: -500, protein: 0.85 },
  lose_slow: { name: 'Lose ~0.5 lb/wk', delta: -250, protein: 0.85 },
  maintain: { name: 'Maintain', delta: 0, protein: 0.8 },
  gain: { name: 'Lean gain', delta: 250, protein: 0.9 },
}

export interface Targets {
  kcal: number
  protein: number
  carbs: number
  fat: number
  tdee: number
  bmi: number
}

export function profileProblem(p: Profile): string | null {
  if (!p.displayName.trim()) return 'Enter your name.'
  if (p.displayName.trim().length > 40) return 'Use a name of 40 letters or fewer.'
  if (!Number.isFinite(p.age) || p.age < 13 || p.age > 100) return 'Age must be between 13 and 100.'
  if (p.sex !== 'm' && p.sex !== 'f') return 'Choose male or female, which is used only for the calorie formula.'
  if (!Number.isFinite(p.heightIn) || p.heightIn < 48 || p.heightIn > 90) return 'Height must be between 4 ft 0 in and 7 ft 6 in.'
  if (!Number.isFinite(p.weightLb) || p.weightLb < 70 || p.weightLb > 600) return 'Weight must be between 70 and 600 lb.'
  if (!ACTIVITY_LEVELS.includes(p.activity)) return 'Choose how active you are.'
  if (!(p.goal in GOALS)) return 'Choose a goal.'
  for (const k of CUSTOM_KEYS) {
    const v = p[k]
    const { min, max, name } = CUSTOM_LIMITS[k]
    if (v !== null && (!Number.isInteger(v) || v < min || v > max)) return `${name} must be a whole number from ${min.toLocaleString()} to ${max.toLocaleString()}.`
  }
  return null
}

export function previewProfile(p: Profile): Profile {
  const ok = (n: number, lo: number, hi: number, fallback: number) => (Number.isFinite(n) && n >= lo && n <= hi ? n : fallback)
  return {
    age: ok(p.age, 13, 100, PREVIEW.age),
    sex: p.sex === 'f' ? 'f' : 'm',
    heightIn: ok(p.heightIn, 48, 90, PREVIEW.heightIn),
    weightLb: ok(p.weightLb, 70, 600, PREVIEW.weightLb),
    activity: ACTIVITY_LEVELS.includes(p.activity) ? p.activity : PREVIEW.activity,
    goal: p.goal in GOALS ? p.goal : PREVIEW.goal,
    healthNotes: typeof p.healthNotes === 'string' ? p.healthNotes.slice(0, 2000) : '',
    displayName: p.displayName.trim().slice(0, 40),
    ...Object.fromEntries(CUSTOM_KEYS.map((k) => {
      const v = p[k]
      return [k, v !== null && Number.isInteger(v) && v >= CUSTOM_LIMITS[k].min && v <= CUSTOM_LIMITS[k].max ? v : null]
    })) as Pick<Profile, CustomKey>,
    drinksAlcohol: p.drinksAlcohol,
    tracksSkin: p.tracksSkin,
  }
}

export function targetsFor(p: Profile): Targets {
  const kg = p.weightLb * 0.4536
  const cm = p.heightIn * 2.54
  const bmr = 10 * kg + 6.25 * cm - 5 * p.age + (p.sex === 'm' ? 5 : -161)
  const tdee = bmr * p.activity
  const g = GOALS[p.goal]
  const kcal = p.customKcal ?? Math.max(p.sex === 'm' ? 1500 : 1200, Math.round((tdee + g.delta) / 50) * 50)
  const protein = p.customProtein ?? Math.ceil((p.weightLb * g.protein) / 5) * 5
  const fat = p.customFat ?? Math.round((kcal * 0.3) / 9)
  const carbs = p.customCarbs ?? Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4))
  const bmi = Math.round(((p.weightLb / (p.heightIn * p.heightIn)) * 703) * 10) / 10
  return { kcal, protein, carbs, fat, tdee: Math.round(tdee), bmi }
}

export const calculatedTargets = (p: Profile) => targetsFor({ ...p, customKcal: null, customProtein: null, customCarbs: null, customFat: null })
