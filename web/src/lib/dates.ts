const z = (n: number) => String(n).padStart(2, '0')

export function localDate(d = new Date()): string {
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`
}

export function shiftDate(ds: string, n: number): string {
  const d = new Date(`${ds}T12:00`)
  d.setDate(d.getDate() + n)
  return localDate(d)
}

export function daysBack(n: number, from = localDate()): string[] {
  return Array.from({ length: n }, (_, i) => shiftDate(from, -(n - 1 - i)))
}

export function localDateTimeAt(date: string, hour: number): string {
  const z2 = (n: number) => String(Math.floor(Math.abs(n))).padStart(2, '0')
  const off = -new Date(`${date}T${z2(hour)}:00:00`).getTimezoneOffset()
  const sign = off >= 0 ? '+' : '-'
  return `${date}T${z2(hour)}:00:00${sign}${z2(off / 60)}:${z2(off % 60)}`
}

export function localDateTime(date: string, now = new Date()): string {
  const z = (n: number) => String(Math.floor(Math.abs(n))).padStart(2, '0')
  const off = -now.getTimezoneOffset()
  const sign = off >= 0 ? '+' : '-'
  return `${date}T${z(now.getHours())}:${z(now.getMinutes())}:${z(now.getSeconds())}${sign}${z(off / 60)}:${z(off % 60)}`
}
