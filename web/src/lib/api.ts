import type { Meal, MealItem } from './meals'
import type { WaterUnit } from './water'
import type { Score, SkinNote } from './skin'
import { supabase } from './supabase'
import type { Profile, Targets } from './targets'

export const API_URL =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ||
  (typeof location === 'undefined' ? 'http://localhost:8080' : `${location.protocol}//${location.hostname}:8080`)

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const UNREACHABLE = "Can't reach the server. Check that core-api is running, then try again."

async function headers(extra: Record<string, string> = {}): Promise<Record<string, string>> {
  const { data } = (await supabase?.auth.getSession()) ?? { data: { session: null } }
  const token = data.session?.access_token
  return token ? { ...extra, Authorization: `Bearer ${token}` } : extra
}

async function send(method: string, path: string, body?: unknown): Promise<Response> {
  const isForm = body instanceof FormData
  let res: Response
  try {
    res = await fetch(API_URL + path, {
      method,
      headers: await headers(body === undefined || isForm ? {} : { 'Content-Type': 'application/json' }),
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, UNREACHABLE)
  }
  if (res.status === 401) {
    await supabase?.auth.signOut()
    throw new ApiError(401, 'Please sign in again.')
  }
  if (!res.ok) {
    let message = 'Something went wrong. Try again in a moment.'
    try {
      const j = (await res.json()) as { error?: string }
      if (j.error) message = j.error
    } catch {
    }
    throw new ApiError(res.status, message)
  }
  return res
}

async function json<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await send(method, path, body)
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T)
}

interface ApiMeal {
  id: string
  date: string
  eatenAt: string
  label: string
  rawText: string
  items: MealItem[]
  kcal: number
  protein: number
  carbs: number
  fat: number
  sugar?: number | null
  alcoholStd: number
  assumptions: string
  note: string
}

interface ApiSkinNote {
  id: string
  date: string
  notedAt: string
  severity: 0 | 1 | 2 | 3 | null
  score: Score | null
  text: string
  tags: string[]
}

export interface Totals {
  kcal: number
  protein: number
  carbs: number
  fat: number
  sugar: number | null
  alcoholStd: number
  waterMl: number
}

export interface WaterEntry {
  id: string
  date: string
  loggedAt: string
  ml: number
}

export interface WaterSettings {
  targetMl: number | null
  unit: WaterUnit
  remind: boolean
  remindFrom: number
  remindTo: number
  remindEveryMin: number
  timeZone: string
}

export interface Day {
  date: string
  meals: Meal[]
  skinNotes: SkinNote[]
  water: WaterEntry[]
  totals: Totals
  targets: Targets
  waterSettings: WaterSettings
}

export interface WeekDay {
  date: string
  kcal: number
  protein: number
  sugar: number | null
  alcoholStd: number
  drinkingKcal: number
  maxScore: Score | null
}

export interface Week {
  start: string
  days: WeekDay[]
  avgKcal: number | null
  avgProtein: number | null
  avgSugar: number | null
  daysOnGoal: number
  totalAlcoholStd: number
  totalDrinkingKcal: number
  targets: Targets
}

export interface Frequent {
  rawText: string
  label: string
  count: number
}

export interface Suspect {
  factor: string
  kind: 'food' | 'drink' | 'tag'
  flaresWith: number
  flareRate: number
  calmRate: number
  lift: number
  confidence: 'low' | 'medium' | 'high'
}

export interface FlareAnalysis {
  enoughData: boolean
  flareCount: number
  calmCount: number
  suspects: Suspect[]
  summary: string
}

export const toMeal = (m: ApiMeal): Meal => ({
  id: m.id,
  date: m.date,
  at: m.eatenAt,
  text: m.label,
  raw: m.rawText || undefined,
  kcal: m.kcal,
  p: m.protein,
  c: m.carbs,
  f: m.fat,
  sugar: m.sugar ?? undefined,
  alcohol: m.alcoholStd || undefined,
  items: m.items,
  assumptions: m.assumptions || undefined,
  note: m.note || undefined,
})

export const toSkinNote = (n: ApiSkinNote): SkinNote => ({
  id: n.id,
  date: n.date,
  at: n.notedAt,
  severity: n.severity,
  score: n.score,
  text: n.text,
  tags: n.tags,
})

