import { describe, expect, it } from 'vitest'
import { previewProfile, profileProblem, targetsFor, type Profile } from './targets'

const SAMPLE: Profile = { age: 27, sex: 'm', heightIn: 67, weightLb: 185, activity: 1.375, goal: 'lose', healthNotes: '', displayName: 'Sam', customKcal: null, customProtein: null, customCarbs: null, customFat: null, drinksAlcohol: true, tracksSkin: true }

describe('targetsFor', () => {
  it('matches the documented example', () => {
    expect(targetsFor(SAMPLE)).toMatchObject({ kcal: 1950, protein: 160, carbs: 181, fat: 65, tdee: 2438 })
  })

  it('never goes below the calorie floor', () => {
    expect(targetsFor({ ...SAMPLE, weightLb: 90, heightIn: 60, age: 70, activity: 1.2 }).kcal).toBe(1500)
  })

  it('uses typed goals, and the blank macros follow the calorie goal (same as core-api)', () => {
    expect(targetsFor({ ...SAMPLE, customKcal: 2200 })).toMatchObject({ kcal: 2200, protein: 160, carbs: 226, fat: 73 })
    expect(targetsFor({ ...SAMPLE, customKcal: 1800, customProtein: 170, customCarbs: 150, customFat: 60 }))
      .toMatchObject({ kcal: 1800, protein: 170, carbs: 150, fat: 60 })
  })
})

describe('profileProblem', () => {
  it('accepts a complete profile', () => {
    expect(profileProblem(SAMPLE)).toBeNull()
  })

  it('says what is wrong instead of quietly replacing it', () => {
    expect(profileProblem({ ...SAMPLE, displayName: '   ' })).toMatch(/name/i)
    expect(profileProblem({ ...SAMPLE, displayName: 'x'.repeat(41) })).toMatch(/40/)
    expect(profileProblem({ ...SAMPLE, age: 0 })).toMatch(/age/i)
    expect(profileProblem({ ...SAMPLE, age: NaN })).toMatch(/age/i)
    expect(profileProblem({ ...SAMPLE, heightIn: 7 })).toMatch(/height/i)
    expect(profileProblem({ ...SAMPLE, weightLb: -185 })).toMatch(/weight/i)
    expect(profileProblem({ ...SAMPLE, activity: 9 })).toMatch(/active/i)
    expect(profileProblem({ ...SAMPLE, sex: '' as 'm' })).toMatch(/male or female/i)
    expect(profileProblem({ ...SAMPLE, goal: '' as 'lose' })).toMatch(/goal/i)
    expect(profileProblem({ ...SAMPLE, customKcal: 200 })).toMatch(/calorie goal/i)
    expect(profileProblem({ ...SAMPLE, customProtein: 12.5 })).toMatch(/whole number/i)
  })
})

describe('previewProfile', () => {
  it('keeps valid values', () => {
    expect(previewProfile(SAMPLE)).toEqual(SAMPLE)
  })

  it('never produces NaN for a half-filled form, and never falls back to the sample', () => {
    const p = previewProfile({ ...SAMPLE, age: NaN, weightLb: -5, heightIn: 0, activity: 9, displayName: '' })
    expect(Object.values(targetsFor(p)).every(Number.isFinite)).toBe(true)
    expect(p.weightLb).not.toBe(185)
    expect(p.age).not.toBe(27)
  })
})
