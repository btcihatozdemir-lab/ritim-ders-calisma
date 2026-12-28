/**
 * Ritim — Varsayılan Aile Programı Şablonu (Seed Data)
 * Gün indeksleri: 1=Pazartesi, 2=Salı, 3=Çarşamba, 4=Perşembe, 5=Cuma, 6=Cumartesi, 0=Pazar
 */

export const QUIET_WINDOW = {
  warningStart: '19:58',
  start: '20:00',
  end: '20:30',
  title: 'Tam Sessizlik',
  subtitle: 'Küçük kardeş uyku saati — ekran loş modda, tüm sesler kapalı.',
}

export const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]

export const DAY_NAMES = {
  1: 'Pazartesi',
  2: 'Salı',
  3: 'Çarşamba',
  4: 'Perşembe',
  5: 'Cuma',
  6: 'Cumartesi',
  0: 'Pazar',
}

export const DAY_SHORT_NAMES = {
  1: 'Pzt',
  2: 'Sal',
  3: 'Çar',
  4: 'Per',
  5: 'Cum',
  6: 'Cmt',
  0: 'Paz',
}

export const COMMON_RULES = {
  dinnerDefault: '18:30',
  dinnerTuesday: '19:00',
  quietStart: '20:00',
  quietEnd: '20:30',
  noScreenDays: [1, 2, 3, 4], // Pzt-Per sıfır eğlence ekranı
  bufferMinutes: 20,
  bufferAnchor: '18:30',
}

export const BEDTIME_CHECK_TEXT = 'Oda temizliği yapıldı mı, odası toplu mu?'

export function buildBedtimeDetail(sleepTime, extra = '') {
  const suffix = extra ? ` ${extra}` : ''
  return `${BEDTIME_CHECK_TEXT} El-yüz, diş fırçalama, çanta kontrolü ve ${sleepTime} uyku.${suffix} (Yalnızca ebeveyn onaylar.)`
}

/**
 * 7. Sınıf LGS Kokpiti (Oğlum)
 */
