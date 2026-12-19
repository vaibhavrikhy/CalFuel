import { describe, expect, it } from 'vitest'
import { passwordProblem } from './password'

describe('passwordProblem', () => {
  it('needs 8 or more characters', () => expect(passwordProblem('short', 'short')).toMatch(/8/))
  it('needs the two to match', () => expect(passwordProblem('longenough1', 'longenough2')).toMatch(/match/))
  it('accepts a good one', () => expect(passwordProblem('longenough1', 'longenough1')).toBe(''))
})
