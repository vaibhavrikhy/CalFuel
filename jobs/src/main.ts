import { db, log, sendTo, subscriptionsOf } from './push.js'
import { isDue, message, type ReminderRow } from './reminders.js'

const EVERY_MS = 5 * 60_000

const CANDIDATES = `
  select s.user_id, s.target_ml, s.unit, s.remind_from, s.remind_to, s.remind_every_min, s.reminded_at,
         extract(hour from now() at time zone s.time_zone)::int * 60
           + extract(minute from now() at time zone s.time_zone)::int as local_minute,
         coalesce((select sum(w.ml) from water_logs w
                   where w.user_id = s.user_id and w.log_date = (now() at time zone s.time_zone)::date), 0) as drunk_ml,
         (select max(w.logged_at) from water_logs w where w.user_id = s.user_id) as last_drink_at
  from water_settings s
  where s.remind and exists (select 1 from push_subscriptions p where p.user_id = s.user_id)`

async function tick() {
  const now = new Date()
  const rows = (await db.query(CANDIDATES)).rows.map((r): ReminderRow => ({
    userId: r.user_id,
    targetMl: r.target_ml,
    unit: r.unit,
    remindFrom: r.remind_from,
    remindTo: r.remind_to,
    remindEveryMin: r.remind_every_min,
    localMinute: r.local_minute,
    drunkMl: Number(r.drunk_ml),
    lastDrinkAt: r.last_drink_at,
    remindedAt: r.reminded_at,
  }))
  let sent = 0
  for (const r of rows.filter((x) => isDue(x, now))) {
    sent += await sendTo(await subscriptionsOf(r.userId), { ...message(r), tag: 'water', url: '/' })
    await db.query('update water_settings set reminded_at = now() where user_id = $1', [r.userId])
  }
  if (sent) log(`sent ${sent} water reminder${sent === 1 ? '' : 's'}`)
}

let running = false
async function safeTick() {
  if (running) return
  running = true
  try {
    await tick()
  } catch (e) {
    log(`check failed (${(e as { code?: string }).code ?? (e as Error).name}), trying again in 5 minutes`)
  } finally {
    running = false
  }
}

log('water reminders running, checking every 5 minutes')
void safeTick()
setInterval(() => void safeTick(), EVERY_MS)
