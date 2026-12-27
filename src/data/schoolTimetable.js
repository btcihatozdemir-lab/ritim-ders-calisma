/**
 * Hafta içi okul ders programları (Yarına Hazırlık / Çanta Toplama kartı için).
 * Gün numaraları JS Date.getDay() standardındadır:
 * 1 = Pazartesi, 2 = Salı, 3 = Çarşamba, 4 = Perşembe, 5 = Cuma
 *
 * Ders programları gönderildiğinde aşağıdaki listeler doğrudan doldurulacaktır.
 */
export const SCHOOL_TIMETABLE = {
  grade7: {
    1: [], // Pazartesi
    2: [], // Salı
    3: [], // Çarşamba
    4: [], // Perşembe
    5: [], // Cuma
  },
  grade3: {
    1: [], // Pazartesi
    2: [], // Salı
    3: [], // Çarşamba
    4: [], // Perşembe
    5: [], // Cuma
  },
}

const DAY_NAMES_TR = {
  0: 'Pazar',
  1: 'Pazartesi',
  2: 'Salı',
  3: 'Çarşamba',
  4: 'Perşembe',
  5: 'Cuma',
  6: 'Cumartesi',
}

/**
 * Bir sonraki OKUL gününün ders programını döndürür.
 * - Cuma, Cumartesi veya Pazar günü bakıldığında -> Pazartesi!
 * - Pazartesi -> Salı, Salı -> Çarşamba, vb.
 */
export function getTomorrowSchoolDay(profileId, jsDay = new Date().getDay()) {
  const targetDay = jsDay >= 5 || jsDay === 0 ? 1 : jsDay + 1
  const lessons = SCHOOL_TIMETABLE[profileId]?.[targetDay] || []
  const label = jsDay >= 5 || jsDay === 0
    ? `${DAY_NAMES_TR[targetDay]} (Haftaya Hazırlık)`
    : `${DAY_NAMES_TR[targetDay]} (Yarın)`

  return {
    dayIndex: targetDay,
    dayName: DAY_NAMES_TR[targetDay],
    label,
    lessons,
  }
}
