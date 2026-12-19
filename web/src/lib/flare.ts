import type { Suspect } from './api'

export const MIN_FLARES = 3

const KIND: Record<Suspect['kind'], string> = { food: 'Food', drink: 'Drink', tag: 'Tag' }

const CONFIDENCE: Record<Suspect['confidence'], string> = {
  low: 'Low confidence',
  medium: 'Medium confidence',
  high: 'High confidence',
}

export interface SuspectView {
  name: string
  kind: string
  confidence: string
  before: string
  beforePct: number
  calmPct: number
  ratio: string
}

const pct = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 100)

export function suspectView(s: Suspect, flareCount: number): SuspectView {
  return {
    name: s.factor ? s.factor[0].toUpperCase() + s.factor.slice(1) : s.factor,
    kind: KIND[s.kind],
    confidence: CONFIDENCE[s.confidence],
    before: `Before ${s.flaresWith} of ${flareCount} flare${flareCount === 1 ? '' : 's'}`,
    beforePct: flareCount ? pct(s.flaresWith / flareCount) : 0,
    calmPct: pct(s.calmRate),
    ratio: `About ${s.lift.toFixed(1)}× as often as on calm days`,
  }
}

export const flaresStillNeeded = (flareCount: number) => Math.max(0, MIN_FLARES - flareCount)
