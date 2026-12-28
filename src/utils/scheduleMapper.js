import { PROFILES, DAY_ORDER, DAY_NAMES, buildBedtimeDetail } from '../data/seedSchedule.js'
import { parseTimeToMinutes } from './timeEngine.js'

/**
 * JS Date.getDay() (0=Paz, 1=Pzt..6=Cmt) -> DB gun_no (1=Pzt..7=Paz)
 */
export function jsDayToGunNo(jsDay) {
  return jsDay === 0 ? 7 : jsDay
}

/**
 * DB gun_no (1=Pzt..7=Paz) -> JS Date.getDay() (0=Paz, 1=Pzt..6=Cmt)
 */
export function gunNoToJsDay(gunNo) {
  return gunNo === 7 ? 0 : gunNo
}

/**
 * Faz 1 UI bloğunu Supabase `program_bloklari` satırına dönüştürür.
 */
export function uiBlockToDbRow(block, profilId, gunNo, index = 0) {
  return {
    profil_id: profilId,
    gun_no: gunNo,
    baslangic: block.start,
    bitis: block.end,
    tur: block.isQuiet ? 'quiet' : (block.category || 'questions'),
    baslik: block.title,
    soru_hedefi: Number(block.targetQuestions || 0),
    sira: index,
  }
}

/**
 * Supabase `program_bloklari` satırını Faz 1 UI bloğuna dönüştürür.
 */
export function dbRowToUiBlock(row) {
  const isQuiet = row.tur === 'quiet' || (row.baslangic === '20:00' && row.bitis === '20:30')
  const titleLower = String(row.baslik || '').toLocaleLowerCase('tr-TR')
  const isSleep = !isQuiet && (row.tur === 'sleep' || titleLower.includes('uyku') || titleLower.includes('yatma'))
  const category = isQuiet ? 'quiet' : isSleep ? 'sleep' : (row.tur || 'questions')
  const targetQ = Number(row.soru_hedefi || 0)

  let detail = 'Program bloğu'
  if (isQuiet) {
    detail = 'Tam sessizlik: küçük kardeş uyku saati.'
  } else if (isSleep) {
    detail = buildBedtimeDetail(row.bitis || 'uyku saati', 'Ekranlar dışarıda.')
  } else if (targetQ > 0) {
    detail = `Hedef: ${targetQ} soru`
  } else if (category === 'reading') {
    detail = 'Kitap okuma, yeni kelimeler ve atasözü/deyim.'
  } else if (category === 'rota') {
    detail = 'Gün sonu ROTA özeti, çanta ve yarının planı.'
  } else if (category === 'meal') {
    detail = 'Ailece akşam yemeği.'
  } else if (category === 'homework') {
    detail = 'Günlük okul ödevlerini tamamla.'
  }

  return {
    id: row.id,
    start: row.baslangic,
    end: row.bitis,
    title: row.baslik,
    category,
    isQuiet,
    targetQuestions: targetQ,
    xp: isQuiet ? 25 : isSleep ? 10 : Math.max(10, targetQ > 0 ? targetQ : 20),
    stars: isQuiet ? 2 : isSleep ? 1 : Math.max(1, targetQ >= 25 ? 3 : 2),
    detail,
    sira: row.sira ?? 0,
    gunNo: row.gun_no,
  }
}

/**
 * Faz 1 hazır şablonundaki tüm günleri (1..7) Supabase insert satırlarına çevirir.
 */
export function buildSeedRowsForProfile(profileKey, profilId) {
  const profile = PROFILES[profileKey]
  if (!profile?.schedule) return []
  const rows = []
  for (const jsDay of DAY_ORDER) {
    const gunNo = jsDayToGunNo(jsDay)
    const blocks = profile.schedule[jsDay]?.blocks || []
    blocks.forEach((block, idx) => {
      rows.push(uiBlockToDbRow(block, profilId, gunNo, idx))
    })
  }
  return rows
}

/**
 * Ebeveynin girdiği form verilerinden standart JSON şeması isteyen YZ Promptu üretir.
 */
export function buildAiSchedulePrompt({
  sinif = 7,
  mod = 'lgs',
  kursSaatleri = 'Salı 17:00-19:00, Çarşamba 16:00-18:00',
  sporSaatleri = 'Yok',
  uykuSaati = '22:30',
  gunlukSoruHedefi = 90,
  kitapSayfaHedefi = 30,
  sessizBas = '20:00',
  sessizBit = '20:30',
  ekNotlar = 'Hafta içi Pzt-Per eğlence ekranı yok.',
} = {}) {
  const modAciklama = mod === 'lgs'
    ? 'LGS hazırlık (40 dk odak / 10 dk mola ritmi)'
    : 'İlkokul (20 dk odak / 5-10 dk hareketli mola ritmi)'

  return `Sen deneyimli bir aile eğitim koçusun. Aşağıdaki öğrenci bilgileri için haftalık (gun_no: 1=Pazartesi ... 7=Pazar) dengeli ve uygulanabilir bir ders programı oluştur.

Öğrenci Bilgileri:
- Sınıf: ${sinif}. Sınıf
- Program Modu: ${modAciklama}
- Kurs / Dershane Saatleri: ${kursSaatleri || 'Yok'}
- Spor / Aktivite Saatleri: ${sporSaatleri || 'Yok'}
- Günlük Soru Alt Sınırı (ortalama): ${gunlukSoruHedefi} soru
- Günlük Kitap Okuma Hedefi: ${kitapSayfaHedefi} sayfa
- Uyku Saati: ${uykuSaati}
- SABİT KURAL (İHLAL ETME): ${sessizBas}–${sessizBit} arası HER GÜN "quiet" türünde "Tam Sessizlik" bloğu olmalı (küçük kardeş uyku saati).
- Ek Notlar: ${ekNotlar || 'Yok'}

Çıktı Kuralları:
- YALNIZCA geçerli JSON döndür (açıklama metni, markdown yorumu yazma).
- Saat biçimi kesinlikle "HH:mm" (24 saat) olmalı.
- Her blokta şu alanlar bulunmalı:
  - gun_no: 1..7 arası tamsayı (1=Pazartesi, 7=Pazar)
  - baslangic: "HH:mm"
  - bitis: "HH:mm"
  - tur: "homework" | "questions" | "reading" | "meal" | "course" | "sport" | "quiet" | "rota" | "reward" | "exam" | "sleep"
  - baslik: kısa ve net Türkçe başlık
  - soru_hedefi: tamsayı (>= 0)

Örnek JSON şeması:
{
  "bloklar": [
    { "gun_no": 1, "baslangic": "16:30", "bitis": "17:00", "tur": "homework", "baslik": "Okul Ödevleri", "soru_hedefi": 0 },
    { "gun_no": 1, "baslangic": "17:00", "bitis": "18:20", "tur": "questions", "baslik": "60 Soru (Ana Blok)", "soru_hedefi": 60 },
    { "gun_no": 1, "baslangic": "${sessizBas}", "bitis": "${sessizBit}", "tur": "quiet", "baslik": "Tam Sessizlik", "soru_hedefi": 0 }
  ]
}`
}

