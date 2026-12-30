import { QUIET_WINDOW, COMMON_RULES } from '../data/seedSchedule.js'

/**
 * "HH:MM" biçimindeki saati gece yarısından itibaren dakikaya çevirir.
 */
export function parseTimeToMinutes(timeStr) {
  if (typeof timeStr !== 'string') return 0
  const [h, m] = timeStr.split(':').map(Number)
  if (Number.isNaN(h) || Number.isNaN(m)) return 0
  return h * 60 + m
}

/**
 * Dakika değerini "HH:MM" biçimine çevirir (0..1439 aralığına sarar).
 */
export function formatMinutesToTime(totalMinutes) {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440
  const h = Math.floor(normalized / 60)
  const m = normalized % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/**
 * Saniye değerini "MM:SS" veya "SS:DD:SS" biçiminde gösterir.
 */
export function formatCountdown(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(safe / 3600)
  const m = Math.floor((safe % 3600) / 60)
  const s = safe % 60
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export const QUIET_WARNING_MIN = parseTimeToMinutes(QUIET_WINDOW.warningStart) // 1198 (19:58)
export const QUIET_START_MIN = parseTimeToMinutes(QUIET_WINDOW.start) // 1200 (20:00)
export const QUIET_END_MIN = parseTimeToMinutes(QUIET_WINDOW.end) // 1230 (20:30)
export const BUFFER_ANCHOR_MIN = parseTimeToMinutes(COMMON_RULES.bufferAnchor) // 1110 (18:30)

/**
 * "HH:MM" saatini +20 dk tampon kadar ileri kaydırır (gün sonu 23:55 ile sınırlı).
 * Yalnızca 18:30 (BUFFER_ANCHOR_MIN) ve sonrası saatler kaydırılır.
 */
export function shiftTimeStringByBuffer(timeStr, offsetMinutes = 0, maxMinutes = 1435) {
  const shift = Math.max(0, Math.round(Number(offsetMinutes) || 0))
  if (shift === 0 || typeof timeStr !== 'string') return timeStr
  const orig = parseTimeToMinutes(timeStr)
  if (orig < BUFFER_ANCHOR_MIN) return timeStr
  return formatMinutesToTime(Math.min(maxMinutes, orig + shift))
}

/**
 * Verilen dakika 20:00–20:30 Tam Sessizlik penceresi içinde mi?
 */
export function isQuietWindow(minutesNow) {
  return minutesNow >= QUIET_START_MIN && minutesNow < QUIET_END_MIN
}

/**
 * 19:58–20:00 arası nazik ön uyarı penceresi içinde mi?
 */
export function isQuietWarningWindow(minutesNow) {
  return minutesNow >= QUIET_WARNING_MIN && minutesNow < QUIET_START_MIN
}

/**
 * Yerel +20 dk Ufaklık Tamponu:
 * 18:30 (1110 dk) ve sonrası başlayan blokları +offsetMinutes kaydırır.
 * KURAL: 20:00–20:30 (1200–1230) Tam Sessizlik penceresi ASLA kaymaz / sabit kalır.
 * - Sessiz blok (isQuiet === true) her zaman 20:00–20:30 arasında sabit tutulur.
 * - 18:30..19:59 arasında başlayan normal bir blok kaydığında 20:00'ı taşmayacak şekilde 20:00'da kırpılır.
 * - Başlangıcı 20:00'a veya sonrasına itilen normal bir blok, sessiz pencereyi ihlal etmemek için 20:30'dan sonraya alınır.
 */
export function applyLittleOneBuffer(blocks, offsetMinutes = 0) {
  if (!Array.isArray(blocks)) return []
  const shift = Math.max(0, Math.round(offsetMinutes))

  return blocks
    .map((block) => {
      const origStart = parseTimeToMinutes(block.start)
      const origEnd = parseTimeToMinutes(block.end)
      const duration = Math.max(5, origEnd - origStart)

      // 20:00–20:30 Tam Sessizlik bloğu her zaman sabit
      if (block.isQuiet || (origStart >= QUIET_START_MIN && origEnd <= QUIET_END_MIN)) {
        return {
          ...block,
          originalStart: block.start,
          originalEnd: block.end,
          shifted: false,
          pinnedQuiet: true,
        }
      }

      // 18:30 öncesi başlayan bloklara dokunma
      if (shift === 0 || origStart < BUFFER_ANCHOR_MIN) {
        return {
          ...block,
          originalStart: block.start,
          originalEnd: block.end,
          shifted: false,
        }
      }

      let newStart = origStart + shift
      let newEnd = origEnd + shift

      // 20:00–20:30 sessiz penceresiyle çakışma kontrolü
      if (origEnd <= QUIET_START_MIN) {
        // Sessiz saatten önce olan blok: 20:00'ı geçemesin
        if (newStart >= QUIET_START_MIN) {
          // Tamamen 20:00 sonrasına taşarsa 20:30 sonrasına al
          newStart = QUIET_END_MIN
          newEnd = Math.min(1435, newStart + duration)
        } else if (newEnd > QUIET_START_MIN) {
          newEnd = QUIET_START_MIN
        }
      } else if (origStart >= QUIET_END_MIN) {
        // Sessiz saatten sonraki blok: doğrudan kaydır (gün sonu 23:55 ile sınırlı)
        newEnd = Math.min(1435, newEnd)
        if (newStart >= newEnd) {
          newStart = Math.max(QUIET_END_MIN, newEnd - 5)
        }
      } else if (newStart < QUIET_END_MIN && newEnd > QUIET_START_MIN) {
        // Kısmen çakışan blokları sessiz pencere dışına it
        newStart = QUIET_END_MIN
        newEnd = Math.min(1435, newStart + duration)
      }

      return {
        ...block,
        start: formatMinutesToTime(newStart),
        end: formatMinutesToTime(newEnd),
        originalStart: block.start,
        originalEnd: block.end,
        shifted: newStart !== origStart || newEnd !== origEnd,
      }
    })
    .filter((b) => parseTimeToMinutes(b.end) > parseTimeToMinutes(b.start))
    .sort((a, b) => parseTimeToMinutes(a.start) - parseTimeToMinutes(b.start))
}

/**
 * Verilen saatte (dakika + opsiyonel saniye) aktif bloğu, sıradaki bloğu,
 * kalan saniyeyi ve ilerleme yüzdesini hesaplar.
 */
export function resolveActiveBlock(blocks, nowMinutes, nowSeconds = 0) {
  const sorted = [...(blocks || [])].sort(
    (a, b) => parseTimeToMinutes(a.start) - parseTimeToMinutes(b.start)
  )
  const totalNowSec = nowMinutes * 60 + nowSeconds

  let active = null
  let next = null

  for (let i = 0; i < sorted.length; i++) {
    const b = sorted[i]
    const startSec = parseTimeToMinutes(b.start) * 60
    const endSec = parseTimeToMinutes(b.end) * 60

    if (totalNowSec >= startSec && totalNowSec < endSec) {
      active = b
      next = sorted[i + 1] || null
      break
    }

    if (totalNowSec < startSec) {
      next = b
      break
    }
  }

  if (active) {
    const startSec = parseTimeToMinutes(active.start) * 60
    const endSec = parseTimeToMinutes(active.end) * 60
    const durationSec = Math.max(1, endSec - startSec)
    const elapsedSec = Math.max(0, totalNowSec - startSec)
    const remainingSec = Math.max(0, endSec - totalNowSec)
    return {
      active,
      next,
      remainingSeconds: remainingSec,
      durationSeconds: durationSec,
      progress: Math.min(1, Math.max(0, elapsedSec / durationSec)),
      mode: active.isQuiet || isQuietWindow(nowMinutes) ? 'quiet' : 'active',
    }
  }

  if (next) {
    const nextStartSec = parseTimeToMinutes(next.start) * 60
    const remainingSec = Math.max(0, nextStartSec - totalNowSec)
    return {
      active: null,
      next,
      remainingSeconds: remainingSec,
      durationSeconds: Math.max(60, remainingSec),
      progress: 0,
      mode: isQuietWindow(nowMinutes) ? 'quiet' : 'upcoming',
    }
  }

  return {
    active: null,
    next: null,
    remainingSeconds: 0,
    durationSeconds: 1,
    progress: 1,
    mode: isQuietWindow(nowMinutes) ? 'quiet' : 'done',
  }
}

/**
 * Tarih anahtarı ("YYYY-MM-DD") üretir.
 */
export function getDateKey(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * Verilen tarihin içinde bulunduğu haftanın Pazartesi tarihini ("YYYY-MM-DD") döndürür.
 * Her Pazartesi 00:00'da yeni hafta başlar.
 */
export function getWeekStartKey(date = new Date()) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const day = d.getDay() // 0=Pazar, 1=Pazartesi..6=Cumartesi
  const diffToMonday = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diffToMonday)
  return getDateKey(d)
}

/**
 * Simülasyon ayarı açıksa sahte Date döndürür, yoksa gerçek zamanı.
 */
export function getEffectiveNow(simulation) {
  const real = new Date()
  if (!simulation?.enabled) return real

  const result = new Date(real)
  const targetDay = typeof simulation.dayIndex === 'number' ? simulation.dayIndex : real.getDay()
  const diffDays = targetDay - real.getDay()
  result.setDate(real.getDate() + diffDays)

  const [h, m] = (simulation.time || '19:55').split(':').map(Number)
  result.setHours(Number.isNaN(h) ? 19 : h, Number.isNaN(m) ? 55 : m, real.getSeconds(), 0)
  return result
}
