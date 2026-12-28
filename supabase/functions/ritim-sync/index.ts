import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const DEFAULT_ROTA_API_BASE = 'https://api.okulotomasyon.com/rota'
const ROTA_API_BASE = (Deno.env.get('ROTA_API_URL') || DEFAULT_ROTA_API_BASE).trim().replace(/\/+$/, '')

const SUBJECT_NAME_TO_ROTA_CODE: Record<string, string> = {
  'türkçe': 'turkce',
  'turkce': 'turkce',
  'matematik': 'matematik',
  'fen': 'fen',
  'fen bilimleri': 'fen',
  'inkılap': 'inkilap',
  'inkilap': 'inkilap',
  'inkılap tarihi': 'inkilap',
  'din': 'din',
  'din kültürü': 'din',
  'ingilizce': 'ingilizce',
}

function getWeekRangeFromDateKey(dateKey: string): { weekStart: string; weekEnd: string } {
  const parts = String(dateKey || '').split('-').map(Number)
  const base = parts.length === 3 && parts.every((n) => Number.isFinite(n))
    ? new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]))
    : new Date()
  const day = base.getUTCDay() // 0=Sun, 1=Mon..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day
  const mon = new Date(base)
  mon.setUTCDate(base.getUTCDate() + diffToMon)
  const sun = new Date(mon)
  sun.setUTCDate(mon.getUTCDate() + 6)
  return {
    weekStart: mon.toISOString().slice(0, 10),
    weekEnd: sun.toISOString().slice(0, 10),
  }
}

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  })
}

function extractFirstValid(entry: Record<string, unknown>) {
  const trList = Array.isArray(entry.tr_kelimeler) ? entry.tr_kelimeler : []
  const ingList = Array.isArray(entry.ing_kelimeler) ? entry.ing_kelimeler : []
  const deyimList = Array.isArray(entry.atasozu_deyimler) ? entry.atasozu_deyimler : []

  const firstTr = trList.find((x: any) => String(x?.kelime || '').trim().length > 0) as any
  const firstIng = ingList.find((x: any) => String(x?.kelime || '').trim().length > 0) as any
  const firstDeyim = deyimList.find((x: any) => String(x?.ifade || '').trim().length > 0) as any

  return { firstTr, firstIng, firstDeyim }
}

function mergeRotaNativeDayPayload(
  existingKayit: Record<string, unknown> | null | undefined,
  entry: Record<string, unknown>,
  dateKey?: string,
) {
  const base: Record<string, unknown> = existingKayit && typeof existingKayit === 'object'
    ? { ...existingKayit }
    : {}

  if (dateKey) base.tarih = dateKey

  const dersList = Array.isArray(entry.ders_kayitlari) ? entry.ders_kayitlari : []
  for (const row of dersList as any[]) {
    const key = String(row?.ders || '').trim().toLocaleLowerCase('tr-TR')
    const code = SUBJECT_NAME_TO_ROTA_CODE[key]
    if (!code) continue
    const soru = Math.max(0, Number(row.cozulen) || 0)
    const dogru = Math.max(0, Number(row.dogru) || 0)
    const yanlis = Math.max(0, Number(row.yanlis) || 0)
    if (soru > 0 || dogru > 0 || yanlis > 0) {
      base[`${code}_soru`] = soru
      base[`${code}_dogru`] = dogru
      base[`${code}_yanlis`] = yanlis
    }
  }

  const kitapAdi = String(entry.kitap_adi || '').trim()
  const kitapSayfa = Math.max(0, Number(entry.kitap_sayfa) || 0)
  if (kitapAdi) base.kitap_adi = kitapAdi
  if (kitapSayfa > 0) base.kitap_sayfa = kitapSayfa
  if (typeof entry.kitap_bitti === 'boolean') base.kitap_bitti = entry.kitap_bitti || Boolean(base.kitap_bitti)
  if (entry.deneme || (Array.isArray(entry.denemeler) && entry.denemeler.length > 0)) base.deneme = true
  if (typeof entry.verim === 'number' && entry.verim >= 1 && entry.verim <= 5) base.verim = entry.verim
  const gunNotu = String(entry.gun_notu || '').trim()
  if (gunNotu) base.gun_notu = gunNotu

  const { firstTr, firstIng, firstDeyim } = extractFirstValid(entry)
  if (firstTr) {
    base.kelime = String(firstTr.kelime).trim()
    base.kelime_anlam = String(firstTr.anlam || '').trim()
  }
  if (firstIng) {
    base.ingilizce_kelime = String(firstIng.kelime).trim()
    base.ingilizce_anlam = String(firstIng.anlam || '').trim()
  }
  if (firstDeyim) {
    base.deyim = String(firstDeyim.ifade).trim()
    base.deyim_anlam = String(firstDeyim.anlam || '').trim()
  }

  return base
}

