import type { Profile } from './targets'

export const DRINKING_AGE = 21

export interface Features {
  drinks: boolean
  skin: boolean
}

export const features = (p: Profile | null | undefined): Features => ({
  drinks: !!p && p.age >= DRINKING_AGE && p.drinksAlcohol === true,
  skin: p?.tracksSkin === true,
})

export const asksAboutDrinking = (age: number) => Number.isFinite(age) && age >= DRINKING_AGE

export const needsAnswers = (p: Profile) => p.tracksSkin === null || (asksAboutDrinking(p.age) && p.drinksAlcohol === null)

export function answersProblem(p: Pick<Profile, 'age' | 'drinksAlcohol' | 'tracksSkin'>): string | null {
  if (asksAboutDrinking(p.age) && p.drinksAlcohol === null) return 'Say whether you drink alcohol.'
  if (p.tracksSkin === null) return 'Say whether you want to track your skin.'
  return null
}

export const cleanAnswers = <T extends Pick<Profile, 'age' | 'drinksAlcohol'>>(p: T): T =>
  asksAboutDrinking(p.age) ? p : { ...p, drinksAlcohol: false }
