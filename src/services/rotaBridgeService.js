import { mergeRotaDayPayload, mergeRotaNativeDayPayload } from '../utils/endOfDayLogic.js'

const ROTA_API_BASE = (import.meta.env.VITE_ROTA_API_URL?.trim() || '').replace(/\/+$/, '')
export const isRotaLiveApiConfigured = Boolean(ROTA_API_BASE)

/**
 * 6 haneli tek seferlik bağlantı kodu ile öğrencinin ROTA köprüsünü eşleştirir.
 * Mail eşleştirmesi YOKTUR; yalnızca o öğrencinin günlük verisini yazmaya yetkili
 * iptal edilebilir köprü jetonu döndürülür.
 */
export async function pairWithRotaCode(profilId, rawCode) {
  const code = String(rawCode || '').trim()
  if (!/^\d{6}$/.test(code)) {
    return { ok: false, error: 'Lütfen 6 haneli sayısal bağlantı kodunu girin.' }
  }

  if (!isRotaLiveApiConfigured) {
    // Mock mod: gerçek .NET API'ye dokunmadan test edilebilir köprü jetonu
    return {
      ok: true,
      mock: true,
      bridgeToken: `mock-rota-${profilId}-${code}-${Date.now().toString(36)}`,
      message: 'Mock modda ROTA köprüsü bağlandı.',
    }
  }

  const res = await fetch(`${ROTA_API_BASE}/kopru/bagla`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kod: code }),
  })
  if (!res.ok) {
    return { ok: false, error: `ROTA kodu doğrulanamadı (HTTP ${res.status}).` }
  }
  const data = await res.json()
  return {
    ok: true,
    mock: false,
    bridgeToken: data.token || data.kopruJeton,
    message: 'ROTA bağlantısı başarıyla kuruldu.',
  }
}

/**
 * Köprü jetonunu iptal eder (rota_bagli = false).
 */
export async function revokeRotaBridge(bridgeToken) {
  if (!isRotaLiveApiConfigured || !bridgeToken || bridgeToken.startsWith('mock-')) {
    return { ok: true, mock: true }
  }
  await fetch(`${ROTA_API_BASE}/kopru/iptal`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${bridgeToken}` },
  }).catch(() => {})
  return { ok: true, mock: false }
}

/**
 * Gün Sonu verisini OPSİYONEL olarak ROTA'ya aktarır:
 * 1. `rotaBagli !== true` ise HİÇBİR istek atmaz (tamamen bağımsız çalışır).
 * 2. Önce mevcut günün kaydını OKUR (GET /rota/cetele/bugun).
 * 3. Ritim verilerini üzerine BİRLEŞTİRİR (ilk girilen geçerli kuralı).
 * 4. Birleştirilmiş yükü YAZAR (POST /rota/cetele/bugun).
 */
export async function syncEndOfDayToRota({
  rotaBagli = false,
  bridgeToken = null,
  entry,
  profileId = 'grade7',
  mockExisting = null,
}) {
  if (!rotaBagli || !bridgeToken) {
    return {
      ok: true,
      skipped: true,
      reason: 'not_connected',
      message: 'ROTA bağlı değil — kayıt yalnızca Ritim/Supabase üzerinde saklandı.',
    }
  }

  // Mock modda gerçek ağ isteği yapmadan oku-birleştir-yaz sonucunu üret
  if (!isRotaLiveApiConfigured || bridgeToken.startsWith('mock-')) {
    const existing = mockExisting || { gun_notu: 'ROTA-korunan-not', verim: 4 }
    const mergedPayload = mergeRotaNativeDayPayload(existing, entry)
    return {
      ok: true,
      skipped: false,
      mock: true,
      existingPayload: existing,
      mergedPayload,
      syncedAt: new Date().toISOString(),
      message: 'Mock ROTA aktarımı tamamlandı (oku-birleştir-yaz).',
    }
  }

  // Gerçek mod: 1) OKU (Rota { kayit: {...}, hazir: true } zarfı döndürür)
  const getRes = await fetch(`${ROTA_API_BASE}/cetele/bugun`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${bridgeToken}` },
  })
  const getJson = getRes.ok ? await getRes.json() : {}
  const existingKayit = getJson?.kayit || {}

  // 2) BİRLEŞTİR (snake_case Rota şeması + ilk girilen geçerli kuralı)
  const mergedPayload = mergeRotaNativeDayPayload(existingKayit, entry)

  // 3) YAZ
  const postRes = await fetch(`${ROTA_API_BASE}/cetele/bugun`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${bridgeToken}`,
    },
    body: JSON.stringify(mergedPayload),
  })

  if (!postRes.ok) {
    return {
      ok: false,
      skipped: false,
      error: `ROTA aktarımı başarısız oldu (HTTP ${postRes.status}).`,
    }
  }

  return {
    ok: true,
    skipped: false,
    mock: false,
    mergedPayload,
    syncedAt: new Date().toISOString(),
    message: 'ROTA’ya oku-birleştir-yaz aktarımı tamamlandı.',
  }
}
