import {
  getSupabaseClient,
  isSupabaseConfigured,
  configuredFamilyId,
  setParentSessionToken,
} from './supabaseClient.js'
import { buildSeedRowsForProfile } from '../utils/scheduleMapper.js'
import { getDateKey } from '../utils/timeEngine.js'

/**
 * Ebeveyn PIN doğrulamasını Supabase Edge Function (verify-pin) üzerinden yapar.
 */
export async function verifyParentPin(pin, aileId = configuredFamilyId, action = 'verify') {
  const client = getSupabaseClient()
  if (!isSupabaseConfigured || !client) {
    return {
      ok: false,
      offline: true,
      error: 'Supabase bağlantısı yapılandırılmamış (.env dosyasını kontrol edin).',
    }
  }
  if (!aileId) {
    return {
      ok: false,
      error: 'VITE_AILE_ID tanımlı değil.',
    }
  }

  const { data, error } = await client.functions.invoke('verify-pin', {
    body: { aileId, pin, action },
  })

  if (error) {
    let msg = error.message || 'PIN doğrulama başarısız.'
    try {
      const ctx = await error.context?.json?.()
      if (ctx?.error) msg = ctx.error
      if (ctx?.locked) {
        return {
          ok: false,
          locked: true,
          lockedUntil: ctx.lockedUntil,
          remainingMinutes: ctx.remainingMinutes,
          error: msg,
        }
      }
      if (ctx?.needsSetup) {
        return { ok: false, needsSetup: true, error: msg }
      }
    } catch {
      // ignore parse errors
    }
    return { ok: false, error: msg }
  }

  if (data?.ok && data?.token) {
    setParentSessionToken(data.token)
  }
  return data || { ok: false, error: 'Beklenmeyen yanıt.' }
}

/**
 * Opsiyonel Gemini Edge Function üzerinden doğrudan program önerisi alır.
 */
export async function requestAiScheduleFromEdge(prompt) {
  const client = getSupabaseClient()
  if (!isSupabaseConfigured || !client) {
    return { ok: false, error: 'Supabase bağlantısı aktif değil.' }
  }
  const { data, error } = await client.functions.invoke('ai-schedule-suggest', {
    body: { prompt },
  })
  if (error) {
    return { ok: false, error: error.message || 'YZ Edge Function çağrısı başarısız.' }
  }
  return data || { ok: false, error: 'Boş yanıt alındı.' }
}

/**
 * Güvenli sunucu tarafı senkronizasyon köprüsü (`ritim-sync` Edge Function).
 * Student iPad (iOS 15.8) ve Ebeveyn telefonu dahil tüm cihazlarda RLS/anon
 * hatası olmadan çalışır; `service_role` yalnızca sunucuda kalır.
 */
async function invokeRitimSync(action, payload = {}, aileId = configuredFamilyId) {
  const client = getSupabaseClient()
  if (!isSupabaseConfigured || !client || !aileId) return null
  const { data, error } = await client.functions.invoke('ritim-sync', {
    body: { aileId, action, payload },
  })
  if (error) {
    let msg = error.message || `ritim-sync(${action}) hatası.`
    try {
      const ctx = await error.context?.json?.()
      if (ctx?.error) msg = ctx.error
    } catch {
      // ignore non-JSON error bodies
    }
    throw new Error(msg)
  }
  if (data?.ok === false) {
    throw new Error(data.error || `ritim-sync(${action}) başarısız.`)
  }
  return data
}

/**
 * Aileye ait profilleri, aile_durum kaydını, program bloklarını ve bugünün görevlerini çeker.
 */
export async function fetchFamilySnapshot(aileId = configuredFamilyId, dateKey = getDateKey()) {
  if (!isSupabaseConfigured || !aileId) return null
  const data = await invokeRitimSync('snapshot', { dateKey }, aileId)
  if (!data) return null
  return {
    profiller: data.profiller || [],
    aileDurum: data.aileDurum || null,
    programBloklari: data.programBloklari || [],
    gunlukGorevler: data.gunlukGorevler || [],
    haftalikPuanlar: data.haftalikPuanlar || {},
    haftaBaslangic: data.haftaBaslangic || null,
    gunlukIstisnalar: data.gunlukIstisnalar || [],
    gunSonuKayitlari: data.gunSonuKayitlari || [],
    odevler: data.odevler || [],
  }
}

/**
 * +20 dk Tampon durumunu aile_durum tablosuna yazar.
 */
export async function pushBufferState(aileId, tamponDk, dateKey = getDateKey()) {
  if (!isSupabaseConfigured || !aileId) return null
  return invokeRitimSync('update-buffer', { tamponDk, dateKey }, aileId)
}

/**
 * Çocuk bir bloğu "Tamamladım" yaptığında gunluk_gorevler ve profil XP/Yıldızını günceller.
 */
