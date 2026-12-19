import { localDate, shiftDate } from '../lib/dates'
import { cleanAnswers } from '../lib/features'
import { SEVERITY } from '../lib/skin'
import { targetsFor, type Profile } from '../lib/targets'
import { newId, seed, type DemoMeal, type DemoState, type Food } from './data'

let state: DemoState = seed()

const ok = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const none = () => new Response(null, { status: 204 })
const fail = (status: number, error: string) => ok({ error }, status)
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const round1 = (n: number) => Math.round(n * 10) / 10

const targets = () => targetsFor(state.profile)
const mealsOn = (date: string) => state.meals.filter((m) => m.date === date).sort((a, b) => a.eatenAt.localeCompare(b.eatenAt))
const noteScore = (n: DemoState['skin'][number]) => n.score ?? (n.severity === null ? null : SEVERITY[n.severity].score)

function totals(date: string) {
  const list = mealsOn(date)
  const sum = (f: (m: DemoMeal) => number) => list.reduce((a, m) => a + f(m), 0)
  const sugars = list.map((m) => m.sugar).filter((s): s is number => s !== null)
  return {
    kcal: sum((m) => m.kcal), protein: sum((m) => m.protein), carbs: sum((m) => m.carbs), fat: sum((m) => m.fat),
    sugar: sugars.length ? sugars.reduce((a, b) => a + b, 0) : null,
    alcoholStd: sum((m) => m.alcoholStd),
    waterMl: state.water.filter((w) => w.date === date).reduce((a, w) => a + w.ml, 0),
  }
}

function day(date: string) {
  return {
    date,
    meals: mealsOn(date),
    skinNotes: state.skin.filter((n) => n.date === date).sort((a, b) => a.notedAt.localeCompare(b.notedAt)),
    water: state.water.filter((w) => w.date === date).sort((a, b) => a.loggedAt.localeCompare(b.loggedAt)),
    totals: totals(date),
    targets: targets(),
    waterSettings: state.waterSettings,
  }
}

function week(start: string) {
  const t = targets()
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = shiftDate(start, i)
    const tot = totals(d)
    const scores = state.skin.filter((n) => n.date === d).map(noteScore).filter((s): s is NonNullable<typeof s> => s !== null)
    const drinking = mealsOn(d).filter((m) => m.alcoholStd > 0).reduce((a, m) => a + m.kcal, 0)
    return { date: d, kcal: tot.kcal, protein: tot.protein, sugar: tot.sugar, alcoholStd: tot.alcoholStd, drinkingKcal: drinking,
      maxScore: scores.length ? Math.max(...scores) : null }
  })
  const logged = days.filter((d) => d.kcal > 0)
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
  return {
    start, days,
    avgKcal: avg(logged.map((d) => d.kcal)), avgProtein: avg(logged.map((d) => d.protein)),
    avgSugar: avg(days.map((d) => d.sugar).filter((s): s is number => s !== null)),
    daysOnGoal: logged.filter((d) => d.kcal <= t.kcal * 1.05).length,
    totalAlcoholStd: days.reduce((a, d) => a + d.alcoholStd, 0),
    totalDrinkingKcal: days.reduce((a, d) => a + d.drinkingKcal, 0),
    targets: t,
  }
}

function frequent() {
  const counts = new Map<string, { rawText: string; label: string; count: number }>()
  for (const m of state.meals) {
    if (!m.rawText) continue
    const c = counts.get(m.rawText) ?? { rawText: m.rawText, label: m.label, count: 0 }
    c.count++
    counts.set(m.rawText, c)
  }
  return [...counts.values()].filter((c) => c.count >= 2).sort((a, b) => b.count - a.count).slice(0, 5)
}

