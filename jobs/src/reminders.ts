export type WaterUnit = 'ml' | 'oz'

export interface ReminderRow {
  userId: string
  targetMl: number | null
  unit: WaterUnit
  remindFrom: number
  remindTo: number
  remindEveryMin: number
  localMinute: number
  drunkMl: number
  lastDrinkAt: Date | null
  remindedAt: Date | null
}

export function isDue(r: ReminderRow, now: Date): boolean {
  if (r.localMinute < r.remindFrom * 60 || r.localMinute >= r.remindTo * 60) return false
  if (r.targetMl != null && r.drunkMl >= r.targetMl) return false
  const last = Math.max(r.lastDrinkAt?.getTime() ?? 0, r.remindedAt?.getTime() ?? 0)
  return now.getTime() - last >= r.remindEveryMin * 60_000
}

const ML_PER_OZ = 29.5735

export function showWater(ml: number, unit: WaterUnit): string {
  if (unit === 'oz') return `${Math.round(ml / ML_PER_OZ)} oz`
  return ml >= 1000 ? `${Math.round(ml / 100) / 10} L` : `${Math.round(ml)} ml`
}

export function message(r: ReminderRow): { title: string; body: string } {
  const sofar = showWater(r.drunkMl, r.unit)
  return {
    title: 'Time for some water',
    body: r.targetMl != null ? `${sofar} of ${showWater(r.targetMl, r.unit)} so far today.` : `${sofar} so far today.`,
  }
}

export function isAllowedEndpoint(endpoint: string): boolean {
  let u: URL
  try {
    u = new URL(endpoint)
  } catch {
    return false
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return false
  const h = u.hostname.toLowerCase()
  return h === 'web.push.apple.com' || h.endsWith('.push.apple.com') || h === 'fcm.googleapis.com'
    || h === 'updates.push.services.mozilla.com' || h.endsWith('.notify.windows.com')
}
