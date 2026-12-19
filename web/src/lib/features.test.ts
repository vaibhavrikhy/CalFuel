import { describe, expect, it } from 'vitest'
import { answersProblem, cleanAnswers, features, needsAnswers } from './features'
import type { Profile } from './targets'

const P: Profile = { age: 27, sex: 'm', heightIn: 67, weightLb: 185, activity: 1.375, goal: 'lose', healthNotes: '', displayName: 'Sam', customKcal: null, customProtein: null, customCarbs: null, customFat: null, drinksAlcohol: true, tracksSkin: true }

describe('features', () => {
  it('follows the two answers', () => {
    expect(features(P)).toEqual({ drinks: true, skin: true })
    expect(features({ ...P, drinksAlcohol: false, tracksSkin: false })).toEqual({ drinks: false, skin: false })
  })
  it('never shows drinks under 21, whatever is saved', () => {
    expect(features({ ...P, age: 20 }).drinks).toBe(false)
  })
  it('shows nothing optional until answered', () => {
    expect(features({ ...P, drinksAlcohol: null, tracksSkin: null })).toEqual({ drinks: false, skin: false })
    expect(features(null)).toEqual({ drinks: false, skin: false })
  })
})

describe('needsAnswers and answersProblem', () => {
  it('asks people who have not answered', () => {
    expect(needsAnswers({ ...P, tracksSkin: null })).toBe(true)
    expect(needsAnswers({ ...P, drinksAlcohol: null })).toBe(true)
    expect(needsAnswers(P)).toBe(false)
  })
  it('does not ask under-21s about drinking', () => {
    expect(needsAnswers({ ...P, age: 19, drinksAlcohol: null })).toBe(false)
    expect(answersProblem({ age: 19, drinksAlcohol: null, tracksSkin: false })).toBeNull()
    expect(answersProblem({ age: 25, drinksAlcohol: null, tracksSkin: false })).toMatch(/alcohol/)
    expect(answersProblem({ age: 25, drinksAlcohol: false, tracksSkin: null })).toMatch(/skin/)
  })
  it('saves drinking as off under 21', () => {
    expect(cleanAnswers({ age: 19, drinksAlcohol: true }).drinksAlcohol).toBe(false)
    expect(cleanAnswers({ age: 30, drinksAlcohol: true }).drinksAlcohol).toBe(true)
  })
})
