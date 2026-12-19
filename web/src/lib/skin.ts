export type Score = 0 | 1 | 2 | 3 | 4 | 5

export interface SkinNote {
  id: string
  date: string
  at: string
  severity: 0 | 1 | 2 | 3 | null
  score: Score | null
  text: string
  tags: string[]
}

export const SEVERITY = [
  { name: 'Clear', color: 'var(--sev-0)', score: 0 as Score },
  { name: 'Mild', color: 'var(--sev-1)', score: 1 as Score },
  { name: 'Flaring', color: 'var(--sev-2)', score: 3 as Score },
  { name: 'Bad flare', color: 'var(--sev-3)', score: 5 as Score },
] as const

export const severityForScore = (score: Score): 0 | 1 | 2 | 3 => {
  if (score <= 0) return 0
  if (score <= 2) return 1
  if (score <= 4) return 2
  return 3
}

export const SKIN_TAGS = [
  { tag: 'Itchy', label: 'Itchy' },
  { tag: 'Poor sleep', label: 'Poor sleep' },
  { tag: 'Stressed', label: 'Stressed' },
  { tag: 'Sweaty workout', label: 'Sweaty workout' },
  { tag: 'Hot shower', label: 'Hot shower' },
  { tag: 'New soap or product', label: 'New product' },
  { tag: 'Weather change', label: 'Weather' },
  { tag: 'Injection today', label: 'Injection today' },
] as const