export async function getDay(date: string): Promise<Day> {
  const d = await json<Omit<Day, 'meals' | 'skinNotes'> & { meals: ApiMeal[]; skinNotes: ApiSkinNote[] }>(
    'GET', `/api/days/${date}`)
  return { ...d, meals: d.meals.map(toMeal), skinNotes: d.skinNotes.map(toSkinNote) }
}

export const getWeek = (start: string) => json<Week>('GET', `/api/weeks/${start}`)
export const getProfile = () => json<{ profile: Profile | null; targets: Targets | null }>('GET', '/api/profile')
export const putProfile = (p: Profile) => json<{ profile: Profile; targets: Targets }>('PUT', '/api/profile', p)
export const getFrequent = () => json<Frequent[]>('GET', '/api/meals/frequent')
export const deleteMeal = (id: string) => json<void>('DELETE', `/api/meals/${id}`)
export const deleteSkinNote = (id: string) => json<void>('DELETE', `/api/skin-notes/${id}`)
export const addWater = (date: string, loggedAt: string, ml: number) => json<WaterEntry>('POST', '/api/water', { date, loggedAt, ml })
export const deleteWater = (id: string) => json<void>('DELETE', `/api/water/${id}`)
export const getWaterSettings = () => json<WaterSettings>('GET', '/api/water/settings')
export const putWaterSettings = (s: WaterSettings) => json<WaterSettings>('PUT', '/api/water/settings', s)
export interface PushSubscriptionBody {
  endpoint: string
  keys: { p256dh: string; auth: string }
}
export const getPushKey = () => json<{ publicKey: string }>('GET', '/api/push/key')
export const putPushSubscription = (s: PushSubscriptionBody) => json<void>('PUT', '/api/push/subscription', s)
export const deletePushSubscription = (endpoint: string) => json<void>('DELETE', '/api/push/subscription', { endpoint })
export const flareAnalysis = (today: string) => json<FlareAnalysis>('POST', '/api/flare-analysis', { today })

export interface ManualMeal {
  date: string
  eatenAt: string
  label: string
  rawText: string
  kcal: number
  protein: number
  carbs: number
  fat: number
  sugar: number | null
  alcoholStd: number
}

export const addMeal = async (m: ManualMeal) => toMeal(await json<ApiMeal>('POST', '/api/meals', m))

export type MealEdit = Omit<ManualMeal, 'date' | 'rawText'>
export const editMeal = async (id: string, m: MealEdit) => toMeal(await json<ApiMeal>('PUT', `/api/meals/${id}`, m))

export async function estimateMeal(date: string, eatenAt: string, text: string, photos: Blob[]): Promise<Meal> {
  const form = new FormData()
  form.append('text', text)
  form.append('date', date)
  form.append('eatenAt', eatenAt)
  photos.forEach((p, i) => form.append('photos', p, `photo${i}.jpg`))
  return toMeal(await json<ApiMeal>('POST', '/api/meals/estimate', form))
}

export interface NewSkinNote {
  date: string
  notedAt: string
  severity: 0 | 1 | 2 | 3 | null
  score: Score | null
  text: string
  tags: string[]
}

export const addSkinNote = async (n: NewSkinNote) => toSkinNote(await json<ApiSkinNote>('POST', '/api/skin-notes', n))

export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

export async function askCoach(
  question: string,
  history: ChatTurn[],
  today: string,
  now: string,
  onText: (soFar: string) => void,
): Promise<string> {
  const res = await send('POST', '/api/coach', { question, history: history.slice(-8), today, now })
  const reader = res.body?.getReader()
  if (!reader) throw new ApiError(0, UNREACHABLE)
  const decoder = new TextDecoder()
  let buffer = ''
  let answer = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let cut: number
    while ((cut = buffer.indexOf('\n\n')) >= 0) {
      const event = parseEvent(buffer.slice(0, cut))
      buffer = buffer.slice(cut + 2)
      if (event.type === 'error') throw new ApiError(502, event.data.error ?? 'The coach could not answer.')
      if (event.type === 'message' && typeof event.data.text === 'string') {
        answer += event.data.text
        onText(answer)
      }
    }
  }
  return answer
}

export function parseEvent(block: string): { type: string; data: { text?: string; error?: string } } {
  let type = 'message'
  let data = ''
  for (const line of block.split('\n')) {
    if (line.startsWith('event:')) type = line.slice(6).trim()
    else if (line.startsWith('data:')) data += line.slice(5).trim()
  }
  try {
    return { type, data: data ? JSON.parse(data) : {} }
  } catch {
    return { type, data: {} }
  }
}
