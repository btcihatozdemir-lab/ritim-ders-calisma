import { DEFAULT_SUBJECTS, calculateNet, createEmptyEndOfDayEntry } from './endOfDayLogic.js'

/**
 * Tek bir soru satırını doğrular (sayısal, negatif yok, doğru + yanlış <= soru).
 */
export function validateSlotQuestionRow(row) {
  const ders = String(row?.ders || '').trim()
  if (!ders) return { ok: false, error: 'Lütfen ders seçin.' }

  const cozulen = Math.floor(Number(row.cozulen))
  const dogru = Math.floor(Number(row.dogru))
  const yanlis = Math.floor(Number(row.yanlis))

  if (!Number.isFinite(cozulen) || !Number.isFinite(dogru) || !Number.isFinite(yanlis)) {
    return { ok: false, error: 'Tüm değerler sayısal olmalıdır.' }
  }
  if (cozulen < 0 || dogru < 0 || yanlis < 0) {
    return { ok: false, error: 'Soru, doğru ve yanlış sayıları negatif olamaz.' }
  }
  if (cozulen === 0) {
    return { ok: false, error: `${ders} için soru sayısı 0'dan büyük olmalıdır.` }
  }
  if (dogru === 0 && yanlis === 0) {
    return { ok: false, error: `${ders}: ${cozulen} soru için doğru ve yanlış sayısını girmedin, kontrol eder misin?` }
  }
  if (dogru + yanlis > cozulen) {
    return { ok: false, error: `${ders}: Doğru + yanlış (${dogru + yanlis}), soru sayısını (${cozulen}) geçemez.` }
  }
  return { ok: true, error: '', bos: cozulen - dogru - yanlis }
}

/**
 * Bir zaman dilimindeki çoklu ders satırlarında aynı dersin tekrar edilmesini engeller.
 */
export function validateSlotQuestionRows(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return { ok: false, error: 'En az 1 ders satırı ekleyin.' }
  }
  const seen = new Set()
  for (const row of rows) {
    const check = validateSlotQuestionRow(row)
    if (!check.ok) return check
    const key = String(row.ders).trim().toLocaleLowerCase('tr-TR')
    if (seen.has(key)) {
      return { ok: false, error: `"${row.ders}" aynı zaman diliminde birden fazla kez girilemez.` }
    }
    seen.add(key)
  }
  return { ok: true, error: '' }
}

/**
 * Boş bir gün içi ROTA taslağı oluşturur.
 * slotLogs: { [blockId]: { rows: [{ ders, cozulen, dogru, yanlis }], savedAt } }
 */
export function createEmptyDailyRotaDraft() {
  return {
    slotLogs: {},
    kitap_adi: '',
    kitap_sayfa: 0,
    kitap_bitti: false,
    tr_kelimeler: [],
    ing_kelimeler: [],
    atasozu_deyimler: [],
  }
}

/**
 * Gün içindeki farklı zaman dilimlerinde girilmiş tüm ders satırlarını
 * TOPLAYARAK ROTA gün sonu özetine (EndOfDayEntry) dönüştürür.
 */
export function buildEndOfDayEntryFromDraft(draft, profileId = 'grade7', dateKey = '') {
  const base = createEmptyEndOfDayEntry(profileId, dateKey)
  if (!draft || typeof draft !== 'object') return base

  const bySubject = new Map()
  for (const subj of DEFAULT_SUBJECTS[profileId] || DEFAULT_SUBJECTS.grade7) {
    bySubject.set(subj, { ders: subj, cozulen: 0, dogru: 0, yanlis: 0, net: 0 })
  }

  // Farklı zaman dilimlerindeki aynı dersleri TOPLA
  for (const slot of Object.values(draft.slotLogs || {})) {
    for (const row of slot?.rows || []) {
      const ders = String(row?.ders || '').trim()
      if (!ders) continue
      if (!bySubject.has(ders)) {
        bySubject.set(ders, { ders, cozulen: 0, dogru: 0, yanlis: 0, net: 0 })
      }
      const agg = bySubject.get(ders)
      agg.cozulen += Math.max(0, Math.floor(Number(row.cozulen) || 0))
      agg.dogru += Math.max(0, Math.floor(Number(row.dogru) || 0))
      agg.yanlis += Math.max(0, Math.floor(Number(row.yanlis) || 0))
      agg.net = calculateNet(agg.dogru, agg.yanlis, profileId)
    }
  }

  const trList = (draft.tr_kelimeler || []).filter((w) => String(w?.kelime || '').trim())
  const ingList = (draft.ing_kelimeler || []).filter((w) => String(w?.kelime || '').trim())
  const deyimList = (draft.atasozu_deyimler || []).filter((w) => String(w?.ifade || '').trim())

  return {
    ...base,
    ders_kayitlari: Array.from(bySubject.values()),
    kitap_adi: String(draft.kitap_adi || '').trim(),
    kitap_sayfa: Math.max(0, Math.floor(Number(draft.kitap_sayfa) || 0)),
    kitap_bitti: Boolean(draft.kitap_bitti),
    tr_kelimeler: trList.length > 0 ? trList.map((w) => ({ ...w })) : base.tr_kelimeler,
    ing_kelimeler: ingList.length > 0 ? ingList.map((w) => ({ ...w })) : base.ing_kelimeler,
    atasozu_deyimler: deyimList.length > 0 ? deyimList.map((w) => ({ ...w })) : base.atasozu_deyimler,
  }
}

/**
 * Gün içi taslakta toplam soru sayısını hızlıca döndürür.
 */
export function getDraftTotalQuestions(draft) {
  let total = 0
  for (const slot of Object.values(draft?.slotLogs || {})) {
    for (const row of slot?.rows || []) {
      total += Math.max(0, Math.floor(Number(row.cozulen) || 0))
    }
  }
  return total
}

/**
 * Yalnızca 0-9 rakamlarını bırakır; harf, boşluk, nokta, e, +, - gibi karakterleri temizler.
 */
export function sanitizeDigits(value) {
  return String(value ?? '').replace(/\D+/g, '')
}

/**
 * Düzenlenebilir sayısal metin alanı için rakamları temizler ve baştaki gereksiz sıfırları kaldırır.
 * Boş string ("") ve tek sıfır ("0") korunur; böylece Backspace ile alan temizlenebilir ve 0 üstüne yazınca "05" oluşmaz.
 */
export function normalizeDigitInput(value) {
  const digits = sanitizeDigits(value)
  if (digits === '') return ''
  return digits.replace(/^0+(?=\d)/, '')
}

/**
 * Sayısal input için klavyeden rakam dışı karakter girişini engeller.
 * Backspace, Delete, Tab, Enter, Escape, ok tuşları, IME ve Ctrl/Cmd kısayollarına izin verir.
 */
export function blockNonDigitKeydown(event) {
  if (!event || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return
  const key = event.key
  if (!key || key.length > 1) return
  if (!/^\d$/.test(key)) {
    event.preventDefault()
  }
}