const EXTRA: [string[], Food][] = [
  [['egg'], { label: 'Egg', rawText: '', kcal: 75, p: 6, c: 1, f: 5, s: 0 }],
  [['toast', 'bread'], { label: 'Toast', rawText: '', kcal: 90, p: 3, c: 16, f: 1, s: 1 }],
  [['latte', 'cappuccino'], { label: 'Latte', rawText: '', kcal: 190, p: 10, c: 18, f: 7, s: 17 }],
  [['coffee'], { label: 'Coffee', rawText: '', kcal: 5, p: 0, c: 0, f: 0, s: 0 }],
  [['banana'], { label: 'Banana', rawText: '', kcal: 105, p: 1, c: 27, f: 0, s: 14 }],
  [['apple'], { label: 'Apple', rawText: '', kcal: 95, p: 0, c: 25, f: 0, s: 19 }],
  [['burger'], { label: 'Burger', rawText: '', kcal: 650, p: 32, c: 45, f: 36, s: 9 }],
  [['fries', 'chips'], { label: 'Fries', rawText: '', kcal: 380, p: 4, c: 48, f: 19, s: 0 }],
  [['pizza'], { label: 'Pizza slice', rawText: '', kcal: 290, p: 12, c: 33, f: 11, s: 3 }],
  [['burrito'], { label: 'Burrito', rawText: '', kcal: 950, p: 45, c: 110, f: 34, s: 6 }],
  [['sushi'], { label: 'Sushi roll', rawText: '', kcal: 300, p: 12, c: 45, f: 7, s: 6 }],
  [['sandwich', 'wrap'], { label: 'Sandwich', rawText: '', kcal: 480, p: 26, c: 46, f: 20, s: 5 }],
  [['salad'], { label: 'Salad with dressing', rawText: '', kcal: 320, p: 8, c: 14, f: 26, s: 5 }],
  [['chicken'], { label: 'Chicken breast', rawText: '', kcal: 280, p: 52, c: 0, f: 6, s: 0 }],
  [['salmon'], { label: 'Salmon fillet', rawText: '', kcal: 360, p: 38, c: 0, f: 22, s: 0 }],
  [['steak', 'beef'], { label: 'Steak', rawText: '', kcal: 450, p: 46, c: 0, f: 28, s: 0 }],
  [['rice'], { label: 'Rice, 1 cup', rawText: '', kcal: 205, p: 4, c: 45, f: 0, s: 0 }],
  [['pasta', 'spaghetti', 'noodles'], { label: 'Pasta, 1.5 cups', rawText: '', kcal: 330, p: 12, c: 64, f: 2, s: 2 }],
  [['yogurt'], { label: 'Greek yogurt', rawText: '', kcal: 150, p: 17, c: 7, f: 5, s: 6 }],
  [['oat'], { label: 'Oatmeal', rawText: '', kcal: 300, p: 10, c: 54, f: 6, s: 2 }],
  [['shake', 'whey', 'smoothie'], { label: 'Protein shake', rawText: '', kcal: 220, p: 26, c: 18, f: 4, s: 12 }],
  [['cookie'], { label: 'Cookie', rawText: '', kcal: 220, p: 2, c: 30, f: 11, s: 18 }],
  [['chocolate'], { label: 'Chocolate', rawText: '', kcal: 230, p: 3, c: 25, f: 13, s: 22 }],
  [['ice cream'], { label: 'Ice cream', rawText: '', kcal: 270, p: 5, c: 31, f: 14, s: 28 }],
  [['wine'], { label: 'Glass of wine', rawText: '', kcal: 125, p: 0, c: 4, f: 0, s: 1, alcohol: 1.2 }],
  [['beer', 'lager', 'ipa'], { label: 'Beer', rawText: '', kcal: 150, p: 1, c: 13, f: 0, s: 0, alcohol: 1.3 }],
  [['cocktail', 'margarita', 'mojito'], { label: 'Cocktail', rawText: '', kcal: 220, p: 0, c: 20, f: 0, s: 18, alcohol: 1.5 }],
  [['whisky', 'whiskey', 'vodka', 'gin', 'rum', 'tequila', 'shot'], { label: 'Spirit, 44 ml', rawText: '', kcal: 100, p: 0, c: 0, f: 0, s: 0, alcohol: 1.4 }],
]

const WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, half: 0.5 }

