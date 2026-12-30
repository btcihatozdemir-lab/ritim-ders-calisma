import { describe, it, expect } from 'vitest'
import {
  parseTimeToMinutes,
  formatMinutesToTime,
  formatCountdown,
  getWeekStartKey,
  isQuietWindow,
  isQuietWarningWindow,
  applyLittleOneBuffer,
  shiftTimeStringByBuffer,
  resolveActiveBlock,
} from '../src/utils/timeEngine.js'
import { PROFILES, getWeeklyMinQuestions } from '../src/data/seedSchedule.js'

describe('Saat yardımcıları', () => {
  it('HH:MM biçimini dakikaya ve geri çevirir', () => {
    expect(parseTimeToMinutes('00:00')).toBe(0)
    expect(parseTimeToMinutes('18:30')).toBe(1110)
    expect(parseTimeToMinutes('20:00')).toBe(1200)
    expect(formatMinutesToTime(1110)).toBe('18:30')
    expect(formatMinutesToTime(1230)).toBe('20:30')
  })

  it('geri sayımı MM:SS veya HH:MM:SS biçiminde üretir', () => {
    expect(formatCountdown(0)).toBe('00:00')
    expect(formatCountdown(125)).toBe('02:05')
    expect(formatCountdown(3661)).toBe('01:01:01')
  })

  it('hafta başlangıcını (Pazartesi) doğru hesaplar ve her Pazartesi yeni anahtar üretir', () => {
    expect(getWeekStartKey(new Date(2026, 11, 27))).toBe('2026-12-21') // Pazar -> önceki Pazartesi
    expect(getWeekStartKey(new Date(2026, 11, 28))).toBe('2026-12-28') // Pazartesi -> yeni hafta!
    expect(getWeekStartKey(new Date(2026, 11, 29))).toBe('2026-12-28') // Salı -> aynı hafta
    expect(getWeekStartKey(new Date(2027, 0, 4))).toBe('2027-01-04')   // Sonraki Pazartesi -> sıfırlanır!
  })
})

describe('20:00–20:30 Tam Sessizlik ve 19:58 uyarısı', () => {
  it('19:58–19:59 arasını ön uyarı penceresi olarak algılar', () => {
    expect(isQuietWarningWindow(parseTimeToMinutes('19:57'))).toBe(false)
    expect(isQuietWarningWindow(parseTimeToMinutes('19:58'))).toBe(true)
    expect(isQuietWarningWindow(parseTimeToMinutes('19:59'))).toBe(true)
    expect(isQuietWarningWindow(parseTimeToMinutes('20:00'))).toBe(false)
  })

  it('20:00–20:30 arasını Tam Sessizlik penceresi olarak algılar', () => {
    expect(isQuietWindow(parseTimeToMinutes('19:59'))).toBe(false)
    expect(isQuietWindow(parseTimeToMinutes('20:00'))).toBe(true)
    expect(isQuietWindow(parseTimeToMinutes('20:15'))).toBe(true)
    expect(isQuietWindow(parseTimeToMinutes('20:29'))).toBe(true)
    expect(isQuietWindow(parseTimeToMinutes('20:30'))).toBe(false)
  })
})

