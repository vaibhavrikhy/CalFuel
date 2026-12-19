import { describe, expect, it } from 'vitest'
import { isAllowedEndpoint, isDue, message, type ReminderRow } from './reminders'

const now = new Date('2026-12-09T15:00:00Z')
const minsAgo = (m: number) => new Date(now.getTime() - m * 60_000)
const row = (over: Partial<ReminderRow> = {}): ReminderRow => ({
  userId: 'u', targetMl: 2500, unit: 'ml', remindFrom: 9, remindTo: 21, remindEveryMin: 120,
  localMinute: 10 * 60, drunkMl: 500, lastDrinkAt: minsAgo(180), remindedAt: null, ...over,
})

describe('isDue', () => {
  it('reminds when nothing was logged for the interval', () => {
    expect(isDue(row(), now)).toBe(true)
  })

  it('waits after a recent drink or a recent reminder', () => {
    expect(isDue(row({ lastDrinkAt: minsAgo(30) }), now)).toBe(false)
    expect(isDue(row({ remindedAt: minsAgo(119) }), now)).toBe(false)
    expect(isDue(row({ remindedAt: minsAgo(120) }), now)).toBe(true)
  })

  it('stays quiet outside the hours (the end hour is exclusive)', () => {
    expect(isDue(row({ localMinute: 8 * 60 + 59 }), now)).toBe(false)
    expect(isDue(row({ localMinute: 9 * 60 }), now)).toBe(true)
    expect(isDue(row({ localMinute: 20 * 60 + 59 }), now)).toBe(true)
    expect(isDue(row({ localMinute: 21 * 60 }), now)).toBe(false)
  })

  it('stops once the target is reached, and keeps going with no target', () => {
    expect(isDue(row({ drunkMl: 2500 }), now)).toBe(false)
    expect(isDue(row({ targetMl: null, drunkMl: 4000 }), now)).toBe(true)
  })

  it('reminds on a first day with nothing logged ever', () => {
    expect(isDue(row({ lastDrinkAt: null, drunkMl: 0 }), now)).toBe(true)
  })
})

describe('message', () => {
  it('shows amounts in the chosen unit', () => {
    expect(message(row()).body).toBe('500 ml of 2.5 L so far today.')
    expect(message(row({ unit: 'oz', targetMl: null, drunkMl: 473 })).body).toBe('16 oz so far today.')
  })
})

describe('isAllowedEndpoint', () => {
  it('accepts browser push services only', () => {
    expect(isAllowedEndpoint('https://web.push.apple.com/QGx1')).toBe(true)
    expect(isAllowedEndpoint('https://fcm.googleapis.com/fcm/send/x')).toBe(true)
    for (const bad of ['http://web.push.apple.com/x', 'https://127.0.0.1:8090/x', 'https://web.push.apple.com.evil.example/x',
      'https://user@web.push.apple.com/x', 'https://web.push.apple.com:8443/x', 'nope']) {
      expect(isAllowedEndpoint(bad)).toBe(false)
    }
  })
})
