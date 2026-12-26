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
 * Aileye ait profilleri, aile_durum kaydını, program bloklarını ve bugünün görevlerini çeker.
 */
export async function fetchFamilySnapshot(aileId = configuredFamilyId, dateKey = getDateKey()) {
  const client = getSupabaseClient()
  if (!client || !aileId) return null

  const [{ data: profiller, error: pErr }, { data: durum, error: dErr }] = await Promise.all([
    client.from('profiller').select('*').eq('aile_id', aileId).order('sinif', { ascending: false }),
    client.from('aile_durum').select('*').eq('aile_id', aileId).maybeSingle(),
  ])

  if (pErr) throw pErr
  if (dErr) throw dErr

  const profileIds = (profiller || []).map((p) => p.id)
  let bloklar = []
  let gorevler = []

  if (profileIds.length > 0) {
    const [bRes, gRes] = await Promise.all([
      client
        .from('program_bloklari')
        .select('*')
        .in('profil_id', profileIds)
        .order('gun_no', { ascending: true })
        .order('sira', { ascending: true }),
      client
        .from('gunluk_gorevler')
        .select('*')
        .in('profil_id', profileIds)
        .eq('tarih', dateKey),
    ])
    if (bRes.error) throw bRes.error
    if (gRes.error) throw gRes.error
    bloklar = bRes.data || []
    gorevler = gRes.data || []
  }

  return {
    profiller: profiller || [],
    aileDurum: durum || null,
    programBloklari: bloklar,
    gunlukGorevler: gorevler,
  }
}

/**
 * +20 dk Tampon durumunu aile_durum tablosuna yazar (Realtime ile tüm cihazlara yayılır).
 */
export async function pushBufferState(aileId, tamponDk, dateKey = getDateKey()) {
  const client = getSupabaseClient()
  if (!client || !aileId) return null

  const { data, error } = await client
    .from('aile_durum')
    .upsert({
      aile_id: aileId,
      tampon_dk: tamponDk,
      tampon_tarih: dateKey,
      sessiz_bas: '20:00',
      sessiz_bit: '20:30',
      guncellendi_at: new Date().toISOString(),
    })
    .select()
    .single()

  if (error) throw error
  return data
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
  const client = getSupabaseClient()
  if (!client || !profilId || !blokId) return null

  const { data, error } = await client
    .from('gunluk_gorevler')
    .upsert(
      {
        profil_id: profilId,
        tarih,
        blok_id: blokId,
        tamamlandi,
        xp_kazanim: tamamlandi ? xpKazanim : 0,
        tamamlanma_at: tamamlandi ? new Date().toISOString() : null,
      },
      { onConflict: 'profil_id,tarih,blok_id' }
    )
    .select()
    .single()

  if (error) throw error

  if (typeof newRewardTotal === 'number') {
    const patch = profileMod === 'ilkokul' ? { yildiz: newRewardTotal } : { xp: newRewardTotal }
    await client.from('profiller').update(patch).eq('id', profilId)
  }

  return data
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
 * Gün Sonu formunu Supabase `gun_sonu_kayitlari` tablosuna tam liste olarak kaydeder.
 */
export async function pushEndOfDayEntry(profilId, entry, summary, dateKey = getDateKey()) {
  const client = getSupabaseClient()
  if (!client || !profilId) return null

  const { data, error } = await client
    .from('gun_sonu_kayitlari')
    .upsert(
      {
        profil_id: profilId,
        tarih: dateKey,
        ders_kayitlari: entry.ders_kayitlari || [],
        toplam_cozulen: summary.toplam_cozulen || 0,
        toplam_dogru: summary.toplam_dogru || 0,
        toplam_yanlis: summary.toplam_yanlis || 0,
        toplam_net: summary.toplam_net || 0,
        kitap_adi: entry.kitap_adi || '',
        kitap_sayfa: Number(entry.kitap_sayfa || 0),
        tr_kelimeler: entry.tr_kelimeler || [],
        ing_kelimeler: entry.ing_kelimeler || [],
        atasozu_deyimler: entry.atasozu_deyimler || [],
        yatma_onaylari: entry.yatma_onaylari || { el_yuz: false, dis: false, canta_oda: false },
        rota_aktarildi: Boolean(entry.rota_aktarildi),
        rota_aktarim_at: entry.rota_aktarim_at || null,
      },
      { onConflict: 'profil_id,tarih' }
    )
    .select()
    .single()

  if (error) throw error
  return data
}

/**
 * Profilin ROTA bağlantı durumunu (`rota_bagli`) Supabase `profiller` tablosunda günceller.
 */
export async function pushRotaBagliStatus(profilId, rotaBagli) {
  const client = getSupabaseClient()
  if (!client || !profilId) return null
  const { error } = await client
    .from('profiller')
    .update({ rota_bagli: Boolean(rotaBagli) })
    .eq('id', profilId)
  if (error) throw error
  return true
}

/**
 * Canlı "Çalışıyor" ve sessiz "Takıldım / Kontrol Bekliyorum" durumunu Supabase'e yazar.
 * Realtime üzerinden ebeveyn ve çocuk cihazları arasında çift taraflı senkronize edilir.
 */
export async function pushLiveStatus(profilId, patch = {}) {
  const client = getSupabaseClient()
  if (!client || !profilId) return null
  const dbPatch = {}
  if ('working' in patch) dbPatch.calisiyor = Boolean(patch.working)
  if ('helpRequested' in patch) dbPatch.yardim_istegi = Boolean(patch.helpRequested)
  if ('helpNote' in patch) dbPatch.yardim_notu = String(patch.helpNote || '')
  if ('helpAt' in patch) dbPatch.yardim_zamani = patch.helpAt || null

  const { error } = await client
    .from('profiller')
    .update(dbPatch)
    .eq('id', profilId)
  if (error) throw error
  return true
}

/**
 * Günlük istisna (Kurs/Judo İptal veya Hafif Gün) kaydını Supabase'e yazar.
 */
export async function pushDailyException(profilId, dateKey, { kursIptal = false, hafifGun = false }) {
  const client = getSupabaseClient()
  if (!client || !profilId) return null
  const { data, error } = await client
    .from('gunluk_istisnalar')
    .upsert(
      {
        profil_id: profilId,
        tarih: dateKey,
        kurs_iptal: Boolean(kursIptal),
        hafif_gun: Boolean(hafifGun),
        guncellendi_at: new Date().toISOString(),
      },
      { onConflict: 'profil_id,tarih' }
    )
    .select()
    .single()
  if (error) throw error
  return data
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