async function pushEntryToRotaServer(
  bridgeToken: string,
  entry: Record<string, unknown>,
  dateKey?: string,
) {
  const getRes = await fetch(`${ROTA_API_BASE}/cetele/bugun`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${bridgeToken}` },
  })

  if (getRes.status === 401 || getRes.status === 403) {
    return {
      ok: false,
      skipped: false,
      reason: 'auth_expired',
      error: `ROTA oturum süresi dolmuş (HTTP ${getRes.status}). Ebeveyn panelinden 6 haneli kod ile yeniden bağlayın.`,
    }
  }

  const getJson = getRes.ok ? await getRes.json().catch(() => ({})) : {}
  const existingKayit = getJson?.kayit || {}
  const mergedPayload = mergeRotaNativeDayPayload(existingKayit, entry, dateKey)

  const postRes = await fetch(`${ROTA_API_BASE}/cetele/bugun`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${bridgeToken}`,
    },
    body: JSON.stringify(mergedPayload),
  })

  if (!postRes.ok) {
    const errText = await postRes.text().catch(() => '')
    return {
      ok: false,
      skipped: false,
      reason: 'rota_post_failed',
      error: `ROTA aktarımı başarısız oldu (HTTP ${postRes.status})${errText ? `: ${errText.slice(0, 140)}` : '.'}`,
    }
  }

  return {
    ok: true,
    skipped: false,
    mock: false,
    syncedAt: new Date().toISOString(),
    message: 'ROTA’ya oku-birleştir-yaz aktarımı tamamlandı.',
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ ok: false, error: 'Yalnızca POST desteklenir.' }, 405)

  try {
    const { aileId, action, payload = {} } = await req.json()
    if (!aileId || typeof aileId !== 'string') {
      return json({ ok: false, error: 'aileId gerekli.' }, 400)
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!supabaseUrl || !serviceRoleKey) {
      return json({ ok: false, error: 'Sunucu ortam değişkenleri eksik.' }, 500)
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    const { data: aile } = await admin.from('aileler').select('id').eq('id', aileId).maybeSingle()
    if (!aile) return json({ ok: false, error: 'Aile bulunamadı.' }, 404)

    if (action === 'snapshot') {
      const dateKey = String(payload.dateKey || new Date().toISOString().slice(0, 10))
      const [{ data: rawProfiller, error: pErr }, { data: durum, error: dErr }] = await Promise.all([
        admin.from('profiller').select('id, aile_id, ad, sinif, mod, xp, yildiz, rota_bagli, rota_bridge_token, rota_bridge_paired_at, uyku_saati, koyu_tema, calisiyor, yardim_istegi, yardim_notu, yardim_zamani').eq('aile_id', aileId).order('sinif', { ascending: false }),
        admin.from('aile_durum').select('*').eq('aile_id', aileId).maybeSingle(),
      ])
      if (pErr) return json({ ok: false, error: pErr.message }, 500)
      if (dErr) return json({ ok: false, error: dErr.message }, 500)

      const profiller = (rawProfiller || []).map(({ rota_bridge_token, ...rest }) => ({
        ...rest,
        rota_token_hazir: Boolean(rota_bridge_token),
      }))

      const ids = profiller.map((p) => p.id)
      const { weekStart, weekEnd } = getWeekRangeFromDateKey(dateKey)
      let bloklar: unknown[] = []
      let gorevler: unknown[] = []
      let istisnalar: unknown[] = []
      let gunSonuKayitlari: unknown[] = []
      let odevler: unknown[] = []
      const haftalikPuanlar: Record<string, number> = {}
      for (const id of ids) haftalikPuanlar[id] = 0

      if (ids.length > 0) {
        const [bRes, gRes, wRes, iRes, gsRes, oRes] = await Promise.all([
          admin.from('program_bloklari').select('*').in('profil_id', ids).order('gun_no', { ascending: true }).order('sira', { ascending: true }),
          admin.from('gunluk_gorevler').select('*').in('profil_id', ids).eq('tarih', dateKey),
          admin.from('gunluk_gorevler').select('profil_id, xp_kazanim').in('profil_id', ids).eq('tamamlandi', true).gte('tarih', weekStart).lte('tarih', weekEnd),
          admin.from('gunluk_istisnalar').select('*').in('profil_id', ids).eq('tarih', dateKey),
          admin.from('gun_sonu_kayitlari').select('profil_id, tarih, toplam_cozulen, toplam_dogru, toplam_yanlis, toplam_net, kitap_sayfa, rota_aktarildi, rota_aktarim_at, guncellendi_at').in('profil_id', ids).eq('tarih', dateKey),
          admin.from('odevler').select('*').in('profil_id', ids).order('teslim_tarihi', { ascending: true }).order('olusturuldu_at', { ascending: false }),
        ])
        bloklar = bRes.data || []
        gorevler = gRes.data || []
        for (const row of (wRes.data || []) as Array<{ profil_id: string; xp_kazanim: number }>) {
          haftalikPuanlar[row.profil_id] = (haftalikPuanlar[row.profil_id] || 0) + Math.max(0, Number(row.xp_kazanim) || 0)
        }
        istisnalar = iRes.data || []
        gunSonuKayitlari = gsRes.data || []
        odevler = oRes.data || []
      }

      return json({
        ok: true,
        profiller,
        aileDurum: durum || null,
        programBloklari: bloklar,
        gunlukGorevler: gorevler,
        haftalikPuanlar,
        haftaBaslangic: weekStart,
        gunlukIstisnalar: istisnalar,
        gunSonuKayitlari,
        odevler,
      })
    }

    if (action === 'add-homework') {
      const { profilId, ders, icerik, teslimTarihi } = payload
      if (!profilId || !ders || !icerik || !teslimTarihi) {
        return json({ ok: false, error: 'Öğrenci, ders, ödev içeriği ve teslim tarihi zorunludur.' }, 400)
      }
      const { data: own } = await admin.from('profiller').select('id').eq('id', profilId).eq('aile_id', aileId).maybeSingle()
      if (!own) return json({ ok: false, error: 'Profil bu aileye ait değil.' }, 403)

      const { data, error } = await admin
        .from('odevler')
        .insert({
          profil_id: profilId,
          ders: String(ders).trim(),
          icerik: String(icerik).trim(),
          teslim_tarihi: String(teslimTarihi).trim(),
        })
        .select()
        .single()
      if (error) return json({ ok: false, error: error.message }, 500)
      return json({ ok: true, odev: data })
    }

    if (action === 'toggle-homework') {
      const { odevId, tamamlandi } = payload
      if (!odevId) return json({ ok: false, error: 'odevId gerekli.' }, 400)
      const { data: existing } = await admin.from('odevler').select('id, profil_id').eq('id', odevId).maybeSingle()
      if (!existing) return json({ ok: false, error: 'Ödev bulunamadı.' }, 404)
      const { data: own } = await admin.from('profiller').select('id').eq('id', existing.profil_id).eq('aile_id', aileId).maybeSingle()
      if (!own) return json({ ok: false, error: 'Bu aileye ait değil.' }, 403)

      const { error } = await admin
        .from('odevler')
        .update({
          tamamlandi: Boolean(tamamlandi),
          tamamlanma_at: tamamlandi ? new Date().toISOString() : null,
        })
        .eq('id', odevId)
      if (error) return json({ ok: false, error: error.message }, 500)
      return json({ ok: true })
    }

    if (action === 'delete-homework') {
      const { odevId } = payload
      if (!odevId) return json({ ok: false, error: 'odevId gerekli.' }, 400)
      const { data: existing } = await admin.from('odevler').select('id, profil_id').eq('id', odevId).maybeSingle()
      if (!existing) return json({ ok: false, error: 'Ödev bulunamadı.' }, 404)
      const { data: own } = await admin.from('profiller').select('id').eq('id', existing.profil_id).eq('aile_id', aileId).maybeSingle()
      if (!own) return json({ ok: false, error: 'Bu aileye ait değil.' }, 403)

      const { error } = await admin.from('odevler').delete().eq('id', odevId)
      if (error) return json({ ok: false, error: error.message }, 500)
      return json({ ok: true })
    }

    if (action === 'pair-rota') {
      const { profilId, kod, dateKey } = payload
      const cleanCode = String(kod || '').trim()
      if (!profilId) return json({ ok: false, error: 'profilId gerekli.' }, 400)
      if (!/^\d{6}$/.test(cleanCode)) {
        return json({ ok: false, error: 'Lütfen 6 haneli sayısal bağlantı kodunu girin.' }, 400)
      }

      const { data: own } = await admin.from('profiller').select('id').eq('id', profilId).eq('aile_id', aileId).maybeSingle()
      if (!own) return json({ ok: false, error: 'Profil bu aileye ait değil.' }, 403)

      const res = await fetch(`${ROTA_API_BASE}/kopru/bagla`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kod: cleanCode }),
      })

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}))
        const detail = errJson?.detail || errJson?.error || `ROTA kodu doğrulanamadı (HTTP ${res.status}).`
        return json({ ok: false, error: detail }, 400)
      }

      const data = await res.json()
      const bridgeToken = data?.token || data?.kopruJeton
      if (!bridgeToken) {
        return json({ ok: false, error: 'ROTA token döndürmedi.' }, 502)
      }

      const pairedAt = new Date().toISOString()
      const { error: upErr } = await admin
        .from('profiller')
        .update({
          rota_bagli: true,
          rota_bridge_token: bridgeToken,
          rota_bridge_paired_at: pairedAt,
        })
        .eq('id', profilId)
        .eq('aile_id', aileId)
      if (upErr) return json({ ok: false, error: upErr.message }, 500)

      let pendingSync: Record<string, unknown> | null = null
      const targetDate = String(dateKey || new Date().toISOString().slice(0, 10))
      const { data: pendingRow } = await admin
        .from('gun_sonu_kayitlari')
        .select('*')
        .eq('profil_id', profilId)
        .eq('tarih', targetDate)
        .eq('rota_aktarildi', false)
        .maybeSingle()

      if (pendingRow) {
        pendingSync = await pushEntryToRotaServer(bridgeToken, pendingRow, targetDate)
        if (pendingSync.ok) {
          await admin
            .from('gun_sonu_kayitlari')
            .update({
              rota_aktarildi: true,
              rota_aktarim_at: pendingSync.syncedAt,
            })
            .eq('id', pendingRow.id)
        }
      }

      return json({
        ok: true,
        mock: false,
        pairedAt,
        ogrenciAd: data?.ogrenciAd || '',
        pendingSync,
        message: pendingSync?.ok
          ? `ROTA bağlandı (${data?.ogrenciAd || 'öğrenci'}) ve bugünkü bekleyen kayıt otomatik aktarıldı!`
          : `ROTA bağlantısı başarıyla kuruldu (${data?.ogrenciAd || 'öğrenci'}).`,
      })
    }

    if (action === 'disconnect-rota') {
      const { profilId } = payload
      if (!profilId) return json({ ok: false, error: 'profilId gerekli.' }, 400)
      const { data: profil } = await admin
        .from('profiller')
        .select('id, rota_bridge_token')
        .eq('id', profilId)
        .eq('aile_id', aileId)
        .maybeSingle()
      if (!profil) return json({ ok: false, error: 'Profil bulunamadı.' }, 404)

      if (profil.rota_bridge_token) {
        await fetch(`${ROTA_API_BASE}/kopru/iptal`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${profil.rota_bridge_token}` },
        }).catch(() => {})
      }

      await admin
        .from('profiller')
        .update({
          rota_bagli: false,
          rota_bridge_token: null,
          rota_bridge_paired_at: null,
        })
        .eq('id', profilId)
        .eq('aile_id', aileId)

      return json({ ok: true })
    }

    if (action === 'sync-rota-pending') {
      const { profilId, dateKey } = payload
      if (!profilId) return json({ ok: false, error: 'profilId gerekli.' }, 400)
      const targetDate = String(dateKey || new Date().toISOString().slice(0, 10))
      const { data: profil } = await admin
        .from('profiller')
        .select('id, rota_bagli, rota_bridge_token')
        .eq('id', profilId)
        .eq('aile_id', aileId)
        .maybeSingle()
      if (!profil) return json({ ok: false, error: 'Profil bulunamadı.' }, 404)
      if (!profil.rota_bagli || !profil.rota_bridge_token) {
        return json({
          ok: false,
          error: 'ROTA tokenı bulunamadı. Lütfen 6 haneli kod ile yeniden bağlayın.',
        }, 400)
      }

      const { data: row } = await admin
        .from('gun_sonu_kayitlari')
        .select('*')
        .eq('profil_id', profilId)
        .eq('tarih', targetDate)
        .maybeSingle()
      if (!row) {
        return json({ ok: false, error: `${targetDate} için gönderilecek gün sonu kaydı bulunamadı.` }, 404)
      }

      const rotaRes = await pushEntryToRotaServer(profil.rota_bridge_token, row, targetDate)
      if (rotaRes.ok) {
        await admin
          .from('gun_sonu_kayitlari')
          .update({
            rota_aktarildi: true,
            rota_aktarim_at: rotaRes.syncedAt,
          })
          .eq('id', row.id)
      }
      return json({ ok: Boolean(rotaRes.ok), rotaResult: rotaRes })
    }

    if (action === 'update-live-status') {
      const { profilId, patch = {} } = payload
      if (!profilId) return json({ ok: false, error: 'profilId gerekli.' }, 400)
      const dbPatch: Record<string, unknown> = {}
      if ('working' in patch) dbPatch.calisiyor = Boolean(patch.working)
      if ('helpRequested' in patch) dbPatch.yardim_istegi = Boolean(patch.helpRequested)
      if ('helpNote' in patch) dbPatch.yardim_notu = String(patch.helpNote || '')
      if ('helpAt' in patch) dbPatch.yardim_zamani = patch.helpAt || null

      const { error } = await admin
        .from('profiller')
        .update(dbPatch)
        .eq('id', profilId)
        .eq('aile_id', aileId)
      if (error) return json({ ok: false, error: error.message }, 500)
      return json({ ok: true })
    }

    if (action === 'update-rota-bagli') {
      const { profilId, rotaBagli } = payload
      if (!profilId) return json({ ok: false, error: 'profilId gerekli.' }, 400)
      const { error } = await admin
        .from('profiller')
        .update({ rota_bagli: Boolean(rotaBagli) })
        .eq('id', profilId)
        .eq('aile_id', aileId)
      if (error) return json({ ok: false, error: error.message }, 500)
      return json({ ok: true })
    }

    if (action === 'update-buffer') {
      const { tamponDk = 0, dateKey = new Date().toISOString().slice(0, 10) } = payload
      const { error } = await admin
        .from('aile_durum')
        .upsert({
          aile_id: aileId,
          tampon_dk: Math.max(0, Math.min(60, Number(tamponDk) || 0)),
          tampon_tarih: dateKey,
          sessiz_bas: '20:00',
          sessiz_bit: '20:30',
          guncellendi_at: new Date().toISOString(),
        })
      if (error) return json({ ok: false, error: error.message }, 500)
      return json({ ok: true })
    }

    if (action === 'upsert-task') {
      const { profilId, blokId, tamamlandi, xpKazanim = 0, tarih, profileMod, newRewardTotal } = payload
      if (!profilId || !blokId) return json({ ok: false, error: 'profilId ve blokId gerekli.' }, 400)
      const { data: own } = await admin.from('profiller').select('id').eq('id', profilId).eq('aile_id', aileId).maybeSingle()
      if (!own) return json({ ok: false, error: 'Profil bu aileye ait değil.' }, 403)

      const { error } = await admin
        .from('gunluk_gorevler')
        .upsert(
          {
            profil_id: profilId,
            tarih: tarih || new Date().toISOString().slice(0, 10),
            blok_id: blokId,
            tamamlandi: Boolean(tamamlandi),
            xp_kazanim: tamamlandi ? Math.max(0, Number(xpKazanim) || 0) : 0,
            tamamlanma_at: tamamlandi ? new Date().toISOString() : null,
          },
          { onConflict: 'profil_id,tarih,blok_id' }
        )
      if (error) return json({ ok: false, error: error.message }, 500)

      if (typeof newRewardTotal === 'number' && Number.isFinite(newRewardTotal)) {
        const safeTotal = Math.max(0, Math.round(newRewardTotal))
        const rewardPatch = profileMod === 'ilkokul' ? { yildiz: safeTotal } : { xp: safeTotal }
        await admin.from('profiller').update(rewardPatch).eq('id', profilId).eq('aile_id', aileId)
      }
      return json({ ok: true })
    }

    if (action === 'update-reward') {
      const { profilId, profileMod, newRewardTotal } = payload
      if (!profilId || typeof newRewardTotal !== 'number' || !Number.isFinite(newRewardTotal)) {
        return json({ ok: false, error: 'profilId ve geçerli newRewardTotal gerekli.' }, 400)
      }
      const { data: own } = await admin.from('profiller').select('id').eq('id', profilId).eq('aile_id', aileId).maybeSingle()
      if (!own) return json({ ok: false, error: 'Profil bu aileye ait değil.' }, 403)

      const safeTotal = Math.max(0, Math.round(newRewardTotal))
      const rewardPatch = profileMod === 'ilkokul' ? { yildiz: safeTotal } : { xp: safeTotal }
      const { error } = await admin.from('profiller').update(rewardPatch).eq('id', profilId).eq('aile_id', aileId)
      if (error) return json({ ok: false, error: error.message }, 500)
      return json({ ok: true, newRewardTotal: safeTotal })
    }

    if (action === 'upsert-exception') {
      const { profilId, dateKey, kursIptal = false, hafifGun = false } = payload
      if (!profilId || !dateKey) return json({ ok: false, error: 'profilId ve dateKey gerekli.' }, 400)
      const { data: own } = await admin.from('profiller').select('id').eq('id', profilId).eq('aile_id', aileId).maybeSingle()
      if (!own) return json({ ok: false, error: 'Profil bu aileye ait değil.' }, 403)

      const { error } = await admin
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
      if (error) return json({ ok: false, error: error.message }, 500)
      return json({ ok: true })
    }

    if (action === 'upsert-end-of-day') {
      const { profilId, dateKey, entry, summary } = payload
      if (!profilId || !dateKey || !entry) return json({ ok: false, error: 'Eksik veri.' }, 400)
      const { data: own } = await admin
        .from('profiller')
        .select('id, rota_bagli, rota_bridge_token')
        .eq('id', profilId)
        .eq('aile_id', aileId)
        .maybeSingle()
      if (!own) return json({ ok: false, error: 'Profil bu aileye ait değil.' }, 403)

      const { error } = await admin
        .from('gun_sonu_kayitlari')
        .upsert(
          {
            profil_id: profilId,
            tarih: dateKey,
            ders_kayitlari: entry.ders_kayitlari || [],
            toplam_cozulen: summary?.toplam_cozulen || 0,
            toplam_dogru: summary?.toplam_dogru || 0,
            toplam_yanlis: summary?.toplam_yanlis || 0,
            toplam_net: summary?.toplam_net || 0,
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
      if (error) return json({ ok: false, error: error.message }, 500)

      let rotaResult: Record<string, unknown> = {
        ok: true,
        skipped: true,
        reason: 'not_connected',
        message: 'ROTA bağlı değil — kayıt yalnızca Ritim/Supabase üzerinde saklandı.',
      }

      if (own.rota_bagli && own.rota_bridge_token) {
        try {
          rotaResult = await pushEntryToRotaServer(own.rota_bridge_token, entry, dateKey)
          if (rotaResult.ok) {
            await admin
              .from('gun_sonu_kayitlari')
              .update({
                rota_aktarildi: true,
                rota_aktarim_at: rotaResult.syncedAt,
              })
              .eq('profil_id', profilId)
              .eq('tarih', dateKey)
          }
        } catch (rotaErr) {
          rotaResult = {
            ok: false,
            skipped: false,
            reason: 'network_error',
            error: rotaErr instanceof Error ? rotaErr.message : 'ROTA bağlantı hatası.',
          }
        }
      } else if (own.rota_bagli && !own.rota_bridge_token) {
        rotaResult = {
          ok: false,
          skipped: true,
          reason: 'missing_token',
          message: 'ROTA bağlı görünüyor ama köprü tokenı eksik — Ebeveyn panelinden 6 haneli kod ile yeniden bağlayın.',
        }
      }

      return json({ ok: true, rotaResult })
    }

    return json({ ok: false, error: `Bilinmeyen action: ${action}` }, 400)
  } catch (err) {
    return json({ ok: false, error: err instanceof Error ? err.message : 'Beklenmeyen hata.' }, 500)
  }
})