function estimate(text: string, photos: number) {
  const t = text.toLowerCase()
  const items: DemoMeal['items'] = []
  let alcohol = 0
  for (const [keys, f] of EXTRA) {
    const key = keys.find((k) => t.includes(k))
    if (!key) continue
    const m = t.match(new RegExp(`(\\d+(?:\\.\\d+)?|a|an|one|two|three|four|half)\\s+(?:[a-z]+\\s+){0,3}?${key}`))
    const qty = m ? (Number(m[1]) || WORDS[m[1]] || 1) : 1
    items.push({ name: qty === 1 ? f.label : `${f.label} x${qty}`, kcal: Math.round(f.kcal * qty), p: round1(f.p * qty), c: round1(f.c * qty), f: round1(f.f * qty), s: round1(f.s * qty) })
    alcohol += (f.alcohol ?? 0) * qty
  }
  if (!items.length) {
    items.push(photos
      ? { name: 'Grilled chicken, rice and vegetables', kcal: 620, p: 45, c: 62, f: 20, s: 6 }
      : { name: text.trim() ? text.trim().slice(0, 40) : 'Your meal', kcal: 550, p: 30, c: 55, f: 22, s: 6 })
  }
  const sum = (k: 'kcal' | 'p' | 'c' | 'f') => items.reduce((a, i) => a + i[k], 0)
  return {
    items,
    kcal: sum('kcal'), protein: round1(sum('p')), carbs: round1(sum('c')), fat: round1(sum('f')),
    sugar: round1(items.reduce((a, i) => a + (i.s ?? 0), 0)), alcoholStd: round1(alcohol),
    label: items.length === 1 ? items[0].name : items.slice(0, 3).map((i) => i.name.replace(/ x\d.*/, '')).join(', '),
  }
}

function coachReply(q: string): string {
  const t = targets()
  const tot = totals(localDate())
  const left = Math.round(t.kcal - tot.kcal)
  const pLeft = Math.max(0, Math.round(t.protein - tot.protein))
  const s = q.toLowerCase()
  if (s.includes('eat next')) {
    return `You have about ${left} kcal and ${pLeft} g protein left today. Three options that fit: a chicken burrito bowl with extra beans (about 680 kcal, 45 g protein); Greek yogurt with berries and a protein bar (about 360 kcal, 37 g protein); or grilled salmon with rice and greens (about 640 kcal, 42 g protein).`
  }
  if (s.includes('review') || s.includes('week')) {
    const w = week(shiftDate(localDate(), -6))
    return `This week you averaged ${Math.round(w.avgKcal ?? 0)} kcal and ${Math.round(w.avgProtein ?? 0)} g protein a day, and were on goal ${w.daysOnGoal} of 7 days. One habit to focus on: get 30 g of protein at breakfast. Your best days started with eggs or Greek yogurt, and you snacked less in the afternoon.`
  }
  if (s.includes('drink') || s.includes('alcohol')) {
    const w = week(shiftDate(localDate(), -6))
    return `You had ${round1(w.totalAlcoholStd)} standard drinks in the last 7 days, about ${Math.round(w.totalDrinkingKcal)} kcal including what you ate with them. That's moderate, but red wine came the evening before most of your flares, so it's worth trying a couple of weeks without it to see if your skin stays calmer.`
  }
  if (s.includes('dinner') || s.includes('protein')) {
    return `With ${left} kcal and ${pLeft} g protein left, try a chicken stir-fry: 200 g chicken breast, a big handful of vegetables, a teaspoon of oil and one portion of noodles. About 650 kcal and 55 g protein.`
  }
  return `So far today you've had ${Math.round(tot.kcal)} kcal and ${Math.round(tot.protein)} g protein, which leaves ${left} kcal and ${pLeft} g protein. You're on track. Keep dinner protein-forward and you'll hit both targets. (This is the demo: the real coach answers anything about your own log.)`
}

function sse(text: string): Response {
  const words = text.split(/(?<= )/)
  const enc = new TextEncoder()
  const stream = new ReadableStream({
    async start(c) {
      await wait(500)
      for (let i = 0; i < words.length; i += 3) {
        c.enqueue(enc.encode(`data: ${JSON.stringify({ text: words.slice(i, i + 3).join('') })}\n\n`))
        await wait(40)
      }
      c.close()
    },
  })
  return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } })
}

const FLARES = {
  enoughData: true,
  flareCount: 4,
  calmCount: 9,
  suspects: [
    { factor: 'red wine', kind: 'drink', flaresWith: 4, flareRate: 1, calmRate: 0.11, lift: 9.1, confidence: 'medium' },
    { factor: 'Poor sleep', kind: 'tag', flaresWith: 2, flareRate: 0.5, calmRate: 0.11, lift: 4.5, confidence: 'low' },
    { factor: 'margherita pizza', kind: 'food', flaresWith: 2, flareRate: 0.5, calmRate: 0.22, lift: 2.3, confidence: 'low' },
  ],
  summary: 'Red wine stands out: you had it in the 6-72 hours before all 4 of your flares, but before only about 1 in 9 calm days. Poor sleep and pizza each came before 2 flares, which is too few to say much yet. This is a pattern, not proof, and an allergist or dermatologist can help you test it. A practical next step: skip red wine for 2 weeks and keep logging your skin each day.',
}

