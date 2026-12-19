import pg from 'pg'
import webpush from 'web-push'
import { isAllowedEndpoint } from './reminders.js'

for (const name of ['PGHOST', 'PGUSER', 'PGPASSWORD', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT']) {
  if (!process.env[name]) {
    console.error(`jobs: ${name} is missing from jobs/.env`)
    process.exit(1)
  }
}
webpush.setVapidDetails(process.env.VAPID_SUBJECT!, process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!)

export const db = new pg.Pool({
  ssl: { rejectUnauthorized: false },
  max: 2,
  connectionTimeoutMillis: 10_000,
  idleTimeoutMillis: 60_000,
  query_timeout: 30_000,
  keepAlive: true,
})
db.on('error', (e: Error & { code?: string }) => log(`database connection dropped (${e.code ?? e.name})`))

export function log(line: string) {
  console.log(`${new Date().toISOString()} jobs: ${line}`)
}

interface Sub {
  id: string
  endpoint: string
  keys: { p256dh: string; auth: string }
}

export async function sendTo(subs: Sub[], payload: object): Promise<number> {
  let sent = 0
  for (const s of subs) {
    if (!isAllowedEndpoint(s.endpoint)) continue
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify(payload), { TTL: 3600, urgency: 'normal', timeout: 15_000 })
      sent++
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode
      if (status === 404 || status === 410) {
        await db.query('delete from push_subscriptions where id = $1', [s.id])
        log('removed a subscription the push service no longer knows')
      } else {
        log(`push failed (${status ?? (e as Error).name})`)
      }
    }
  }
  return sent
}

export async function subscriptionsOf(userId: string): Promise<Sub[]> {
  return (await db.query<Sub>('select id, endpoint, keys from push_subscriptions where user_id = $1', [userId])).rows
}
