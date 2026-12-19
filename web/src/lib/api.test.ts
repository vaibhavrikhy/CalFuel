import { describe, expect, it } from 'vitest'
import { parseEvent, toMeal, toSkinNote } from './api'
import { localDateTime } from './dates'

describe('mapping core-api data to the app', () => {
  it('maps a meal', () => {
    const m = toMeal({
      id: '1', date: '2026-11-15', eatenAt: '2026-11-15T13:00:00+05:30', label: 'Chicken salad', rawText: 'chicken salad',
      items: [{ name: 'Chicken', kcal: 320 }], kcal: 460, protein: 30, carbs: 9, fat: 34, alcoholStd: 0, assumptions: '', note: 'Nice',
    })
    expect(m).toMatchObject({ text: 'Chicken salad', raw: 'chicken salad', p: 30, c: 9, f: 34, alcohol: undefined, note: 'Nice' })
    expect(m.assumptions).toBeUndefined()
    expect(m.sugar).toBeUndefined()
  })

  it('keeps a sugar figure, including 0', () => {
    const base = { id: '1', date: '2026-11-15', eatenAt: '2026-11-15T13:00:00Z', label: 'Oats', rawText: '', items: [], kcal: 300, protein: 10, carbs: 50, fat: 6, alcoholStd: 0, assumptions: '', note: '' }
    expect(toMeal({ ...base, sugar: 14.5 }).sugar).toBe(14.5)
    expect(toMeal({ ...base, sugar: 0 }).sugar).toBe(0)
    expect(toMeal({ ...base, sugar: null }).sugar).toBeUndefined()
  })

  it('keeps skin tags', () => {
    const n = toSkinNote({ id: '1', date: '2026-11-15', notedAt: '2026-11-15T09:00:00Z', severity: 2, score: 3, text: '', tags: ['Itchy'] })
    expect(n).toMatchObject({ at: '2026-11-15T09:00:00Z', severity: 2, score: 3, tags: ['Itchy'] })
  })
})

describe('coach stream events', () => {
  it('reads text and error events', () => {
    expect(parseEvent('data: {"text": "Hi"}')).toEqual({ type: 'message', data: { text: 'Hi' } })
    expect(parseEvent('event: error\ndata: {"error": "Wait a minute"}')).toEqual({ type: 'error', data: { error: 'Wait a minute' } })
    expect(parseEvent('event: done\ndata: {}').type).toBe('done')
  })
})

describe('localDateTime', () => {
  it('uses the given day, the time now and the phone offset', () => {
    const s = localDateTime('2026-11-15', new Date(2026, 0, 1, 19, 5, 12))
    expect(s).toMatch(/^2026-11-15T19:05:12[+-]\d{2}:\d{2}$/)
  })
})
