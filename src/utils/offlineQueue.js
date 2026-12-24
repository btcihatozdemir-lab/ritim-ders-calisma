/**
 * FAZ 2.6 — Çevrimdışı Dayanıklı İşlem Kuyruğu
 * İnternet koptuğunda çocuk işlemleri localStorage kuyruğunda bekler,
 * bağlantı geri geldiği an sessizce Supabase'e senkronize edilir.
 */

const QUEUE_KEY = 'ritim_offline_queue_v1'

export function loadOfflineQueue(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!storage) return []
  try {
    const raw = storage.getItem(QUEUE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveOfflineQueue(queue, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!storage) return
  try {
    storage.setItem(QUEUE_KEY, JSON.stringify(queue))
  } catch {
    // ignore quota errors
  }
}

export function enqueueOfflineAction(action, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  const queue = loadOfflineQueue(storage)
  const item = {
    id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
    ...action,
  }
  queue.push(item)
  saveOfflineQueue(queue, storage)
  return queue
}

/**
 * Kuyruktaki tüm işlemleri sırayla işleyici fonksiyona gönderir.
 * Başarılı olanlar silinir; başarısız olanlar sessiz tekrar deneme için kuyrukta kalır.
 */
export async function flushOfflineQueue(
  handler,
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  const queue = loadOfflineQueue(storage)
  if (queue.length === 0) {
    return { flushedCount: 0, remainingCount: 0 }
  }

  const remaining = []
  let flushedCount = 0

  for (const item of queue) {
    try {
      const ok = await handler(item)
      if (ok !== false) {
        flushedCount += 1
      } else {
        remaining.push(item)
      }
    } catch {
      remaining.push(item)
    }
  }

  saveOfflineQueue(remaining, storage)
  return { flushedCount, remainingCount: remaining.length }
}
