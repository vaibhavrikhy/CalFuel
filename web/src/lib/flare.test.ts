import { describe, expect, it } from 'vitest'
import type { Suspect } from './api'
import { flaresStillNeeded, suspectView } from './flare'

const suspect = (over: Partial<Suspect> = {}): Suspect => ({
  factor: 'chicken soup', kind: 'food', flaresWith: 3, flareRate: 0.8, calmRate: 0.25, lift: 2.43, confidence: 'medium', ...over,
})

describe('suspectView', () => {
  it('shows plain counts, not the severity-weighted rate', () => {
    const v = suspectView(suspect(), 4)
    expect(v.before).toBe('Before 3 of 4 flares')
    expect(v.beforePct).toBe(75)
    expect(v.calmPct).toBe(25)
  })

  it('labels the factor, kind, confidence and ratio', () => {
    const v = suspectView(suspect({ factor: 'poor sleep', kind: 'tag', confidence: 'low' }), 4)
    expect(v).toMatchObject({ name: 'Poor sleep', kind: 'Tag', confidence: 'Low confidence', ratio: 'About 2.4× as often as on calm days' })
  })

  it('keeps percentages in range', () => {
    const v = suspectView(suspect({ flaresWith: 5, calmRate: 1.3 }), 4)
    expect(v.beforePct).toBe(100)
    expect(v.calmPct).toBe(100)
    expect(suspectView(suspect(), 0).beforePct).toBe(0)
  })
})

describe('flaresStillNeeded', () => {
  it('counts down to 3 flares', () => {
    expect(flaresStillNeeded(0)).toBe(3)
    expect(flaresStillNeeded(2)).toBe(1)
    expect(flaresStillNeeded(7)).toBe(0)
  })
})
