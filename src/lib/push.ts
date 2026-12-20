import { supabase } from './supabase'

const JOB_STORAGE_KEY = 'nngize-rest-push-job'
const vapidPublicKey = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim()

export type PushSupport = 'unsupported' | 'needs-homescreen' | 'ready'

export function pushSupport(): PushSupport {
  if (typeof window === 'undefined') return 'unsupported'
  const isIos = /iPhone|iPad|iPod/i.test(navigator.userAgent)
  const standalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches
  if (isIos && !standalone) return 'needs-homescreen'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return 'unsupported'
  }
  return 'ready'
}

export function isPushConfigured(): boolean {
  return Boolean(supabase && vapidPublicKey)
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const buffer = new ArrayBuffer(raw.length)
  const output = new Uint8Array(buffer)
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i)
  return output
}

async function getSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== 'ready') return null
  const reg = await navigator.serviceWorker.ready
  return reg.pushManager.getSubscription()
}

export async function hasActivePushSubscription(): Promise<boolean> {
  try {
    return Boolean(await getSubscription())
  } catch {
    return false
  }
}

export async function enableRestPush(): Promise<{ ok: boolean; reason?: string }> {
  const support = pushSupport()
  if (support === 'needs-homescreen') {
    return {
      ok: false,
      reason: 'Trên iPhone, hãy bấm Chia sẻ → Thêm vào Màn hình chính rồi mở lại app từ icon để bật thông báo.',
    }
  }
  if (support === 'unsupported') {
    return { ok: false, reason: 'Trình duyệt này chưa hỗ trợ Web Push.' }
  }
  if (!supabase) {
    return { ok: false, reason: 'Chưa cấu hình Supabase trong .env.' }
  }
  if (!vapidPublicKey) {
    return { ok: false, reason: 'Chưa cấu hình VITE_VAPID_PUBLIC_KEY trong .env.' }
  }

  const perm = await Notification.requestPermission()
  if (perm !== 'granted') {
    return { ok: false, reason: 'Bạn đã từ chối quyền thông báo. Hãy bật lại trong Cài đặt máy.' }
  }

  const reg = await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    })
  }

  const { error } = await supabase.functions.invoke('rest-push', {
    body: { action: 'subscribe', subscription: sub.toJSON() },
  })
  if (error) {
    return { ok: false, reason: `Không lưu được đăng ký push: ${error.message}` }
  }
  return { ok: true }
}

export async function disableRestPush(): Promise<void> {
  await cancelRestPush()
  const sub = await getSubscription()
  if (!sub) return
  if (supabase) {
    await supabase.functions.invoke('rest-push', {
      body: { action: 'unsubscribe', endpoint: sub.endpoint },
    }).catch(() => undefined)
  }
  await sub.unsubscribe().catch(() => undefined)
}

function readStoredJob(): string | null {
  try {
    return localStorage.getItem(JOB_STORAGE_KEY)
  } catch {
    return null
  }
}

function writeStoredJob(jobId: string | null): void {
  try {
    if (jobId) localStorage.setItem(JOB_STORAGE_KEY, jobId)
    else localStorage.removeItem(JOB_STORAGE_KEY)
  } catch {
    // ignore storage errors
  }
}

export async function scheduleRestPush(delaySec: number, nextExercise?: string): Promise<void> {
  if (!supabase || delaySec < 1) return
  const sub = await getSubscription().catch(() => null)
  if (!sub) return

  const prevJobId = readStoredJob()
  writeStoredJob(null)

  const { data, error } = await supabase.functions.invoke<{ jobId?: string }>('rest-push', {
    body: {
      action: 'schedule',
      endpoint: sub.endpoint,
      delaySec: Math.round(delaySec),
      prevJobId,
      title: 'Hết giờ nghỉ!',
      body: nextExercise ? `Vào set tiếp: ${nextExercise}` : 'Đến giờ vào set tiếp theo',
    },
  })
  if (!error && data?.jobId) {
    writeStoredJob(data.jobId)
  }
}

export async function cancelRestPush(): Promise<void> {
  const jobId = readStoredJob()
  writeStoredJob(null)
  if (!supabase || !jobId) return
  await supabase.functions.invoke('rest-push', {
    body: { action: 'cancel', jobId },
  }).catch(() => undefined)
}

export async function sendTestPush(delaySec = 5): Promise<{ ok: boolean; reason?: string }> {
  if (!supabase) return { ok: false, reason: 'Chưa cấu hình Supabase.' }
  const sub = await getSubscription().catch(() => null)
  if (!sub) return { ok: false, reason: 'Hãy bật thông báo trước khi thử.' }

  const { error } = await supabase.functions.invoke('rest-push', {
    body: {
      action: 'schedule',
      endpoint: sub.endpoint,
      delaySec,
      title: 'NNgize — Thử thông báo',
      body: 'Thông báo hết giờ nghỉ đã hoạt động!',
    },
  })
  if (error) return { ok: false, reason: error.message }
  return { ok: true }
}
