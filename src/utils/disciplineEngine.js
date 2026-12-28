import { parseTimeToMinutes } from './timeEngine.js'

export const PENALTY_RULES = {
  grade7: {
    missedBlock: 5,
    missedRota: 10,
    failedBedtime: 10,
    unit: 'XP',
  },
  grade3: {
    missedBlock: 1,
    missedRota: 2,
    failedBedtime: 2,
    unit: '⭐',
  },
}

const EXEMPT_CATEGORIES = new Set(['meal', 'sleep', 'reward', 'rota', 'quiet'])

/**
 * Kısa rutinler, yemek ve sessiz saat son 5 dk onay kilidinden muaftır.
 * (Uyku bloğu ise artık yalnızca ebeveyn tarafından onaylanabilir!)
 */
export function isExemptFromMinDuration(block) {
  if (!block) return true
  if (block.isQuiet) return true
  if (isParentOnlyApprovalBlock(block)) return true
  return EXEMPT_CATEGORIES.has(block.category)
}

/**
 * Yatma saati / uyku bloğu yalnızca ebeveyn tarafından onaylanır.
 */
export function isParentOnlyApprovalBlock(block) {
  if (!block || block.isQuiet) return false
  if (block.category === 'sleep') return true
  const title = String(block.title || '').toLocaleLowerCase('tr-TR')
  return title.includes('uyku') || title.includes('yatma')
}

/**
 * 7. Sınıf (Oğlum) için Matematik / Fen / soru çözümü bloğunda
 * "Çözüm işlemlerini kağıda yazdın mı?" mikro kontrolü gerekir mi?
 */
export function requiresScratchpadCheck(block, profileId) {
  if (profileId !== 'grade7' || !block) return false
  if (isExemptFromMinDuration(block)) return false
  const text = `${block.title || ''} ${block.detail || ''}`.toLowerCase()
  return (
    block.category === 'questions' ||
    block.category === 'exam' ||
    text.includes('matematik') ||
    text.includes('fen') ||
    text.includes('soru') ||
    text.includes('deneme')
  )
}

/**
 * 3. Sınıf (Kızım) için ders bloğunda "Masadayım" öncesi
 * "Masada sadece 1 defter, 1 kalem, 1 silgi mi var?" mikro kontrolü gerekir mi?
 */
export function requiresDeskCheck(block, profileId) {
  if (profileId !== 'grade3' || !block) return false
  return !isExemptFromMinDuration(block)
}

/**
 * Aktif veya sıradaki bloğun listedeki indeksini bulur.
 */
export function findReferenceBlockIndex(blocks, nowMinutes) {
  if (!Array.isArray(blocks) || blocks.length === 0) return -1
  for (let i = 0; i < blocks.length; i++) {
    const start = parseTimeToMinutes(blocks[i].start)
    const end = parseTimeToMinutes(blocks[i].end)
    if (nowMinutes >= start && nowMinutes < end) return i
  }
  // Aradaki boşlukta: bir sonraki bloğu bul
  for (let i = 0; i < blocks.length; i++) {
    const start = parseTimeToMinutes(blocks[i].start)
    if (nowMinutes < start) return i
  }
  // Tüm bloklar geçtiyse son blok + 1
  return blocks.length
}

/**
 * Dürüstlük ve ±1 Sıra Hiyerarşisi + %60 Minimum Süre Koruması:
 * - Çocuk yalnızca: şu anki aktif blok (refIndex), 1 önceki (refIndex - 1) ve 1 sonrakini (refIndex + 1)
 *   "Tamamladım ✓" olarak işaretleyebilir.
 * - refIndex - 2 ve daha geride kalan, işaretlenmemiş bloklar otomatik kilitlenir:
 *   status = 'locked_past' ("geçti / ebeveyn onayı bekliyor").
 * - Aktif çalışma bloğunda sürenin en az %60'ı dolmadıysa (ve kronometre bitmediyse)
 *   status = 'locked_duration'.
 */
export function evaluateBlockAccess({
  block,
  blockIndex,
  refIndex,
  nowMinutes,
  isCompleted = false,
  isParentApproved = false,
  pomodoroFinished = false,
  role = 'student',
}) {
  if (isCompleted || isParentApproved) {
    const canToggle = !isParentOnlyApprovalBlock(block) || role === 'parent'
    return { status: 'completed', canComplete: canToggle, elapsedPct: 100, minPct: 100, remainingMinutes: 0 }
  }

  // Yatma saati onayı yalnızca ebeveyne aittir!
  if (isParentOnlyApprovalBlock(block) && role !== 'parent') {
    return {
      status: 'locked_parent_only',
      canComplete: false,
      label: 'Yatma görevi onayı sadece ebeveyne aittir',
      elapsedPct: 0,
      minPct: 100,
      remainingMinutes: 0,
    }
  }

  // Tüm bloklar geçmişse veya referans indeks yoksa
  const distance = blockIndex - refIndex

  // 2 veya daha fazla geride kalmış blok -> otomatik kilitli (ebeveyn onayı bekler)
  if (refIndex >= 0 && distance <= -2) {
    return {
      status: 'locked_past',
      canComplete: false,
      label: 'Geçti • Ebeveyn onayı bekliyor',
      elapsedPct: 100,
      minPct: 100,
      remainingMinutes: 0,
    }
  }

  // 2 veya daha fazla ilerideki blok -> sıra gelmedi
  if (refIndex >= 0 && distance >= 2) {
    return {
      status: 'locked_future',
      canComplete: false,
      label: 'Sırası henüz gelmedi',
      elapsedPct: 0,
      minPct: 100,
      remainingMinutes: 0,
    }
  }

  // Son 5 dakika onay kilidi (muaf olmayan aktif/erken çalışma blokları)
  if (!isExemptFromMinDuration(block) && !pomodoroFinished) {
    const start = parseTimeToMinutes(block.start)
    const end = parseTimeToMinutes(block.end)
    const duration = Math.max(1, end - start)
    const elapsed = Math.max(0, nowMinutes - start)
    const elapsedPct = Math.min(100, Math.round((elapsed / duration) * 100))
    const remainingMinutes = Math.max(0, end - nowMinutes)

    if (nowMinutes < start) {
      return {
        status: 'locked_duration',
        canComplete: false,
        elapsedPct: 0,
        minPct: 100,
        remainingMinutes,
        label: 'Sürenin son 5 dk’sında açılır',
      }
    }

    if (remainingMinutes > 5) {
      return {
        status: 'locked_duration',
        canComplete: false,
        elapsedPct,
        minPct: 100,
        remainingMinutes,
        label: `Son 5 dk açılacak (${remainingMinutes} dk kaldı)`,
      }
    }
  }

  return {
    status: 'available',
    canComplete: true,
    elapsedPct: 100,
    minPct: 100,
    remainingMinutes: 0,
    label: 'Onaylanabilir ✓',
  }
}