export async function pushTaskCompletion({
  profilId,
  blokId,
  tamamlandi,
  xpKazanim = 0,
  tarih = getDateKey(),
  profileMod = 'lgs',
  newRewardTotal = null,
}) {
  if (!isSupabaseConfigured || !profilId || !blokId) return null
  return invokeRitimSync('upsert-task', {
    profilId,
    blokId,
    tamamlandi,
    xpKazanim,
    tarih,
    profileMod,
    newRewardTotal,
  })
}

/**
 * Kaçırılan blok / ROTA / yatma cezası veya iadesi sonrası güncel XP / Yıldız toplamını Supabase'e yazar.
 */
export async function pushRewardTotal({
  profilId,
  profileMod = 'lgs',
  newRewardTotal = 0,
}) {
  if (!isSupabaseConfigured || !profilId) return null
  return invokeRitimSync('update-reward', {
    profilId,
    profileMod,
    newRewardTotal: Math.max(0, Math.round(Number(newRewardTotal) || 0)),
  })
}

/**
 * Faz 1 hazır şablonunu ilgili profil için program_bloklari tablosuna yükler (önce eskileri temizler).
 */
export async function seedDefaultScheduleToDb(profileKey, profilId) {
  const client = getSupabaseClient()
  if (!client || !profilId) return []

  const rows = buildSeedRowsForProfile(profileKey, profilId)
  const { error: delErr } = await client
    .from('program_bloklari')
    .delete()
    .eq('profil_id', profilId)
  if (delErr) throw delErr

  const { data, error } = await client.from('program_bloklari').insert(rows).select()
  if (error) throw error
  return data || []
}

/**
 * Manuel program bloğu ekleme / güncelleme / silme ve toplu YZ JSON aktarımı.
 */
export async function insertProgramBlock(row) {
  const client = getSupabaseClient()
  if (!client) throw new Error('Supabase bağlı değil.')
  const { data, error } = await client.from('program_bloklari').insert(row).select().single()
  if (error) throw error
  return data
}

export async function updateProgramBlock(blockId, patch) {
  const client = getSupabaseClient()
  if (!client) throw new Error('Supabase bağlı değil.')
  const { data, error } = await client
    .from('program_bloklari')
    .update(patch)
    .eq('id', blockId)
    .select()
    .single()
  if (error) throw error
  return data
}

export async function deleteProgramBlock(blockId) {
  const client = getSupabaseClient()
  if (!client) throw new Error('Supabase bağlı değil.')
  const { error } = await client.from('program_bloklari').delete().eq('id', blockId)
  if (error) throw error
}

export async function replaceScheduleFromAi(profilId, aiBlocks, targetGunNos = null) {
  const client = getSupabaseClient()
  if (!client || !profilId) throw new Error('Supabase bağlı değil.')

  let delQuery = client.from('program_bloklari').delete().eq('profil_id', profilId)
  if (Array.isArray(targetGunNos) && targetGunNos.length > 0) {
    delQuery = delQuery.in('gun_no', targetGunNos)
  }
  const { error: delErr } = await delQuery
  if (delErr) throw delErr

  const rows = aiBlocks.map((b, idx) => ({
    profil_id: profilId,
    gun_no: b.gun_no,
    baslangic: b.baslangic,
    bitis: b.bitis,
    tur: b.tur,
    baslik: b.baslik,
    soru_hedefi: b.soru_hedefi || 0,
    sira: b.sira ?? idx,
  }))

  const { data, error } = await client.from('program_bloklari').insert(rows).select()
  if (error) throw error
  return data || []
}

/**
 * Ebeveyn panelinden öğretmen ödevi ekleme / öğrenci tarafından tamamlandı işaretleme / silme.
 */
export async function addHomeworkOnServer(profilId, { ders, icerik, teslimTarihi }) {
  if (!isSupabaseConfigured || !profilId) return { ok: false, error: 'Supabase bağlı değil.' }
  try {
    return await invokeRitimSync('add-homework', { profilId, ders, icerik, teslimTarihi })
  } catch (err) {
    return { ok: false, error: err?.message || 'Ödev eklenemedi.' }
  }
}

export async function toggleHomeworkOnServer(odevId, tamamlandi) {
  if (!isSupabaseConfigured || !odevId) return { ok: false }
  try {
    return await invokeRitimSync('toggle-homework', { odevId, tamamlandi: Boolean(tamamlandi) })
  } catch (err) {
    return { ok: false, error: err?.message || 'Ödev güncellenemedi.' }
  }
}

export async function deleteHomeworkOnServer(odevId) {
  if (!isSupabaseConfigured || !odevId) return { ok: false }
  try {
    return await invokeRitimSync('delete-homework', { odevId })
  } catch (err) {
    return { ok: false, error: err?.message || 'Ödev silinemedi.' }
  }
}

