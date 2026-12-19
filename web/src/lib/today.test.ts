import { describe, expect, it } from 'vitest'
import { dayPos, glassesToGo, macroSplit } from './today'

describe('dayPos', () => {
  it('runs from 6 AM to midnight', () => {
    expect(dayPos(6)).toBe(0)
    expect(dayPos(15)).toBe(0.5)
    expect(dayPos(24)).toBe(1)
  })
  it('keeps early hours at the start', () => {
    expect(dayPos(2)).toBe(0)
  })
})

describe('macroSplit', () => {
  it('splits by calories, not grams', () => {
    const [p, c, f] = macroSplit(10, 10, 10)
    expect(p).toBeCloseTo(40 / 170)
    expect(c).toBeCloseTo(40 / 170)
    expect(f).toBeCloseTo(90 / 170)
  })
  it('is all zero for a meal with no macros', () => {
    expect(macroSplit(0, 0, 0)).toEqual([0, 0, 0])
  })
})

describe('glassesToGo', () => {
  it('rounds up and stops at zero', () => {
    expect(glassesToGo(1250, 2500, 250)).toBe(5)
    expect(glassesToGo(2400, 2500, 250)).toBe(1)
    expect(glassesToGo(3000, 2500, 250)).toBe(0)
  })
})