const VALID_TIME_RE = /^([01][0-9]|2[0-3]):[0-5][0-9]$/
const ALLOWED_TYPES = new Set([
  'homework', 'questions', 'reading', 'meal', 'course',
  'sport', 'quiet', 'rota', 'reward', 'exam', 'sleep',
])

/**
 * YZ'den dönen ham metni (markdown ```json blokları dahil) ayrıştırır ve doğrular.
 * Hataları net Türkçe mesajlarla döndürür.
 */
export function parseAndValidateAiSchedule(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    return { ok: false, errors: ['JSON metni boş.'], blocks: [] }
  }

  let cleaned = rawText.trim()
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim()
  }

  let parsed
  try {
    parsed = JSON.parse(cleaned)
  } catch (err) {
    return {
      ok: false,
      errors: [`Geçersiz JSON biçimi: ${err.message}`],
      blocks: [],
    }
  }

  const rawList = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.bloklar)
      ? parsed.bloklar
      : Array.isArray(parsed?.blocks)
        ? parsed.blocks
        : null

  if (!rawList || rawList.length === 0) {
    return {
      ok: false,
      errors: ['JSON içinde boş olmayan bir "bloklar" dizisi bulunamadı.'],
      blocks: [],
    }
  }

  const errors = []
  const validBlocks = []

  rawList.forEach((item, idx) => {
    const label = `Satır ${idx + 1}`
    const gunNo = Number(item?.gun_no)
    const baslangic = String(item?.baslangic || '').trim()
    const bitis = String(item?.bitis || '').trim()
    const baslik = String(item?.baslik || '').trim()
    const tur = String(item?.tur || 'questions').trim().toLowerCase()
    const soruHedefi = Number(item?.soru_hedefi ?? 0)

    if (!Number.isInteger(gunNo) || gunNo < 1 || gunNo > 7) {
      errors.push(`${label}: gun_no 1..7 arası olmalı.`)
      return
    }
    if (!VALID_TIME_RE.test(baslangic) || !VALID_TIME_RE.test(bitis)) {
      errors.push(`${label}: baslangic/bitis "HH:mm" biçiminde olmalı (${baslangic}–${bitis}).`)
      return
    }
    if (parseTimeToMinutes(bitis) <= parseTimeToMinutes(baslangic)) {
      errors.push(`${label}: bitiş saati (${bitis}) başlangıçtan (${baslangic}) büyük olmalı.`)
      return
    }
    if (!baslik) {
      errors.push(`${label}: baslik boş olamaz.`)
      return
    }

    validBlocks.push({
      gun_no: gunNo,
      baslangic,
      bitis,
      tur: ALLOWED_TYPES.has(tur) ? tur : 'questions',
      baslik,
      soru_hedefi: Number.isFinite(soruHedefi) && soruHedefi >= 0 ? Math.round(soruHedefi) : 0,
      sira: idx,
    })
  })

  if (errors.length > 0 && validBlocks.length === 0) {
    return { ok: false, errors, blocks: [] }
  }

  // Gün ve başlangıç saatine göre sırala + sıra numarası ata
  validBlocks.sort((a, b) => {
    if (a.gun_no !== b.gun_no) return a.gun_no - b.gun_no
    return parseTimeToMinutes(a.baslangic) - parseTimeToMinutes(b.baslangic)
  })
  const dayCounters = {}
  const normalized = validBlocks.map((b) => {
    const idx = dayCounters[b.gun_no] || 0
    dayCounters[b.gun_no] = idx + 1
    return { ...b, sira: idx }
  })

  // Günlük soru özeti ve sessiz pencere kontrolü (bilgi amaçlı uyarılar)
  const warnings = []
  const byDay = {}
  normalized.forEach((b) => {
    if (!byDay[b.gun_no]) byDay[b.gun_no] = []
    byDay[b.gun_no].push(b)
  })
  Object.entries(byDay).forEach(([g, list]) => {
    const hasQuiet = list.some((b) => b.baslangic === '20:00' && b.bitis === '20:30')
    if (!hasQuiet) {
      warnings.push(`${DAY_NAMES[gunNoToJsDay(Number(g))]} gününde 20:00–20:30 Tam Sessizlik bloğu eksik.`)
    }
  })

  return {
    ok: true,
    blocks: normalized,
    errors,
    warnings,
    totalQuestions: normalized.reduce((s, b) => s + b.soru_hedefi, 0),
  }
}
