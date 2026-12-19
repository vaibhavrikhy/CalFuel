import { describe, expect, it } from 'vitest'
import { localDateTimeAt } from './dates'
import { SLOT_HOUR, SLOTS, slotOf, type Meal } from './meals'

describe('picking a meal by hand', () => {
  it('each slot gets a time that falls back into the same slot', () => {
    for (const s of SLOTS) {
      const at = localDateTimeAt('2026-12-08', SLOT_HOUR[s])
      expect(slotOf({ at } as Meal)).toBe(s)
    }
  })

  it('keeps the chosen day and the phone offset', () => {
    const at = localDateTimeAt('2026-12-08', 8)
    expect(at).toMatch(/^2026-12-08T08:00:00[+-]\d\d:\d\d$/)
  })
})
