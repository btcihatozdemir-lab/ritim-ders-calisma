import { parseTimeToMinutes } from './timeEngine.js'

export const ROTA_SUBJECTS_BY_LEVEL = {
  ilkokul: ['Türkçe', 'Matematik', 'Fen Bilimleri', 'Hayat (Sosyal) Bilgisi', 'Din Kültürü', 'İngilizce'],
  ortaokul: ['Türkçe', 'Matematik', 'Fen Bilimleri', 'Sosyal Bilgiler', 'Din Kültürü', 'İngilizce'],
  lise: ['Türkçe', 'Matematik', 'Fizik', 'Kimya', 'Biyoloji', 'Tarih', 'Coğrafya', 'Felsefe', 'Din Kültürü', 'İngilizce'],
}

export function getSubjectsForGrade(gradeOrProfileId) {
  if (gradeOrProfileId === 'grade3' || gradeOrProfileId === 'ilkokul') return ROTA_SUBJECTS_BY_LEVEL.ilkokul
  if (gradeOrProfileId === 'grade7' || gradeOrProfileId === 'ortaokul') return ROTA_SUBJECTS_BY_LEVEL.ortaokul
  if (gradeOrProfileId === 'lise') return ROTA_SUBJECTS_BY_LEVEL.lise
  const num = Number(gradeOrProfileId)
  if (Number.isFinite(num)) {
    if (num >= 1 && num <= 4) return ROTA_SUBJECTS_BY_LEVEL.ilkokul
    if (num >= 5 && num <= 8) return ROTA_SUBJECTS_BY_LEVEL.ortaokul
    if (num >= 9 && num <= 12) return ROTA_SUBJECTS_BY_LEVEL.lise
  }
  return ROTA_SUBJECTS_BY_LEVEL.ortaokul
}

export const DEFAULT_SUBJECTS = {
  grade7: ROTA_SUBJECTS_BY_LEVEL.ortaokul,
  grade3: ROTA_SUBJECTS_BY_LEVEL.ilkokul,
  ilkokul: ROTA_SUBJECTS_BY_LEVEL.ilkokul,
  ortaokul: ROTA_SUBJECTS_BY_LEVEL.ortaokul,
  lise: ROTA_SUBJECTS_BY_LEVEL.lise,
}

export const END_OF_DAY_TIMES = {
  grade7: '22:05',
  grade3: '20:30',
}

/**
 * Verilen saat gün sonu formunun otomatik aktif olma saatine ulaştı mı?
 * 3. Sınıf: 20:30 / 7. Sınıf: 22:05
 */
export function isEndOfDayTime(nowMinutes, profileId) {
  const triggerTime = END_OF_DAY_TIMES[profileId] || END_OF_DAY_TIMES.grade7
  return nowMinutes >= parseTimeToMinutes(triggerTime)
}

/**
 * ROTA zorunlu modal pencere durumu:
 * - 'before': Henüz ROTA saati gelmedi
 * - 'submitted': Bugünün verisi girildi/gönderildi
 * - 'forced': ROTA saati geldi, uyku saatine kadar ZORUNLU modal açık (veri girilmeden kapanmaz!)
 * - 'expired': Uyku saati geçti ve veri girilmedi ("Süre dolmuş — veri girilmedi")
 */
export function getEndOfDayWindowState({
  nowMinutes,
  profileId,
  bedtime = null,
  isSubmitted = false,
  bufferMinutes = 0,
}) {
  if (isSubmitted) return 'submitted'
  const shift = Math.max(0, Math.round(Number(bufferMinutes) || 0))
  const startTime = END_OF_DAY_TIMES[profileId] || END_OF_DAY_TIMES.grade7
  const endTime = bedtime || (profileId === 'grade3' ? '21:15' : '22:30')
  const startMin = Math.min(1430, parseTimeToMinutes(startTime) + shift)
  const endMin = Math.min(1435, parseTimeToMinutes(endTime) + shift)

  if (nowMinutes < startMin) return 'before'
  if (nowMinutes >= startMin && nowMinutes < endMin) return 'forced'
  return 'expired'
}

/**
 * Net hesaplaması:
 * - 7. Sınıf (LGS): 3 yanlış 1 doğruyu götürür (D - Y/3)
 * - 3. Sınıf (İlkokul): Yanlış götürmez, net = doğru
 */
