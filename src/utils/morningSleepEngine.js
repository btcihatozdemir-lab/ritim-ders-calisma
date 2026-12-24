import { parseTimeToMinutes } from './timeEngine.js'

export const DEFAULT_BEDTIMES = {
  grade7: '22:30',
  grade3: '21:15',
}

export const DEFAULT_MORNING_ITEMS = [
  '💧 El-yüz & giyinme',
  '🍳 Kahvaltı',
  '🎒 Çanta kontrolü',
]

/**
 * Varsayılan 7 günlük esnek sabah alarmı şablonu:
 * - Pazartesi–Cuma (1..5): 08:00 (Açık)
 * - Cumartesi (6): 09:00 (Açık)
 * - Pazar (7): Kapalı
 */
export function createDefaultMorningAlarmConfig() {
  return {
    gunler: {
      1: { aktif: true, saat: '08:00' },
      2: { aktif: true, saat: '08:00' },
      3: { aktif: true, saat: '08:00' },
      4: { aktif: true, saat: '08:00' },
      5: { aktif: true, saat: '08:00' },
      6: { aktif: true, saat: '09:00' },
      7: { aktif: false, saat: '09:00' },
    },
    yarin_iptal_tarih: null,
    sabah_notu: '',
    sabah_maddeleri: [...DEFAULT_MORNING_ITEMS],
  }
}

export function getDefaultBedtime(profileId) {
  return DEFAULT_BEDTIMES[profileId] || DEFAULT_BEDTIMES.grade7
}

/**
 * Bugünün (gun_no 1..7) alarm ayarını döndürür.
 */
export function getDayAlarmSetting(config, gunNo) {
  const fallback = createDefaultMorningAlarmConfig().gunler[gunNo] || { aktif: false, saat: '08:00' }
  return config?.gunler?.[gunNo] || config?.gunler?.[String(gunNo)] || fallback
}

/**
 * Sabah alarmı çalma zamanı geldi mi?
 * - Tatil / Bayram Modu açıksa sabah alarmları OTOMATİK sessize alınır.
 * - "Yarın Sabah Alarmı İptal" tarihi bugüne eşitse sessiz kalır.
 * - Tek seferlik 5 dk erteleme (snoozeUntilMin) desteklenir.
 */
export function isMorningAlarmDue({
  config,
  gunNo,
  dateKey,
  nowHHMM,
  nowMinutes,
  tatilModu = false,
  snoozeUntilMin = null,
}) {
  if (tatilModu) return false
  if (config?.yarin_iptal_tarih && config.yarin_iptal_tarih === dateKey) return false

  if (typeof snoozeUntilMin === 'number' && nowMinutes === snoozeUntilMin) {
    return true
  }

  const dayCfg = getDayAlarmSetting(config, gunNo)
  if (!dayCfg?.aktif) return false
  return dayCfg.saat === nowHHMM
}

/**
 * Alarm sonrası 45 dakikalık baskısız sabah hazırlık penceresi (±1 kilidine tabi değildir).
 */
export function isMorningPrepWindow({ config, gunNo, nowMinutes, tatilModu = false }) {
  if (tatilModu) return false
  const dayCfg = getDayAlarmSetting(config, gunNo)
  if (!dayCfg?.aktif) return false
  const start = parseTimeToMinutes(dayCfg.saat)
  return nowMinutes >= start && nowMinutes < start + 45
}

/**
 * Simsiyah (#000000) Uyku Ekranı kontrolü:
 * Çocuğun kendi uyku saatinden (3. sınıf 21:15, 7. sınıf 22:30)
 * sabah alarm saatine kadar (gece yarısını aşan aralık dahil) true döndürür.
 */
export function isPitchBlackSleepTime({ nowMinutes, bedtime = '22:30', wakeTime = '08:00' }) {
  const bedMin = parseTimeToMinutes(bedtime)
  const wakeMin = parseTimeToMinutes(wakeTime)

  if (bedMin > wakeMin) {
    // Örn: 21:15 -> 08:00 (gece yarısını aşar)
    return nowMinutes >= bedMin || nowMinutes < wakeMin
  }
  return nowMinutes >= bedMin && nowMinutes < wakeMin
}
