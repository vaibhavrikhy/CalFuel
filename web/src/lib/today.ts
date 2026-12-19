export function hourOf(iso: string): number {
  const d = new Date(iso)
  return d.getHours() + d.getMinutes() / 60
}

export const dayPos = (hour: number) => Math.min(1, Math.max(0, (hour - 6) / 18))

export function macroSplit(p: number, c: number, f: number): [number, number, number] {
  const k = [p * 4, c * 4, f * 9]
  const total = k[0] + k[1] + k[2]
  return total > 0 ? [k[0] / total, k[1] / total, k[2] / total] : [0, 0, 0]
}

export const glassesToGo = (totalMl: number, targetMl: number, glassMl: number) =>
  Math.max(0, Math.ceil((targetMl - totalMl) / glassMl))