export function calculateNet(dogru, yanlis, profileId = 'grade7') {
  const d = Math.max(0, Number(dogru) || 0)
  const y = Math.max(0, Number(yanlis) || 0)
  if (profileId === 'grade3') {
    return d
  }
  const net = d - y / 3
  return Math.round(net * 100) / 100
}

/**
 * Ders bazlı konu tekrarı uyarısı:
 * - 7. Sınıf: 20 soruda 3–4 yanlışta "10 dk kısa özet",
 *             20 soruda 5+ yanlışta (%25+) "Yeni teste geçme, Doping konu tekrarı + 15 telafi sorusu"
 * - 3. Sınıf: 10 soruda 3+ yanlışta "5 dk birlikte tekrar"
 */
export function getTopicReviewWarning(subjectRow, profileId = 'grade7') {
  const cozulen = Math.max(0, Number(subjectRow?.cozulen) || 0)
  const yanlis = Math.max(0, Number(subjectRow?.yanlis) || 0)
  if (cozulen === 0 || yanlis === 0) return null

  const ratio = yanlis / cozulen

  if (profileId === 'grade3') {
    const normalizedPer10 = ratio * 10
    if (yanlis >= 3 && (cozulen <= 10 || normalizedPer10 >= 3)) {
      return {
        level: 'warning',
        message: '5 dk birlikte tekrar önerilir.',
      }
    }
    return null
  }

  // 7. Sınıf (LGS)
  const normalizedPer20 = ratio * 20
  if (ratio >= 0.25 || (cozulen >= 15 && yanlis >= 5) || normalizedPer20 >= 5) {
    return {
      level: 'critical',
      message: 'Yeni teste geçme, Doping konu tekrarı + 15 telafi sorusu!',
    }
  }

  if (normalizedPer20 >= 3 || (cozulen >= 15 && yanlis >= 3 && yanlis <= 4)) {
    return {
      level: 'warning',
      message: '10 dk kısa özet önerilir.',
    }
  }

  return null
}

/**
 * Boş gün sonu kaydı şablonu oluşturur.
 */
export function createEmptyEndOfDayEntry(profileId = 'grade7', dateKey = '') {
  const subjects = DEFAULT_SUBJECTS[profileId] || DEFAULT_SUBJECTS.grade7
  return {
    tarih: dateKey,
    ders_kayitlari: subjects.map((ders) => ({
      ders,
      cozulen: 0,
      dogru: 0,
      yanlis: 0,
      net: 0,
    })),
    denemeler: [],
    deneme: false,
    kitap_adi: '',
    kitap_sayfa: 0,
    kitap_bitti: false,
    tr_kelimeler: [{ kelime: '', anlam: '' }],
    ing_kelimeler: [{ kelime: '', anlam: '' }],
    atasozu_deyimler: [{ ifade: '', anlam: '', tur: 'deyim' }],
    verim: null,
    gun_notu: '',
    yatma_onaylari: {
      el_yuz: false,
      dis: false,
      canta_oda: false,
    },
    rota_aktarildi: false,
    rota_aktarim_at: null,
  }
}

/**
 * Tüm ders kayıtları için toplam çözülen, doğru, yanlış ve net değerlerini hesaplar.
 */
export function summarizeEndOfDaySubjects(dersKayitlari, profileId = 'grade7') {
  return (dersKayitlari || []).reduce(
    (acc, row) => {
      const cozulen = Math.max(0, Number(row.cozulen) || 0)
      const dogru = Math.max(0, Number(row.dogru) || 0)
      const yanlis = Math.max(0, Number(row.yanlis) || 0)
      const net = calculateNet(dogru, yanlis, profileId)
      return {
        toplam_cozulen: acc.toplam_cozulen + cozulen,
        toplam_dogru: acc.toplam_dogru + dogru,
        toplam_yanlis: acc.toplam_yanlis + yanlis,
        toplam_net: Math.round((acc.toplam_net + net) * 100) / 100,
      }
    },
    { toplam_cozulen: 0, toplam_dogru: 0, toplam_yanlis: 0, toplam_net: 0 }
  )
}

