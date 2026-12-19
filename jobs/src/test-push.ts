import { db, log, sendTo } from './push.js'

const newest = (await db.query('select id, endpoint, keys from push_subscriptions order by created_at desc limit 1')).rows
if (!newest.length) {
  log('no phone has turned on reminders yet')
} else {
  const sent = await sendTo(newest, { title: 'Test reminder', body: 'Water reminders work on this phone.', tag: 'water-test', url: '/' })
  log(sent ? 'test reminder sent' : 'the test reminder could not be sent')
}
await db.end()