async function handle(method: string, path: string, body: unknown): Promise<Response> {
  const parts = path.split('/').filter(Boolean)
  const [, a, b] = parts
  const today = localDate()

  if (a === 'profile') {
    if (method === 'PUT') {
      state.profile = cleanAnswers(body as Profile)
    }
    return ok({ profile: state.profile, targets: targets() })
  }
  if (a === 'days' && b) return ok(day(b))
  if (a === 'weeks' && b) return ok(week(b))

  if (a === 'meals') {
    if (b === 'frequent') return ok(frequent())
    if (b === 'estimate' && body instanceof FormData) {
      await wait(1400)
      const text = String(body.get('text') ?? '')
      const date = String(body.get('date') ?? today)
      const e = estimate(text, body.getAll('photos').length)
      const t = targets()
      const left = Math.round(t.kcal - totals(date).kcal - e.kcal)
      const meal: DemoMeal = {
        id: newId(), date, eatenAt: String(body.get('eatenAt')), label: e.label, rawText: text, items: e.items,
        kcal: e.kcal, protein: e.protein, carbs: e.carbs, fat: e.fat, sugar: e.sugar, alcoholStd: e.alcoholStd,
        assumptions: 'Demo estimate from a short keyword list. The real app asks an AI to read your photo or description.',
        note: left >= 0 ? `That leaves about ${left} kcal for today.` : `That puts you about ${-left} kcal over today's target.`,
      }
      state.meals.push(meal)
      return ok(meal, 201)
    }
    if (!b && method === 'POST') {
      const m = body as Omit<DemoMeal, 'id' | 'items' | 'assumptions' | 'note'>
      const meal: DemoMeal = { ...m, id: newId(), items: [{ name: m.label, kcal: m.kcal, p: m.protein, c: m.carbs, f: m.fat }], assumptions: '', note: '' }
      state.meals.push(meal)
      return ok(meal, 201)
    }
    if (b && method === 'PUT') {
      const i = state.meals.findIndex((m) => m.id === b)
      if (i < 0) return fail(404, 'That meal is gone.')
      state.meals[i] = { ...state.meals[i], ...(body as Partial<DemoMeal>) }
      return ok(state.meals[i])
    }
    if (b && method === 'DELETE') {
      state.meals = state.meals.filter((m) => m.id !== b)
      return none()
    }
  }

  if (a === 'skin-notes') {
    if (method === 'POST') {
      const n = { ...(body as Omit<DemoState['skin'][number], 'id'>), id: newId() }
      state.skin.push(n)
      return ok(n, 201)
    }
    if (b && method === 'DELETE') {
      state.skin = state.skin.filter((n) => n.id !== b)
      return none()
    }
  }

  if (a === 'water') {
    if (b === 'settings') {
      if (method === 'PUT') {
        const s = body as DemoState['waterSettings']
        if (s.remind) return fail(400, 'Reminders need the real app. They are off in this demo.')
        state.waterSettings = s
      }
      return ok(state.waterSettings)
    }
    if (!b && method === 'POST') {
      const w = { ...(body as { date: string; loggedAt: string; ml: number }), id: newId() }
      state.water.push(w)
      return ok(w, 201)
    }
    if (b && method === 'DELETE') {
      state.water = state.water.filter((w) => w.id !== b)
      return none()
    }
  }

  if (a === 'push') return fail(400, 'Reminders need the real app. They are off in this demo.')
  if (a === 'flare-analysis') {
    await wait(900)
    return ok(FLARES)
  }
  if (a === 'coach') return sse(coachReply(String((body as { question?: string }).question ?? '')))

  return fail(404, 'Not in the demo.')
}

export function installDemo() {
  const real = window.fetch.bind(window)
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const path = new URL(url, location.href).pathname
    const at = path.indexOf('/api/')
    if (at < 0) return real(input, init)
    const raw = init?.body
    const body = raw instanceof FormData ? raw : typeof raw === 'string' ? JSON.parse(raw) : undefined
    await wait(120)
    return handle((init?.method ?? 'GET').toUpperCase(), path.slice(at), body)
  }
}

export function resetDemo() {
  state = seed()
}