/**
 * Boş gönderim engeli:
 * Zorunlu gün sonu modalı tamamen boş gönderilerek kapatılamaz.
 * En az bir anlamlı veri girilmiş olmalı:
 * soru (toplam_cozulen > 0) VEYA deneme VEYA kitap sayfası (> 0) VEYA kelime/deyim.
 */
export function validateEndOfDayEntry(entry, summary = null) {
  const sum = summary || summarizeEndOfDaySubjects(entry?.ders_kayitlari || [])
  const hasQuestions = (Number(sum?.toplam_cozulen) || 0) > 0
  const hasExam = Array.isArray(entry?.denemeler) && entry.denemeler.length > 0
  const hasBookPages = (Number(entry?.kitap_sayfa) || 0) > 0
  const hasTrWord = (entry?.tr_kelimeler || []).some((w) => String(w?.kelime || '').trim().length > 0)
  const hasIngWord = (entry?.ing_kelimeler || []).some((w) => String(w?.kelime || '').trim().length > 0)
  const hasIdiom = (entry?.atasozu_deyimler || []).some((w) => String(w?.ifade || '').trim().length > 0)

  if (!hasQuestions && !hasExam && !hasBookPages && !hasTrWord && !hasIngWord && !hasIdiom) {
    return {
      ok: false,
      error: 'Boş gönderim yapılamaz! En azından soru sayısı, deneme, okunan sayfa veya kelime/deyim girmelisin.',
    }
  }

  for (const row of entry?.ders_kayitlari || []) {
    const cozulen = Math.max(0, Number(row?.cozulen) || 0)
    const dogru = Math.max(0, Number(row?.dogru) || 0)
    const yanlis = Math.max(0, Number(row?.yanlis) || 0)
    if (cozulen > 0 && dogru === 0 && yanlis === 0) {
      return {
        ok: false,
        error: `${row.ders}: ${cozulen} soru için doğru ve yanlış sayısını girmedin, kontrol eder misin?`,
      }
    }
  }

  return { ok: true, error: '' }
}

/**
 * "İlk Girilen Geçerli" Kuralı:
 * Ritim'de çocuk birden fazla Türkçe kelime, İngilizce kelime veya atasözü/deyim
 * girmiş olsa bile, Rota'nın tekil alanlarına YALNIZCA ilk dolu kayıt aktarılır.
 * Tam liste Ritim / Supabase tarafında eksiksiz saklanmaya devam eder.
 */
export function extractFirstValidRotaEntries(entry) {
  const firstTr = (entry?.tr_kelimeler || []).find(
    (item) => String(item?.kelime || '').trim().length > 0
  )
  const firstIng = (entry?.ing_kelimeler || []).find(
    (item) => String(item?.kelime || '').trim().length > 0
  )
  const firstDeyim = (entry?.atasozu_deyimler || []).find(
    (item) => String(item?.ifade || '').trim().length > 0
  )

  return {
    ...(firstTr
      ? {
          Kelime: String(firstTr.kelime).trim(),
          KelimeAnlam: String(firstTr.anlam || '').trim(),
        }
      : {}),
    ...(firstIng
      ? {
          IngilizceKelime: String(firstIng.kelime).trim(),
          IngilizceAnlam: String(firstIng.anlam || '').trim(),
        }
      : {}),
    ...(firstDeyim
      ? {
          Deyim: String(firstDeyim.ifade).trim(),
          DeyimAnlam: String(firstDeyim.anlam || '').trim(),
        }
      : {}),
  }
}

/**
 * "Oku-Birleştir-Yaz" Kuralı:
 * Rota'nın POST /rota/cetele/bugun endpoint'i tam üzerine yazdığı için,
 * önce mevcut günün kaydı okunur, Ritim alanları üzerine birleştirilir,
 * mevcut diğer tüm alanlar ASLA silinmez.
 */
