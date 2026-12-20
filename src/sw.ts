import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching'
import { registerRoute } from 'workbox-routing'
import { CacheFirst } from 'workbox-strategies'

interface SwNotificationActionEvent extends Event {
  notification: Notification & { data?: { url?: string } }
  waitUntil: (p: Promise<unknown>) => void
}

interface SwPushEvent extends Event {
  data?: { json: () => unknown; text: () => string }
  waitUntil: (p: Promise<unknown>) => void
}

interface SwExtendableEvent extends Event {
  waitUntil: (p: Promise<unknown>) => void
}

interface SwGlobal {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>
  skipWaiting: () => Promise<void>
  clients: {
    claim: () => Promise<void>
    matchAll: (opts?: { type?: string; includeUncontrolled?: boolean }) => Promise<Array<{ url: string; focus?: () => Promise<unknown> }>>
    openWindow: (url: string) => Promise<unknown>
  }
  registration: ServiceWorkerRegistration
  addEventListener: (type: string, listener: (event: never) => void) => void
}

const sw = self as unknown as SwGlobal

sw.addEventListener('install', () => {
  void sw.skipWaiting()
})

sw.addEventListener('activate', (event: SwExtendableEvent) => {
  event.waitUntil(sw.clients.claim())
})

cleanupOutdatedCaches()
precacheAndRoute((self as unknown as SwGlobal).__WB_MANIFEST)

// ocr/ (7 MB) chỉ tải khi bấm nhập từ ảnh, rồi giữ lại trên máy
registerRoute(/\/ocr\//, new CacheFirst({ cacheName: 'ocr' }))

sw.addEventListener('push', (event: SwPushEvent) => {
  let payload: { title?: string; body?: string; tag?: string; url?: string } = {}
  if (event.data) {
    try {
      payload = event.data.json() as typeof payload
    } catch {
      payload = { body: event.data.text() }
    }
  }
  const title = payload.title || 'Hết giờ nghỉ!'
  const options = {
    body: payload.body || 'Đến giờ vào set tiếp theo',
    icon: './icon-192.png',
    badge: './icon-192.png',
    tag: payload.tag || 'nngize-rest',
    renotify: true,
    data: { url: payload.url || './' },
  } as NotificationOptions
  event.waitUntil(sw.registration.showNotification(title, options))
})

sw.addEventListener('notificationclick', (event: SwNotificationActionEvent) => {
  event.notification.close()
  const targetUrl = event.notification.data?.url || './'
  event.waitUntil(
    sw.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client && typeof client.focus === 'function') {
          return client.focus()
        }
      }
      return sw.clients.openWindow(targetUrl)
    }),
  )
})