/**
 * Gün Sonu formunu Supabase `gun_sonu_kayitlari` tablosuna tam liste olarak kaydeder.
 * Sunucu tarafında (`ritim-sync`) ROTA bağlıysa ve token hazırsa otomatik olarak
 * `https://api.okulotomasyon.com/rota/cetele/bugun` adresine oku-birleştir-yaz yapar.
 */
export async function pushEndOfDayEntry(profilId, entry, summary, dateKey = getDateKey()) {
  if (!isSupabaseConfigured || !profilId) return null
  return invokeRitimSync('upsert-end-of-day', { profilId, dateKey, entry, summary })
}

/**
 * 6 haneli tek seferlik kod ile sunucu tarafında ROTA eşleştirmesi yapar.
 * Token `profiller.rota_bridge_token` alanında güvenli saklanır; tarayıcıya hiç dönmez.
 */
export async function pairRotaOnServer(profilId, kod, dateKey = getDateKey()) {
  if (!isSupabaseConfigured || !profilId) return { ok: false, error: 'Supabase bağlı değil.' }
  try {
    return await invokeRitimSync('pair-rota', { profilId, kod, dateKey })
  } catch (err) {
    return { ok: false, error: err?.message || 'ROTA eşleştirme hatası.' }
  }
}

/**
 * Sunucu tarafında ROTA köprü bağlantısını iptal eder ve token'ı temizler.
 */
export async function disconnectRotaOnServer(profilId) {
  if (!isSupabaseConfigured || !profilId) return { ok: true }
  try {
    return await invokeRitimSync('disconnect-rota', { profilId })
  } catch (err) {
    return { ok: false, error: err?.message || 'ROTA bağlantı iptal hatası.' }
  }
}

/**
 * Belirtilen gün için bekleyen (rota_aktarildi = false) gün sonu kaydını sunucudan ROTA'ya gönderir.
 */
export async function syncPendingRotaOnServer(profilId, dateKey = getDateKey()) {
  if (!isSupabaseConfigured || !profilId) return { ok: false, error: 'Supabase bağlı değil.' }
  try {
    return await invokeRitimSync('sync-rota-pending', { profilId, dateKey })
  } catch (err) {
    return { ok: false, error: err?.message || 'ROTA aktarım hatası.' }
  }
}

/**
 * Profilin ROTA bağlantı durumunu (`rota_bagli`) Supabase `profiller` tablosunda günceller.
 */
export async function pushRotaBagliStatus(profilId, rotaBagli) {
  if (!isSupabaseConfigured || !profilId) return null
  return invokeRitimSync('update-rota-bagli', { profilId, rotaBagli: Boolean(rotaBagli) })
}

/**
 * Canlı "Çalışıyor" ve sessiz "Takıldım / Kontrol Bekliyorum" durumunu Supabase'e yazar.
 */
export async function pushLiveStatus(profilId, patch = {}) {
  if (!isSupabaseConfigured || !profilId) return null
  return invokeRitimSync('update-live-status', { profilId, patch })
}

/**
 * Günlük istisna (Kurs/Judo İptal veya Hafif Gün) kaydını Supabase'e yazar.
 */
export async function pushDailyException(profilId, dateKey, { kursIptal = false, hafifGun = false }) {
  if (!isSupabaseConfigured || !profilId) return null
  return invokeRitimSync('upsert-exception', {
    profilId,
    dateKey,
    kursIptal: Boolean(kursIptal),
    hafifGun: Boolean(hafifGun),
  })
}

/**
 * Canlı Realtime abonelikleri:
 * - aile_durum (ebeveyn +20 dk tamponu anında iki çocuğa yansır)
 * - gunluk_gorevler (çocuk "Tamamladım ✓" yapınca ebeveyn paneli canlı güncellenir)
 * - profiller (XP / Yıldız güncellemeleri)
 * - program_bloklari (program editörü değişiklikleri)
 */
export function subscribeFamilyRealtime(aileId, callbacks = {}) {
  const client = getSupabaseClient()
  if (!client || !aileId) return () => {}

  const channel = client
    .channel(`ritim-family-${aileId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'aile_durum', filter: `aile_id=eq.${aileId}` },
      (payload) => callbacks.onAileDurum?.(payload)
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'gunluk_gorevler' },
      (payload) => callbacks.onGunlukGorev?.(payload)
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'profiller', filter: `aile_id=eq.${aileId}` },
      (payload) => callbacks.onProfil?.(payload)
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'program_bloklari' },
      (payload) => callbacks.onProgramBlok?.(payload)
    )
    .subscribe((status) => {
      callbacks.onStatusChange?.(status)
    })

  return () => {
    client.removeChannel(channel)
  }
}
