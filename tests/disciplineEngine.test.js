import { describe, it, expect } from 'vitest'
import {
  PENALTY_RULES,
  isExemptFromMinDuration,
  isParentOnlyApprovalBlock,
  requiresDeskCheck,
  requiresScratchpadCheck,
  findReferenceBlockIndex,
  evaluateBlockAccess,
  computeFamilyGoalProgress,
  computeGrade7Level,
  computeTrafficLightDay,
} from '../src/utils/disciplineEngine.js'
import { parseTimeToMinutes } from '../src/utils/timeEngine.js'

const sampleBlocks = [
  { id: 'b0', start: '16:30', end: '17:00', category: 'homework', title: 'Ödev' },
  { id: 'b1', start: '17:00', end: '18:00', category: 'questions', title: '40 Soru Matematik' },
  { id: 'b2', start: '18:30', end: '19:15', category: 'meal', title: 'Akşam Yemeği' },
  { id: 'b3', start: '19:15', end: '20:00', category: 'questions', title: '30 Soru Fen' },
  { id: 'b4', start: '20:00', end: '20:30', category: 'quiet', isQuiet: true, title: 'Tam Sessizlik' },
]

describe('±1 Sıra Hiyerarşisi ve Geçmiş Kilit', () => {
  it('mevcut bloktan 2 veya daha fazla geride kalan işaretsiz blok otomatik kilitlenir', () => {
    const refIdx = findReferenceBlockIndex(sampleBlocks, parseTimeToMinutes('19:45')) // b3 (idx=3)
    expect(refIdx).toBe(3)

    // b0 (idx=0) ve b1 (idx=1): 2+ geride -> locked_past
    expect(
      evaluateBlockAccess({
        block: sampleBlocks[0],
        blockIndex: 0,
        refIndex: refIdx,
        nowMinutes: parseTimeToMinutes('19:45'),
      }).status
    ).toBe('locked_past')

    // b2 (idx=2): 1 önceki (yemek muaf) -> available
    expect(
      evaluateBlockAccess({
        block: sampleBlocks[2],
        blockIndex: 2,
        refIndex: refIdx,
        nowMinutes: parseTimeToMinutes('19:45'),
      }).canComplete
    ).toBe(true)
  })
})

describe('Son 5 Dakika Onay Kilidi ve Yatma Ebeveyn Onayı', () => {
  it('çalışma bloğu 2. dakikada kilitli kalır, son 5 dk veya kronometre bitince açılır', () => {
    const block = sampleBlocks[1] // 17:00–18:00 (60 dk)
    // 17:02 -> 58 dk kaldı -> kilitli!
    const early = evaluateBlockAccess({
      block,
      blockIndex: 1,
      refIndex: 1,
      nowMinutes: parseTimeToMinutes('17:02'),
    })
    expect(early.status).toBe('locked_duration')
    expect(early.canComplete).toBe(false)
    expect(early.remainingMinutes).toBe(58)

    // 17:54 -> 6 dk kaldı -> hâlâ kilitli!
    const almost = evaluateBlockAccess({
      block,
      blockIndex: 1,
      refIndex: 1,
      nowMinutes: parseTimeToMinutes('17:54'),
    })
    expect(almost.canComplete).toBe(false)

    // 17:55 -> son 5 dk -> açılır!
    const ready = evaluateBlockAccess({
      block,
      blockIndex: 1,
      refIndex: 1,
      nowMinutes: parseTimeToMinutes('17:55'),
    })
    expect(ready.canComplete).toBe(true)

    // Kronometre tamamlandıysa erken de açılır
    const bypassed = evaluateBlockAccess({
      block,
      blockIndex: 1,
      refIndex: 1,
      nowMinutes: parseTimeToMinutes('17:02'),
      pomodoroFinished: true,
    })
    expect(bypassed.canComplete).toBe(true)
  })

  it('yatma/uyku bloğu öğrenci için kilitlidir, ebeveyn için açıktır', () => {
    const sleepBlock = { id: 's1', start: '22:30', end: '23:00', category: 'sleep', title: 'Yatma Saati' }
    const studentView = evaluateBlockAccess({
      block: sleepBlock,
      blockIndex: 0,
      refIndex: 0,
      nowMinutes: parseTimeToMinutes('22:30'),
      role: 'student',
    })
    expect(studentView.status).toBe('locked_parent_only')
    expect(studentView.canComplete).toBe(false)

    const parentView = evaluateBlockAccess({
      block: sleepBlock,
      blockIndex: 0,
      refIndex: 0,
      nowMinutes: parseTimeToMinutes('22:30'),
      role: 'parent',
    })
    expect(parentView.canComplete).toBe(true)

    // Öğrenci onaylanmış yatma görevini geri de alamaz
    const studentCompleted = evaluateBlockAccess({
      block: sleepBlock,
      blockIndex: 0,
      refIndex: 0,
      nowMinutes: parseTimeToMinutes('22:30'),
      isCompleted: true,
      isParentApproved: true,
      role: 'student',
    })
    expect(studentCompleted.status).toBe('completed')
    expect(studentCompleted.canComplete).toBe(false)

    // Başlığında uyku/yatma geçen bloklar da ebeveyn onayına tabidir, sessiz saat bloğu değildir
    expect(isParentOnlyApprovalBlock({ category: 'other', title: 'Yatma Hazırlığı' })).toBe(true)
    expect(isParentOnlyApprovalBlock({ category: 'quiet', isQuiet: true, title: 'Tam Sessizlik', detail: 'Küçük kardeş uyku saati' })).toBe(false)
  })

  it('yemek ve sessiz saat son 5 dk kuralından muaftır', () => {
    expect(isExemptFromMinDuration(sampleBlocks[2])).toBe(true)
    expect(isExemptFromMinDuration(sampleBlocks[4])).toBe(true)
    expect(isExemptFromMinDuration(sampleBlocks[1])).toBe(false)
  })
})