const GRADE_7_SCHEDULE = {
  // Pazartesi (En az 100 soru)
  1: {
    minQuestions: 100,
    note: 'Haftaya güçlü başlangıç • Sıfır eğlence ekranı',
    blocks: [
      { id: 'g7-1-1', start: '16:30', end: '17:00', title: 'Okul Ödevleri', category: 'homework', targetQuestions: 0, xp: 20, detail: 'Günlük okul ödevlerini tamamla.' },
      { id: 'g7-1-2', start: '17:00', end: '18:20', title: '60 Soru (Ana Blok)', category: 'questions', targetQuestions: 60, xp: 60, detail: '40 dk odak + 10 dk mola ritmiyle 60 soru çöz.' },
      { id: 'g7-1-3', start: '18:30', end: '19:15', title: 'Akşam Yemeği', category: 'meal', targetQuestions: 0, xp: 10, fixedDinner: true, detail: 'Ailece akşam yemeği.' },
      { id: 'g7-1-4', start: '19:15', end: '20:00', title: '40 Soru (Tamamlama)', category: 'questions', targetQuestions: 40, xp: 45, detail: 'Günlük 100 soru hedefini tamamla.' },
      { id: 'g7-1-5', start: '20:00', end: '20:30', title: 'Sessiz Bireysel Çalışma', category: 'quiet', isQuiet: true, targetQuestions: 0, xp: 25, detail: 'Tam sessizlik: yanlış analizi, konu tekrarı veya not çıkarma.' },
      { id: 'g7-1-6', start: '21:15', end: '22:05', title: 'Kitap + Kelime + Atasözü', category: 'reading', targetQuestions: 0, xp: 35, detail: '30 syf kitap, 5 İng + 3 Tr kelime, 1 atasözü + 1 deyim.' },
      { id: 'g7-1-7', start: '22:05', end: '22:20', title: 'Gün Sonu ROTA', category: 'rota', targetQuestions: 0, xp: 20, detail: 'Günlük hedef kontrolü, çanta ve yarının planı.' },
      { id: 'g7-1-8', start: '22:20', end: '22:30', title: 'Yatma Hazırlığı & Uyku', category: 'sleep', targetQuestions: 0, xp: 10, detail: buildBedtimeDetail('22:30', 'Ekranlar dışarıda.') },
    ],
  },
  // Salı (En az 60 soru)
  2: {
    minQuestions: 60,
    note: 'Dershane günü • Yemek 19:00 • Sıfır eğlence ekranı',
    blocks: [
      { id: 'g7-2-1', start: '16:00', end: '17:00', title: 'Atıştırmalık + Ödev', category: 'homework', targetQuestions: 0, xp: 20, detail: 'Dershane öncesi enerji ve hızlı ödev.' },
      { id: 'g7-2-2', start: '17:00', end: '19:00', title: 'Dershane', category: 'course', targetQuestions: 0, xp: 40, detail: 'Dershane programı (17:00–19:00).' },
      { id: 'g7-2-3', start: '19:00', end: '19:45', title: 'Akşam Yemeği', category: 'meal', targetQuestions: 0, xp: 10, fixedDinner: true, detail: 'Salı günü akşam yemeği 19:00.' },
      { id: 'g7-2-4', start: '19:45', end: '20:00', title: '60 Soru (Başlangıç)', category: 'questions', targetQuestions: 15, xp: 20, detail: 'Sessiz saat öncesi ilk ısınma soruları.' },
      { id: 'g7-2-5', start: '20:00', end: '20:30', title: 'Sessiz Devam (60 Soru)', category: 'quiet', isQuiet: true, targetQuestions: 25, xp: 30, detail: 'Tam sessizlik penceresinde soru çözümüne sessiz devam.' },
      { id: 'g7-2-6', start: '20:30', end: '21:00', title: '60 Soru (Kapanış)', category: 'questions', targetQuestions: 20, xp: 30, detail: 'Günlük 60 soru alt sınırını tamamla ve kontrol et.' },
      { id: 'g7-2-7', start: '21:15', end: '22:05', title: 'Kitap + Kelime + Atasözü', category: 'reading', targetQuestions: 0, xp: 35, detail: '30 syf kitap, 5 İng + 3 Tr kelime, 1 atasözü + 1 deyim.' },
      { id: 'g7-2-8', start: '22:05', end: '22:20', title: 'Gün Sonu ROTA', category: 'rota', targetQuestions: 0, xp: 20, detail: 'Gün sonu değerlendirme ve 22:30 uyku hazırlığı.' },
      { id: 'g7-2-9', start: '22:20', end: '22:30', title: 'Yatma Hazırlığı & Uyku', category: 'sleep', targetQuestions: 0, xp: 10, detail: buildBedtimeDetail('22:30', 'Ekranlar dışarıda.') },
    ],
  },
  // Çarşamba (En az 70 soru)
  3: {
    minQuestions: 70,
    note: 'Dershane günü • Sıfır eğlence ekranı',
    blocks: [
      { id: 'g7-3-1', start: '16:00', end: '18:00', title: 'Dershane', category: 'course', targetQuestions: 0, xp: 40, detail: 'Dershane programı (16:00–18:00).' },
      { id: 'g7-3-2', start: '18:30', end: '19:15', title: 'Akşam Yemeği', category: 'meal', targetQuestions: 0, xp: 10, fixedDinner: true, detail: 'Ailece akşam yemeği.' },
      { id: 'g7-3-3', start: '19:15', end: '19:40', title: 'Okul Ödevleri', category: 'homework', targetQuestions: 0, xp: 20, detail: 'Günlük ödevler ve dershane not kontrolü.' },
      { id: 'g7-3-4', start: '19:40', end: '20:00', title: '70 Soru (Başlangıç)', category: 'questions', targetQuestions: 20, xp: 25, detail: 'Soru çözümüne odaklan.' },
      { id: 'g7-3-5', start: '20:00', end: '20:30', title: 'Tam Sessizlik • Soru Devam', category: 'quiet', isQuiet: true, targetQuestions: 25, xp: 30, detail: 'Sessiz pencere içinde verimli soru çözümü.' },
      { id: 'g7-3-6', start: '20:30', end: '21:00', title: '70 Soru (Tamamlama)', category: 'questions', targetQuestions: 25, xp: 30, detail: 'Kalan soruları bitir ve yanlışları işaretle.' },
      { id: 'g7-3-7', start: '21:15', end: '22:05', title: 'Kitap + Kelime + Atasözü', category: 'reading', targetQuestions: 0, xp: 35, detail: '30 syf kitap, 5 İng + 3 Tr kelime, 1 atasözü + 1 deyim.' },
      { id: 'g7-3-8', start: '22:05', end: '22:20', title: 'Gün Sonu ROTA', category: 'rota', targetQuestions: 0, xp: 20, detail: 'Gün sonu değerlendirme ve 22:30 uyku.' },
      { id: 'g7-3-9', start: '22:20', end: '22:30', title: 'Yatma Hazırlığı & Uyku', category: 'sleep', targetQuestions: 0, xp: 10, detail: buildBedtimeDetail('22:30', 'Ekranlar dışarıda.') },
    ],
  },
  // Perşembe (En az 100 soru)
  4: {
    minQuestions: 100,
    note: '100 soru + 15 dk Yazı/Not • Sıfır eğlence ekranı',
    blocks: [
      { id: 'g7-4-1', start: '16:30', end: '17:00', title: 'Okul Ödevleri', category: 'homework', targetQuestions: 0, xp: 20, detail: 'Günlük okul ödevleri.' },
      { id: 'g7-4-2', start: '17:00', end: '18:20', title: '60 Soru (Ana Blok)', category: 'questions', targetQuestions: 60, xp: 60, detail: '40 dk odak + 10 dk mola ritmiyle 60 soru.' },
      { id: 'g7-4-3', start: '18:30', end: '19:15', title: 'Akşam Yemeği', category: 'meal', targetQuestions: 0, xp: 10, fixedDinner: true, detail: 'Ailece akşam yemeği.' },
      { id: 'g7-4-4', start: '19:15', end: '20:00', title: '40 Soru (Tamamlama)', category: 'questions', targetQuestions: 40, xp: 45, detail: 'Günlük 100 soru hedefine ulaş.' },
      { id: 'g7-4-5', start: '20:00', end: '20:30', title: '15 dk Yazı/Not + Sessiz', category: 'quiet', isQuiet: true, targetQuestions: 0, xp: 25, detail: 'Tam sessizlik: 15 dk özet/not çıkarma + sessiz bireysel.' },
      { id: 'g7-4-6', start: '21:15', end: '22:05', title: 'Kitap + Kelime + Atasözü', category: 'reading', targetQuestions: 0, xp: 35, detail: '30 syf kitap, 5 İng + 3 Tr kelime, 1 atasözü + 1 deyim.' },
      { id: 'g7-4-7', start: '22:05', end: '22:20', title: 'Gün Sonu ROTA', category: 'rota', targetQuestions: 0, xp: 20, detail: 'Gün sonu değerlendirme ve 22:30 uyku.' },
      { id: 'g7-4-8', start: '22:20', end: '22:30', title: 'Yatma Hazırlığı & Uyku', category: 'sleep', targetQuestions: 0, xp: 10, detail: buildBedtimeDetail('22:30', 'Ekranlar dışarıda.') },
    ],
  },
  // Cuma (En az 60 soru)
  5: {
    minQuestions: 60,
    note: '20:30 sonrası Kodlama/PS/Aile serbest zamanı',
    blocks: [
      { id: 'g7-5-1', start: '16:00', end: '18:00', title: 'Dershane / Program', category: 'course', targetQuestions: 0, xp: 40, detail: 'Cuma dershane veya okul sonrası program.' },
      { id: 'g7-5-2', start: '18:30', end: '19:15', title: 'Akşam Yemeği', category: 'meal', targetQuestions: 0, xp: 10, fixedDinner: true, detail: 'Ailece akşam yemeği.' },
      { id: 'g7-5-3', start: '19:15', end: '20:00', title: 'Ödev + 60 Soru (Başlangıç)', category: 'questions', targetQuestions: 35, xp: 35, detail: 'Ödevleri bitir ve soruların ilk bölümünü çöz.' },
      { id: 'g7-5-4', start: '20:00', end: '20:30', title: 'Tam Sessizlik • Kalan Sorular', category: 'quiet', isQuiet: true, targetQuestions: 25, xp: 30, detail: 'Sessiz saat içinde 60 soruyu tamamla.' },
      { id: 'g7-5-5', start: '20:30', end: '21:15', title: 'Kodlama / PS / Aile', category: 'reward', targetQuestions: 0, xp: 10, detail: 'Hafta içi emeğinin ödülü: serbest zaman!' },
      { id: 'g7-5-6', start: '21:15', end: '22:05', title: 'Kitap + Kelime + Atasözü', category: 'reading', targetQuestions: 0, xp: 35, detail: '30 syf kitap, 5 İng + 3 Tr kelime, 1 atasözü + 1 deyim.' },
      { id: 'g7-5-7', start: '22:05', end: '22:20', title: 'Gün Sonu ROTA', category: 'rota', targetQuestions: 0, xp: 20, detail: 'Hafta içi özeti ve 22:30 uyku.' },
      { id: 'g7-5-8', start: '22:20', end: '22:30', title: 'Yatma Hazırlığı & Uyku', category: 'sleep', targetQuestions: 0, xp: 10, detail: buildBedtimeDetail('22:30', 'Ekranlar dışarıda.') },
    ],
  },
  // Cumartesi (En az 110 soru)
  6: {
    minQuestions: 110,
    note: 'Yoğun tekrar günü • 16:30–20:00 serbest',
    blocks: [
      { id: 'g7-6-1', start: '10:00', end: '13:00', title: 'Dershane', category: 'course', targetQuestions: 0, xp: 50, detail: 'Cumartesi sabah dershane programı.' },
      { id: 'g7-6-2', start: '14:30', end: '16:30', title: 'Ödev + 110 Soru', category: 'questions', targetQuestions: 110, xp: 90, detail: '40 dk odak + 10 dk mola ritmiyle 110 soru ve ödevler.' },
      { id: 'g7-6-3', start: '16:30', end: '18:30', title: 'Kodlama / PS / Sosyal', category: 'reward', targetQuestions: 0, xp: 10, detail: 'Hafta sonu dinlenme ve hobi zamanı.' },
      { id: 'g7-6-4', start: '18:30', end: '19:15', title: 'Akşam Yemeği', category: 'meal', targetQuestions: 0, xp: 10, fixedDinner: true, detail: 'Ailece akşam yemeği.' },
      { id: 'g7-6-5', start: '19:15', end: '20:00', title: 'Kodlama / PS / Aile', category: 'reward', targetQuestions: 0, xp: 10, detail: 'Sessiz saat öncesi serbest zaman.' },
      { id: 'g7-6-6', start: '20:00', end: '20:30', title: 'Tam Sessizlik', category: 'quiet', isQuiet: true, targetQuestions: 0, xp: 20, detail: 'Küçük kardeş uyku saati: sessiz dinlenme veya kitap.' },
      { id: 'g7-6-7', start: '21:15', end: '22:05', title: 'Kitap + Kelime + Atasözü', category: 'reading', targetQuestions: 0, xp: 35, detail: '30 syf kitap, 5 İng + 3 Tr kelime, 1 atasözü + 1 deyim.' },
      { id: 'g7-6-8', start: '22:05', end: '22:20', title: 'Gün Sonu ROTA', category: 'rota', targetQuestions: 0, xp: 20, detail: 'Pazar denemesine hazırlık.' },
      { id: 'g7-6-9', start: '22:20', end: '22:30', title: 'Yatma Hazırlığı & Uyku', category: 'sleep', targetQuestions: 0, xp: 10, detail: buildBedtimeDetail('22:30', 'Ekranlar dışarıda.') },
    ],
  },
  // Pazar (En az 120 soru)
  0: {
    minQuestions: 120,
    note: 'LGS Denemesi günü • Haftalık toplam hedef: 620 soru',
    blocks: [
      { id: 'g7-0-1', start: '10:30', end: '12:30', title: '90 Soruluk LGS Denemesi + Analiz', category: 'exam', targetQuestions: 90, xp: 110, detail: 'Tam sınav sessizliğinde 90 soru deneme + yanlış analizi.' },
      { id: 'g7-0-2', start: '13:30', end: '18:30', title: 'Aile / Sosyal / PS', category: 'reward', targetQuestions: 0, xp: 10, detail: 'Pazar günü aile ve dinlenme vakti.' },
      { id: 'g7-0-3', start: '18:30', end: '19:30', title: 'Akşam Yemeği & Toparlanma', category: 'meal', targetQuestions: 0, xp: 10, fixedDinner: true, detail: 'Ailece akşam yemeği.' },
      { id: 'g7-0-4', start: '19:30', end: '20:00', title: '30 Soru + Çanta Hazırlığı', category: 'questions', targetQuestions: 30, xp: 35, detail: 'Haftanın son 30 sorusu ve pazartesi çantası.' },
      { id: 'g7-0-5', start: '20:00', end: '20:30', title: 'Tam Sessizlik • Çanta Kontrol', category: 'quiet', isQuiet: true, targetQuestions: 0, xp: 20, detail: 'Sessiz pencere: eksik kontrolü ve sakin hazırlık.' },
      { id: 'g7-0-6', start: '21:15', end: '22:05', title: 'Kitap + Kelime + Atasözü', category: 'reading', targetQuestions: 0, xp: 35, detail: '30 syf kitap, 5 İng + 3 Tr kelime, 1 atasözü + 1 deyim.' },
      { id: 'g7-0-7', start: '22:05', end: '22:20', title: 'Gün Sonu ROTA', category: 'rota', targetQuestions: 0, xp: 20, detail: 'Haftalık soru sayısını kapat (620+ soru)!' },
      { id: 'g7-0-8', start: '22:20', end: '22:30', title: 'Yatma Hazırlığı & Uyku', category: 'sleep', targetQuestions: 0, xp: 10, detail: buildBedtimeDetail('22:30', 'Ekranlar dışarıda.') },
    ],
  },
}

