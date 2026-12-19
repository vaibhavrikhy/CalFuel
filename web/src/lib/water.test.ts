import { describe, expect, it } from 'vitest'
import { fromMl, showWater, toMl } from './water'

describe('water units', () => {
  it('shows ml, litres and ounces', () => {
    expect(showWater(250, 'ml')).toBe('250 ml')
    expect(showWater(1000, 'ml')).toBe('1 L')
    expect(showWater(2450, 'ml')).toBe('2.5 L')
    expect(showWater(0, 'ml')).toBe('0 ml')
    expect(showWater(2000, 'oz')).toBe('68 oz')
  })

  it('round-trips ounces through ml', () => {
    expect(toMl(8, 'oz')).toBeCloseTo(236.6, 1)
    expect(fromMl(toMl(16, 'oz'), 'oz')).toBeCloseTo(16, 6)
    expect(toMl(500, 'ml')).toBe(500)
  })
})