/**
 * Hafta Sonu Ortak Aile Barı (yarıştırmayan %50 + %50 katkı):
 * Cuma akşamı %80 eşiğine ulaştığında ortak hafta sonu ödülü açılır.
 */
export function computeFamilyGoalProgress({
  xp7 = 0,
  stars3 = 0,
  xpTarget = 1200,
  starsTarget = 80,
  thresholdPct = 80,
} = {}) {
  const g7Ratio = Math.min(1, Math.max(0, Number(xp7) / Math.max(1, xpTarget)))
  const g3Ratio = Math.min(1, Math.max(0, Number(stars3) / Math.max(1, starsTarget)))
  // Her kardeşin haftalık hedefe katkısı en fazla %50'dir (%50 + %50 = %100)
  const g7ContributionPct = Math.round(g7Ratio * 50)
  const g3ContributionPct = Math.round(g3Ratio * 50)
  const combinedPct = Math.min(100, g7ContributionPct + g3ContributionPct)
  return {
    g7Pct: Math.round(g7Ratio * 100),
    g3Pct: Math.round(g3Ratio * 100),
    g7ContributionPct,
    g3ContributionPct,
    combinedPct,
    thresholdPct,
    unlocked: combinedPct >= thresholdPct,
  }
}

/**
 * 7. Sınıf sade seviye göstergesi
 */
export function computeGrade7Level(xp = 0) {
  const safeXp = Math.max(0, Number(xp) || 0)
  const levelSize = 250
  const level = Math.floor(safeXp / levelSize) + 1
  const currentInLevel = safeXp % levelSize
  return {
    level,
    currentInLevel,
    nextLevelAt: levelSize,
    pct: Math.round((currentInLevel / levelSize) * 100),
  }
}

/**
 * 3. Sınıf haftalık görsel rozetleri
 */
export function computeGrade3Badges({ stars = 0, readingDays = 0, deskChecks = 0, streak = 1 } = {}) {
  return [
    {
      id: 'reading-star',
      emoji: '📖',
      title: '5 Gün Kelime Yutmadan Okudu',
      unlocked: readingDays >= 5,
      progress: `${Math.min(5, readingDays)}/5 gün`,
    },
    {
      id: 'desk-champ',
      emoji: '✨',
      title: 'Masa Şampiyonu',
      unlocked: deskChecks >= 3,
      progress: `${Math.min(3, deskChecks)}/3 kontrol`,
    },
    {
      id: 'star-hunter',
      emoji: '⭐',
      title: 'Yıldız Toplayıcı',
      unlocked: stars >= 20,
      progress: `${Math.min(20, stars)}/20 ⭐`,
    },
    {
      id: 'streak-hero',
      emoji: '🌈',
      title: 'Ritim Kahramanı',
      unlocked: streak >= 3,
      progress: `${Math.min(3, streak)}/3 seri`,
    },
  ]
}

/**
 * Tek Bakışta Trafik Işığı Özeti (Son 7 gün):
 * - 'blue' (🛡️ Mavi): Mazeret Kalkanı kullanıldı.
 * - 'green' (🟢 Yeşil): Alt sınırlar zamanında tamamlandı.
 * - 'yellow' (🟡 Sarı): +20 dk tamponla veya ebeveyn onayıyla geç tamamlandı.
 * - 'red' (🔴 Kırmızı): Atlandı / eksik kaldı.
 */
export function computeTrafficLightDay({
  completedCount = 0,
  totalCount = 0,
  bufferUsed = false,
  parentApprovedCount = 0,
  excuseShieldUsed = false,
  lightDay = false,
} = {}) {
  if (excuseShieldUsed) {
    return { status: 'blue', emoji: '🛡️', label: 'Mazeret Kalkanı' }
  }
  if (lightDay) {
    return { status: 'yellow', emoji: '🟡', label: 'Hafif Gün (-%25)' }
  }
  if (totalCount > 0 && completedCount >= Math.ceil(totalCount * 0.6)) {
    if (bufferUsed || parentApprovedCount > 0) {
      return { status: 'yellow', emoji: '🟡', label: 'Tampon / Geç Onay' }
    }
    return { status: 'green', emoji: '🟢', label: 'Zamanında Tamam' }
  }
  if (completedCount > 0 && (bufferUsed || parentApprovedCount > 0)) {
    return { status: 'yellow', emoji: '🟡', label: 'Kısmi / Geç Onay' }
  }
  return { status: 'red', emoji: '🔴', label: 'Eksik / Atlandı' }
}
