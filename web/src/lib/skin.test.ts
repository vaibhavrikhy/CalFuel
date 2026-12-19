import { describe, expect, it } from 'vitest'
import { severityForScore } from './skin'

describe('severityForScore', () => {
  it('maps the 0-5 score back to the 4-state severity', () => {
    expect(severityForScore(0)).toBe(0)
    expect(severityForScore(1)).toBe(1)
    expect(severityForScore(2)).toBe(1)
    expect(severityForScore(3)).toBe(2)
    expect(severityForScore(4)).toBe(2)
    expect(severityForScore(5)).toBe(3)
  })
})
