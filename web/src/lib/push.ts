import { deletePushSubscription, getPushKey, putPushSubscription } from './api'

export type PushSupport = 'ok' | 'needs-home-screen' | 'unsupported'

export function pushSupport(): PushSupport {
  if (!('serviceWorker' in navigator)) return 'unsupported'
  if (!('PushManager' in window) || !('Notification' in window)) {
    return /iPhone|iPad/.test(navigator.userAgent) ? 'needs-home-screen' : 'unsupported'
  }
  return 'ok'
}

export const BLOCKED = 'Notifications are off for CalFuel. Turn them on in the iPhone Settings app, under Notifications, then try again.'

export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const b64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(b64)
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

export async function turnOnPush(): Promise<void> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error(BLOCKED)
  const reg = await navigator.serviceWorker.ready
  const { publicKey } = await getPushKey()
  const sub = (await reg.pushManager.getSubscription())
    ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }))
  const j = sub.toJSON()
  if (!j.endpoint || !j.keys?.p256dh || !j.keys.auth) throw new Error("This phone didn't give a notification address. Try again.")
  await putPushSubscription({ endpoint: j.endpoint, keys: { p256dh: j.keys.p256dh, auth: j.keys.auth } })
}

export async function turnOffPush(): Promise<void> {
  if (pushSupport() !== 'ok') return
  const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription()
  if (!sub) return
  await deletePushSubscription(sub.endpoint).catch(() => undefined)
  await sub.unsubscribe()
}
