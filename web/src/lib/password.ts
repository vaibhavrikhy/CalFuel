export const MIN_PASSWORD = 8

export function passwordProblem(next: string, again: string): string {
  if (next.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`
  if (next !== again) return "The two passwords don't match."
  return ''
}