/**
 * 3. Sınıf Yıldız & Odak Ekranı (Kızım)
 */
const GRADE_3_SCHEDULE = {
  // Pazartesi (Judo günü, en az 15 soru)
  1: {
    minQuestions: 15,
    note: 'Judo günü • Sıfır eğlence ekranı',
    blocks: [
      { id: 'g3-1-1', start: '16:00', end: '18:00', title: 'Judo', category: 'sport', targetQuestions: 0, stars: 2, detail: 'Harika enerji! Judo antrenmanı.' },
      { id: 'g3-1-2', start: '18:30', end: '19:15', title: 'Akşam Yemeği', category: 'meal', targetQuestions: 0, stars: 1, fixedDinner: true, detail: 'Ailece akşam yemeği.' },
      { id: 'g3-1-3', start: '19:15', end: '20:00', title: 'Ödev + 15 Soru + 15 Syf Kitap', category: 'questions', targetQuestions: 15, stars: 3, detail: '20 dk odak + hareketli mola! 5 sesli + 10 sessiz sayfa kitap.' },
      { id: 'g3-1-4', start: '20:00', end: '20:30', title: 'Tam Sessizlik • Defter', category: 'quiet', isQuiet: true, targetQuestions: 0, stars: 2, detail: 'Kelime/deyim defteri (3 İng + 2 Tr, 1 atasözü/deyim) + sessiz etkinlik.' },
      { id: 'g3-1-5', start: '20:30', end: '20:45', title: 'Gün Sonu ROTA', category: 'rota', targetQuestions: 0, stars: 2, detail: 'Yıldızlarını say ve yarının çantasını hazırla.' },
      { id: 'g3-1-6', start: '20:45', end: '21:15', title: 'Oda / Diş / El-Yüz → Uyku', category: 'sleep', targetQuestions: 0, stars: 1, detail: buildBedtimeDetail('21:15') },
    ],
  },
  // Salı (En az 30 soru)
  2: {
    minQuestions: 30,
    note: 'Yemek 19:00 • Sıfır eğlence ekranı',
    blocks: [
      { id: 'g3-2-1', start: '16:30', end: '17:00', title: 'Okul Ödevleri', category: 'homework', targetQuestions: 0, stars: 2, detail: 'Ödevlerini özenle tamamla.' },
      { id: 'g3-2-2', start: '17:00', end: '17:40', title: '30 Soru', category: 'questions', targetQuestions: 30, stars: 3, detail: '20 dk odak + 5-10 dk hareketli mola ile 30 soru!' },
      { id: 'g3-2-3', start: '19:00', end: '19:45', title: 'Akşam Yemeği', category: 'meal', targetQuestions: 0, stars: 1, fixedDinner: true, detail: 'Salı günü yemek saati 19:00.' },
      { id: 'g3-2-4', start: '19:45', end: '20:00', title: '15 Syf Kitap', category: 'reading', targetQuestions: 0, stars: 2, detail: '5 sayfa sesli + 10 sayfa sessiz okuma.' },
      { id: 'g3-2-5', start: '20:00', end: '20:30', title: 'Tam Sessizlik • Defter', category: 'quiet', isQuiet: true, targetQuestions: 0, stars: 2, detail: 'Kelime/deyim defteri + sessiz etkinlik.' },
      { id: 'g3-2-6', start: '20:30', end: '20:45', title: 'Gün Sonu ROTA', category: 'rota', targetQuestions: 0, stars: 2, detail: 'Bugünkü yıldızlarını kutla.' },
      { id: 'g3-2-7', start: '20:45', end: '21:15', title: 'Oda / Diş / El-Yüz → Uyku', category: 'sleep', targetQuestions: 0, stars: 1, detail: buildBedtimeDetail('21:15') },
    ],
  },
  // Çarşamba (Judo günü, en az 15 soru)
  3: {
    minQuestions: 15,
    note: 'Judo günü • Sıfır eğlence ekranı',
    blocks: [
      { id: 'g3-3-1', start: '16:00', end: '18:00', title: 'Judo', category: 'sport', targetQuestions: 0, stars: 2, detail: 'Judo antrenmanı.' },
      { id: 'g3-3-2', start: '18:30', end: '19:15', title: 'Akşam Yemeği', category: 'meal', targetQuestions: 0, stars: 1, fixedDinner: true, detail: 'Ailece akşam yemeği.' },
      { id: 'g3-3-3', start: '19:15', end: '20:00', title: 'Ödev + 15 Soru + 15 Syf Kitap', category: 'questions', targetQuestions: 15, stars: 3, detail: '5 sesli + 10 sessiz kitap ile birlikte tamamla.' },
      { id: 'g3-3-4', start: '20:00', end: '20:30', title: 'Tam Sessizlik • Defter', category: 'quiet', isQuiet: true, targetQuestions: 0, stars: 2, detail: 'Kelime/deyim defteri + sessiz etkinlik.' },
      { id: 'g3-3-5', start: '20:30', end: '20:45', title: 'Gün Sonu ROTA', category: 'rota', targetQuestions: 0, stars: 2, detail: 'Yıldız kontrolü ve çanta.' },
      { id: 'g3-3-6', start: '20:45', end: '21:15', title: 'Oda / Diş / El-Yüz → Uyku', category: 'sleep', targetQuestions: 0, stars: 1, detail: buildBedtimeDetail('21:15') },
    ],
  },
  // Perşembe (En az 30 soru)
  4: {
    minQuestions: 30,
    note: 'Ortak Masa Saati & Zeka Oyunu • Sıfır eğlence ekranı',
    blocks: [
      { id: 'g3-4-1', start: '16:30', end: '18:20', title: 'Ortak Masa (Ödev + 30 Soru + Zeka)', category: 'questions', targetQuestions: 30, stars: 4, detail: 'Ödev, 30 soru ve eğlenceli zeka etkinlikleri.' },
      { id: 'g3-4-2', start: '18:30', end: '19:15', title: 'Akşam Yemeği', category: 'meal', targetQuestions: 0, stars: 1, fixedDinner: true, detail: 'Ailece akşam yemeği.' },
      { id: 'g3-4-3', start: '19:15', end: '20:00', title: '15 Syf Kitap + Zeka Oyunu', category: 'reading', targetQuestions: 0, stars: 2, detail: '5 sesli + 10 sessiz kitap ve zeka oyunu.' },
      { id: 'g3-4-4', start: '20:00', end: '20:30', title: 'Tam Sessizlik • Defter', category: 'quiet', isQuiet: true, targetQuestions: 0, stars: 2, detail: 'Kelime/deyim defteri ve sessiz oyun.' },
      { id: 'g3-4-5', start: '20:30', end: '20:45', title: 'Gün Sonu ROTA', category: 'rota', targetQuestions: 0, stars: 2, detail: 'Gün sonu yıldız sayımı.' },
      { id: 'g3-4-6', start: '20:45', end: '21:15', title: 'Oda / Diş / El-Yüz → Uyku', category: 'sleep', targetQuestions: 0, stars: 1, detail: buildBedtimeDetail('21:15') },
    ],
  },
  // Cuma (Judo günü, en az 15 soru, 20:35-21:20 ekran)
  5: {
    minQuestions: 15,
    note: 'Judo günü • 20:35–21:20 45 dk ekran ödülü!',
    blocks: [
      { id: 'g3-5-1', start: '16:00', end: '18:00', title: 'Judo', category: 'sport', targetQuestions: 0, stars: 2, detail: 'Judo antrenmanı.' },
      { id: 'g3-5-2', start: '18:30', end: '19:15', title: 'Akşam Yemeği', category: 'meal', targetQuestions: 0, stars: 1, fixedDinner: true, detail: 'Ailece akşam yemeği.' },
      { id: 'g3-5-3', start: '19:15', end: '20:00', title: 'Ödev + 15 Soru + 15 Syf Kitap', category: 'questions', targetQuestions: 15, stars: 3, detail: '5 sesli + 10 sessiz kitap ile birlikte.' },
      { id: 'g3-5-4', start: '20:00', end: '20:30', title: 'Tam Sessizlik • Defter', category: 'quiet', isQuiet: true, targetQuestions: 0, stars: 2, detail: 'Kelime/deyim defteri + sessiz etkinlik.' },
      { id: 'g3-5-5', start: '20:30', end: '20:35', title: 'Gün Sonu ROTA', category: 'rota', targetQuestions: 0, stars: 2, detail: 'Hafta içi yıldızlarını topla!' },
      { id: 'g3-5-6', start: '20:35', end: '21:20', title: '45 dk Ekran Ödülü', category: 'reward', targetQuestions: 0, stars: 1, detail: 'Cuma akşamı 45 dk ekran saati.' },
      { id: 'g3-5-7', start: '21:20', end: '21:40', title: 'Oda / Diş / El-Yüz → Uyku', category: 'sleep', targetQuestions: 0, stars: 1, detail: buildBedtimeDetail('21:40') },
    ],
  },
  // Cumartesi (En az 25 soru, 21:30 uyku)
  6: {
    minQuestions: 25,
    note: 'Ortak Masa & Kitap sınavı • 21:30 uyku',
    blocks: [
      { id: 'g3-6-1', start: '14:30', end: '16:30', title: 'Ortak Masa (25 Soru + Kitap Sınavı)', category: 'questions', targetQuestions: 25, stars: 4, detail: '25 soru + keyifli kitap sınavı.' },
      { id: 'g3-6-2', start: '16:30', end: '18:30', title: '45 dk Ekran + 15 Syf Kitap', category: 'reward', targetQuestions: 0, stars: 2, detail: 'Ödül ekranı ve günlük okuma.' },
      { id: 'g3-6-3', start: '18:30', end: '19:15', title: 'Akşam Yemeği', category: 'meal', targetQuestions: 0, stars: 1, fixedDinner: true, detail: 'Ailece akşam yemeği.' },
      { id: 'g3-6-4', start: '19:15', end: '20:00', title: 'Oyun & Serbest Zaman', category: 'reward', targetQuestions: 0, stars: 1, detail: 'Sessiz saat öncesi serbest zaman.' },
      { id: 'g3-6-5', start: '20:00', end: '20:30', title: 'Tam Sessizlik', category: 'quiet', isQuiet: true, targetQuestions: 0, stars: 2, detail: 'Kelime/deyim veya sessiz etkinlik.' },
      { id: 'g3-6-6', start: '20:30', end: '20:45', title: 'Gün Sonu ROTA', category: 'rota', targetQuestions: 0, stars: 2, detail: 'Yıldızlarını say.' },
      { id: 'g3-6-7', start: '20:45', end: '21:30', title: 'Oda / Rahatlama → 21:30 Uyku', category: 'sleep', targetQuestions: 0, stars: 1, detail: buildBedtimeDetail('21:30') },
    ],
  },
  // Pazar (En az 30 soru, 21:15 uyku)
  0: {
    minQuestions: 30,
    note: 'Tam Sınav Sessizliği • Haftalık toplam hedef: 160 soru',
    blocks: [
      { id: 'g3-0-1', start: '10:30', end: '12:30', title: 'Tam Sınav Sessizliği (30 Soru + Kitap)', category: 'exam', targetQuestions: 30, stars: 4, detail: '30 soru + kitap sınavı.' },
      { id: 'g3-0-2', start: '13:30', end: '18:30', title: 'Aile + 45 dk Ekran', category: 'reward', targetQuestions: 0, stars: 1, detail: 'Pazar günü aile vakti ve 45 dk ekran.' },
      { id: 'g3-0-3', start: '18:30', end: '19:30', title: 'Akşam Yemeği', category: 'meal', targetQuestions: 0, stars: 1, fixedDinner: true, detail: 'Ailece akşam yemeği.' },
      { id: 'g3-0-4', start: '19:30', end: '20:00', title: '15 Syf Kitap', category: 'reading', targetQuestions: 0, stars: 2, detail: '5 sayfa sesli + 10 sayfa sessiz kitap.' },
      { id: 'g3-0-5', start: '20:00', end: '20:30', title: 'Tam Sessizlik', category: 'quiet', isQuiet: true, targetQuestions: 0, stars: 2, detail: 'Kelime/deyim defteri + sessiz etkinlik.' },
      { id: 'g3-0-6', start: '20:30', end: '20:45', title: 'Gün Sonu ROTA', category: 'rota', targetQuestions: 0, stars: 2, detail: 'Haftalık 160 soru hedefini kutla!' },
      { id: 'g3-0-7', start: '20:45', end: '21:15', title: 'Oda / Diş / El-Yüz → Uyku', category: 'sleep', targetQuestions: 0, stars: 1, detail: buildBedtimeDetail('21:15') },
    ],
  },
}

