export const fmt = (n: number) => Math.round(n).toLocaleString()

export const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

export const round1 = (n: number) => Math.round(n * 10) / 10