describe('Yaşa Özel Mikro Kontroller', () => {
  it('3. sınıfta ders bloğu masa kontrolü, 7. sınıfta matematik/fen kağıt kontrolü ister', () => {
    expect(requiresDeskCheck(sampleBlocks[1], 'grade3')).toBe(true)
    expect(requiresDeskCheck(sampleBlocks[2], 'grade3')).toBe(false)

    expect(requiresScratchpadCheck(sampleBlocks[1], 'grade7')).toBe(true)
    expect(requiresScratchpadCheck(sampleBlocks[3], 'grade7')).toBe(true)
    expect(requiresScratchpadCheck(sampleBlocks[2], 'grade7')).toBe(false)
  })
})

describe('Ortak Aile Barı ve Seviye', () => {
  it('iki kardeşin katkısını %50+%50 birleştirir ve %80 eşiğinde ödülü açar', () => {
    const res = computeFamilyGoalProgress({ xp7: 480, stars3: 32, xpTarget: 600, starsTarget: 40, thresholdPct: 80 })
    expect(res.combinedPct).toBe(80)
    expect(res.unlocked).toBe(true)

    const below = computeFamilyGoalProgress({ xp7: 300, stars3: 20, xpTarget: 600, starsTarget: 40, thresholdPct: 80 })
    expect(below.combinedPct).toBe(50)
    expect(below.unlocked).toBe(false)

    // Yeni varsayılan haftalık hedefler: 1200 XP / 80 Yıldız (%80 eşik)
    const defaultMid = computeFamilyGoalProgress({ xp7: 600, stars3: 40 })
    expect(defaultMid.combinedPct).toBe(50)
    expect(defaultMid.unlocked).toBe(false)

    const defaultUnlock = computeFamilyGoalProgress({ xp7: 960, stars3: 64 })
    expect(defaultUnlock.combinedPct).toBe(80)
    expect(defaultUnlock.unlocked).toBe(true)
  })

  it('7. sınıf XP değerini doğru seviyeye çevirir', () => {
    expect(computeGrade7Level(0).level).toBe(1)
    expect(computeGrade7Level(260).level).toBe(2)
    expect(computeGrade7Level(500).level).toBe(3)
  })
})

describe('Trafik Işığı Özeti', () => {
  it('yeşil, sarı, kırmızı ve mavi (mazeret kalkanı) durumlarını doğru üretir', () => {
    expect(computeTrafficLightDay({ excuseShieldUsed: true }).status).toBe('blue')
    expect(computeTrafficLightDay({ completedCount: 5, totalCount: 6 }).status).toBe('green')
    expect(computeTrafficLightDay({ completedCount: 5, totalCount: 6, bufferUsed: true }).status).toBe('yellow')
    expect(computeTrafficLightDay({ completedCount: 5, totalCount: 6, parentApprovedCount: 1 }).status).toBe('yellow')
    expect(computeTrafficLightDay({ completedCount: 1, totalCount: 6 }).status).toBe('red')
  })

  it('otomatik ceza puanları 7. sınıf ve 3. sınıf için tutarlıdır', () => {
    expect(PENALTY_RULES.grade7).toEqual({ missedBlock: 5, missedRota: 10, failedBedtime: 10, unit: 'XP' })
    expect(PENALTY_RULES.grade3).toEqual({ missedBlock: 1, missedRota: 2, failedBedtime: 2, unit: '⭐' })
  })
})