export const PROFILES = {
  grade7: {
    id: 'grade7',
    name: '7. Sınıf LGS Kokpiti',
    shortName: '7. Sınıf (LGS)',
    who: 'Oğlum',
    theme: 'dark',
    rewardUnit: 'XP',
    rewardEmoji: '⚡',
    weeklyQuestionTarget: 620,
    dailyTargets: {
      readingPages: 30,
      readingHint: '30 syf kitap',
      engWords: 5,
      trWords: 3,
      proverbs: 1,
      idioms: 1,
      rotaTime: '22:05',
      sleepTime: '22:30',
    },
    pomodoro: {
      focusMinutes: 40,
      breakMinutes: 10,
      longBreakMinutes: 10,
      label: '40 dk Ders / 10 dk Mola',
    },
    schedule: GRADE_7_SCHEDULE,
  },
  grade3: {
    id: 'grade3',
    name: '3. Sınıf Yıldız & Odak Ekranı',
    shortName: '3. Sınıf (Yıldız)',
    who: 'Kızım',
    theme: 'pastel',
    rewardUnit: 'Yıldız',
    rewardEmoji: '⭐',
    weeklyQuestionTarget: 160,
    dailyTargets: {
      readingPages: 15,
      readingHint: '5 sesli + 10 sessiz',
      engWords: 3,
      trWords: 2,
      proverbs: 1,
      idioms: 0,
      rotaTime: '20:30',
      sleepTime: '21:15',
    },
    pomodoro: {
      focusMinutes: 20,
      breakMinutes: 5,
      longBreakMinutes: 10,
      label: '20 dk Odak / 5-10 dk Hareketli Mola',
    },
    schedule: GRADE_3_SCHEDULE,
  },
  parent: {
    id: 'parent',
    name: 'Ebeveyn Önizleme / Ayar Modu',
    shortName: 'Ebeveyn',
    who: 'Önizleme & Yönetim',
    theme: 'parent',
  },
}

export function getWeeklyMinQuestions(profileId) {
  const profile = PROFILES[profileId]
  if (!profile?.schedule) return 0
  return DAY_ORDER.reduce((sum, dayIdx) => sum + (profile.schedule[dayIdx]?.minQuestions || 0), 0)
}
