/**
 * Hafta içi okul ders programları (Yarına Hazırlık / Çanta Toplama kartı için).
 * Gün numaraları JS Date.getDay() standardındadır:
 * 1 = Pazartesi, 2 = Salı, 3 = Çarşamba, 4 = Perşembe, 5 = Cuma
 *
 * 7-A: 35 saat (hafta içi günde 7 ders, 09:00–15:25)
 * 3-A: 30 saat (hafta içi günde 6 ders)
 */
export const SCHOOL_TIMETABLE = {
  grade7: {
    // Pazartesi
    1: [
      'Matematik',
      'Matematik',
      'Beden Eğitimi',
      'Beden Eğitimi',
      'Fen Bilimleri',
      'Fen Bilimleri',
      'Sosyal Bilgiler',
    ],
    // Salı
    2: [
      'Sosyal Bilgiler',
      'Sosyal Bilgiler',
      'Din Kültürü ve Ahlak Bilgisi',
      'Din Kültürü ve Ahlak Bilgisi',
      'Matematik',
      'Seçmeli Spor ve Fiziki Etkinlikler',
      'Seçmeli Spor ve Fiziki Etkinlikler',
    ],
    // Çarşamba
    3: [
      'Fen Bilimleri',
      'Fen Bilimleri',
      'Matematik',
      'Matematik',
      'Görsel Sanatlar',
      'Türkçe',
      'Türkçe',
    ],
    // Perşembe
    4: [
      'Teknoloji ve Tasarım',
      'Teknoloji ve Tasarım',
      'Türkçe',
      'Seçmeli Temel Dini Bilgiler',
      'Seçmeli Temel Dini Bilgiler',
      'İngilizce',
      'İngilizce',
    ],
    // Cuma
    5: [
      'İngilizce',
      'İngilizce',
      'Rehberlik ve Yönlendirme',
      'Müzik',
      'Seçmeli Düşünme Eğitimi',
      'Türkçe',
      'Türkçe',
    ],
  },
  grade3: {
    // Pazartesi
    1: [
      'Serbest Etkinlikler',
      'Müzik',
      'Hayat Bilgisi',
      'Hayat Bilgisi',
      'Matematik',
      'Matematik',
    ],
    // Salı
    2: [
      'Görsel Sanatlar',
      'Hayat Bilgisi',
      'Türkçe',
      'Türkçe',
      'Beden Eğitimi ve Oyun',
      'Beden Eğitimi ve Oyun',
    ],
    // Çarşamba
    3: [
      'Fen Bilimleri',
      'Fen Bilimleri',
      'Türkçe',
      'Türkçe',
      'İngilizce',
      'İngilizce',
    ],
    // Perşembe
    4: [
      'Beden Eğitimi ve Oyun',
      'Fen Bilimleri',
      'Türkçe',
      'Türkçe',
      'Matematik',
      'Matematik',
    ],
    // Cuma
    5: [
      'Serbest Etkinlikler',
      'Matematik',
      'Türkçe',
      'Türkçe',
      'Beden Eğitimi ve Oyun',
      'Beden Eğitimi ve Oyun',
    ],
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