export function mergeRotaDayPayload(existingPayload, entry, profileId = 'grade7') {
  const base = existingPayload && typeof existingPayload === 'object'
    ? { ...existingPayload }
    : {}

  const summary = summarizeEndOfDaySubjects(entry?.ders_kayitlari || [], profileId)
  const firstSingles = extractFirstValidRotaEntries(entry)

  const kitapSayfa = Math.max(0, Number(entry?.kitap_sayfa) || 0)
  const kitapAdi = String(entry?.kitap_adi || '').trim()

  return {
    ...base,
    // Soru özetleri
    CozulenSoru: summary.toplam_cozulen > 0 ? summary.toplam_cozulen : (base.CozulenSoru ?? 0),
    DogruSayisi: summary.toplam_cozulen > 0 ? summary.toplam_dogru : (base.DogruSayisi ?? 0),
    YanlisSayisi: summary.toplam_cozulen > 0 ? summary.toplam_yanlis : (base.YanlisSayisi ?? 0),
    NetSayisi: summary.toplam_cozulen > 0 ? summary.toplam_net : (base.NetSayisi ?? 0),
    // Kitap
    ...(kitapSayfa > 0 ? { KitapSayfa: kitapSayfa } : {}),
    ...(kitapAdi ? { KitapAdi: kitapAdi } : {}),
    // İlk girilen geçerli tekil kelime/deyim alanları (boşsa mevcut Rota değerini ezme!)
    ...firstSingles,
    // Yatma hazırlığı onayları
    ElYuzYikama: Boolean(entry?.yatma_onaylari?.el_yuz || base.ElYuzYikama),
    DisFircalama: Boolean(entry?.yatma_onaylari?.dis || base.DisFircalama),
    CantaOdaDuzeni: Boolean(entry?.yatma_onaylari?.canta_oda || base.CantaOdaDuzeni),
  }
}

export const SUBJECT_NAME_TO_ROTA_CODE = {
  'türkçe': 'turkce',
  'turkce': 'turkce',
  'matematik': 'matematik',
  'fen': 'fen',
  'fen bilimleri': 'fen',
  'fizik': 'fizik',
  'kimya': 'kimya',
  'biyoloji': 'biyoloji',
  'inkılap': 'inkilap',
  'inkilap': 'inkilap',
  'inkılap tarihi': 'inkilap',
  'hayat bilgisi': 'inkilap',
  'hayat (sosyal) bilgisi': 'inkilap',
  'sosyal bilgiler': 'inkilap',
  'tarih': 'tarih',
  'coğrafya': 'cografya',
  'cografya': 'cografya',
  'felsefe': 'felsefe',
  'din': 'din',
  'din kültürü': 'din',
  'ingilizce': 'ingilizce',
}

/**
 * Rota'nın GERÇEK `/rota/cetele/bugun` snake_case sözleşmesine göre
 * Oku-Birleştir-Yaz (existing `kayit` alanlarını koruyarak) yükü üretir.
 * İlk girilen geçerli Türkçe kelime, İngilizce kelime ve atasözü/deyim aktarılır.
 */
export function mergeRotaNativeDayPayload(existingKayit, entry) {
  const base = existingKayit && typeof existingKayit === 'object'
    ? { ...existingKayit }
    : {}

  // Ders bazlı soru/doğru/yanlış alanları
  for (const row of entry?.ders_kayitlari || []) {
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

  // Kitap alanları (boşsa mevcut Rota değerini ezme)
  const kitapAdi = String(entry?.kitap_adi || '').trim()
  const kitapSayfa = Math.max(0, Number(entry?.kitap_sayfa) || 0)
  if (kitapAdi) base.kitap_adi = kitapAdi
  if (kitapSayfa > 0) base.kitap_sayfa = kitapSayfa
  if (typeof entry?.kitap_bitti === 'boolean') base.kitap_bitti = entry.kitap_bitti || Boolean(base.kitap_bitti)
  if (entry?.deneme || (Array.isArray(entry?.denemeler) && entry.denemeler.length > 0)) base.deneme = true
  if (typeof entry?.verim === 'number' && entry.verim >= 1 && entry.verim <= 5) base.verim = entry.verim
  const gunNotu = String(entry?.gun_notu || '').trim()
  if (gunNotu) base.gun_notu = gunNotu

  // İlk girilen geçerli tekil kelime / İngilizce / atasözü-deyim
  const singles = extractFirstValidRotaEntries(entry)
  if (singles.Kelime) {
    base.kelime = singles.Kelime
    base.kelime_anlam = singles.KelimeAnlam
  }
  if (singles.IngilizceKelime) {
    base.ingilizce_kelime = singles.IngilizceKelime
    base.ingilizce_anlam = singles.IngilizceAnlam
  }
  if (singles.Deyim) {
    base.deyim = singles.Deyim
    base.deyim_anlam = singles.DeyimAnlam
  }

  return base
}