describe('Yerel +20 dk Ufaklık Tamponu', () => {
  it('18:30 öncesi bloklara dokunmaz, 18:30 sonrası blokları kaydırır', () => {
    const pzt = PROFILES.grade7.schedule[1].blocks
    const shifted = applyLittleOneBuffer(pzt, 20)

    const homework = shifted.find((b) => b.id === 'g7-1-1')
    expect(homework.start).toBe('16:30')
    expect(homework.end).toBe('17:00')
    expect(homework.shifted).toBe(false)

    const dinner = shifted.find((b) => b.id === 'g7-1-3')
    expect(dinner.start).toBe('18:50')
    expect(dinner.end).toBe('19:35')
    expect(dinner.shifted).toBe(true)

    const reading = shifted.find((b) => b.id === 'g7-1-6')
    expect(reading.start).toBe('21:35')
    expect(reading.end).toBe('22:25')
    expect(reading.shifted).toBe(true)
  })

  it('20:00–20:30 Tam Sessizlik penceresini ASLA kaydırmaz ve çakışmaya izin vermez', () => {
    const pzt = PROFILES.grade7.schedule[1].blocks
    const shifted = applyLittleOneBuffer(pzt, 20)

    const quiet = shifted.find((b) => b.isQuiet)
    expect(quiet.start).toBe('20:00')
    expect(quiet.end).toBe('20:30')
    expect(quiet.shifted).toBe(false)
    expect(quiet.pinnedQuiet).toBe(true)

    // 19:15-20:00 bloğu kaydırıldığında 20:00'ı taşmamalı
    const preQuiet = shifted.find((b) => b.id === 'g7-1-4')
    expect(parseTimeToMinutes(preQuiet.end)).toBeLessThanOrEqual(parseTimeToMinutes('20:00'))

    // Başka hiçbir normal blok 20:00–20:30 penceresine girmemeli
    for (const b of shifted) {
      if (b.isQuiet) continue
      const s = parseTimeToMinutes(b.start)
      const e = parseTimeToMinutes(b.end)
      const overlapsQuiet = s < parseTimeToMinutes('20:30') && e > parseTimeToMinutes('20:00')
      expect(overlapsQuiet).toBe(false)
    }
  })

  it('3. sınıf programında da 20:00–20:30 sabit kalır', () => {
    const pzt = PROFILES.grade3.schedule[1].blocks
    const shifted = applyLittleOneBuffer(pzt, 20)
    const quiet = shifted.find((b) => b.isQuiet)
    expect(quiet.start).toBe('20:00')
    expect(quiet.end).toBe('20:30')

    const rota = shifted.find((b) => b.category === 'rota')
    expect(rota.start).toBe('20:50')
    expect(rota.end).toBe('21:05')
  })

  it('shiftTimeStringByBuffer 18:30 sonrası saatleri +20 dk kaydırır, öncesine dokunmaz', () => {
    expect(shiftTimeStringByBuffer('17:00', 20)).toBe('17:00')
    expect(shiftTimeStringByBuffer('22:05', 20)).toBe('22:25')
    expect(shiftTimeStringByBuffer('22:30', 20)).toBe('22:50')
    expect(shiftTimeStringByBuffer('22:30', 0)).toBe('22:30')
  })
})

describe('Aktif ve sıradaki blok hesaplaması', () => {
  it('verilen saatte aktif bloğu, kalan süreyi ve sıradaki bloğu doğru bulur', () => {
    const blocks = PROFILES.grade7.schedule[1].blocks
    const info = resolveActiveBlock(blocks, parseTimeToMinutes('17:20'), 0)

    expect(info.mode).toBe('active')
    expect(info.active?.id).toBe('g7-1-2')
    expect(info.next?.id).toBe('g7-1-3')
    expect(info.remainingSeconds).toBe(60 * 60) // 17:20 -> 18:20 = 60 dk
  })

  it('20:10 anında quiet modunu döndürür', () => {
    const blocks = PROFILES.grade7.schedule[1].blocks
    const info = resolveActiveBlock(blocks, parseTimeToMinutes('20:10'), 0)
    expect(info.mode).toBe('quiet')
    expect(info.active?.isQuiet).toBe(true)
    expect(info.remainingSeconds).toBe(20 * 60)
  })
})

describe('Haftalık soru alt sınırları (Seed Veri)', () => {
  it('7. sınıf haftalık en az 620 soru hedefini sağlar', () => {
    expect(getWeeklyMinQuestions('grade7')).toBe(620)
  })

  it('3. sınıf haftalık en az 160 soru hedefini sağlar', () => {
    expect(getWeeklyMinQuestions('grade3')).toBe(160)
  })
})
