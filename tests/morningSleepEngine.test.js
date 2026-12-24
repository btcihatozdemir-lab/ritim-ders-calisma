import { describe, it, expect } from 'vitest'
import {
  createDefaultMorningAlarmConfig,
  getDefaultBedtime,
  isMorningAlarmDue,
  isMorningPrepWindow,
  isPitchBlackSleepTime,
} from '../src/utils/morningSleepEngine.js'
import { parseTimeToMinutes } from '../src/utils/timeEngine.js'

describe('Esnek Sabah Alarmı Varsayılanları', () => {
  it('Pzt–Cum 08:00 (Açık), Cumartesi 09:00 (Açık), Pazar Kapalı gelir', () => {
    const cfg = createDefaultMorningAlarmConfig()
    for (let g = 1; g <= 5; g++) {
      expect(cfg.gunler[g]).toEqual({ aktif: true, saat: '08:00' })
    }
    expect(cfg.gunler[6]).toEqual({ aktif: true, saat: '09:00' })
    expect(cfg.gunler[7].aktif).toBe(false)
    expect(cfg.sabah_maddeleri.length).toBeGreaterThanOrEqual(3)
  })

  it('uyku saati varsayılanları 3. sınıf 21:15, 7. sınıf 22:30 olarak gelir', () => {
    expect(getDefaultBedtime('grade3')).toBe('21:15')
    expect(getDefaultBedtime('grade7')).toBe('22:30')
  })
})

describe('Sabah Alarmı Tetikleme, İptal, Tatil Modu ve Erteleme', () => {
  it('aktif saatte çalar, Pazar kapalıyken ve Tatil / Bayram Modu açıkken susar', () => {
    const cfg = createDefaultMorningAlarmConfig()

    expect(
      isMorningAlarmDue({
        config: cfg,
        gunNo: 1,
        dateKey: '2026-12-28',
        nowHHMM: '08:00',
        nowMinutes: 480,
      })
    ).toBe(true)

    // Pazar kapalı
    expect(
      isMorningAlarmDue({
        config: cfg,
        gunNo: 7,
        dateKey: '2026-12-27',
        nowHHMM: '09:00',
        nowMinutes: 540,
      })
    ).toBe(false)

    // Tatil / Bayram Modu açıkken sessiz
    expect(
      isMorningAlarmDue({
        config: cfg,
        gunNo: 1,
        dateKey: '2026-12-28',
        nowHHMM: '08:00',
        nowMinutes: 480,
        tatilModu: true,
      })
    ).toBe(false)

    // Yarın sabah alarmı iptal
    cfg.yarin_iptal_tarih = '2026-12-28'
    expect(
      isMorningAlarmDue({
        config: cfg,
        gunNo: 1,
        dateKey: '2026-12-28',
        nowHHMM: '08:00',
        nowMinutes: 480,
      })
    ).toBe(false)
  })

  it('tek seferlik 5 dk erteleme ve 45 dk sabah hazırlık penceresini doğru hesaplar', () => {
    const cfg = createDefaultMorningAlarmConfig()

    expect(
      isMorningAlarmDue({
        config: cfg,
        gunNo: 1,
        dateKey: '2026-12-28',
        nowHHMM: '08:05',
        nowMinutes: parseTimeToMinutes('08:05'),
        snoozeUntilMin: parseTimeToMinutes('08:05'),
      })
    ).toBe(true)

    expect(
      isMorningPrepWindow({ config: cfg, gunNo: 1, nowMinutes: parseTimeToMinutes('08:00') })
    ).toBe(true)
    expect(
      isMorningPrepWindow({ config: cfg, gunNo: 1, nowMinutes: parseTimeToMinutes('08:44') })
    ).toBe(true)
    expect(
      isMorningPrepWindow({ config: cfg, gunNo: 1, nowMinutes: parseTimeToMinutes('08:45') })
    ).toBe(false)
  })
})

describe('Simsiyah (#000000) Uyku Ekranı Saat Aralığı', () => {
  it('3. sınıf 21:15–08:00 aralığında gece yarısını aşarak doğru çalışır', () => {
    expect(isPitchBlackSleepTime({ nowMinutes: parseTimeToMinutes('21:14'), bedtime: '21:15', wakeTime: '08:00' })).toBe(false)
    expect(isPitchBlackSleepTime({ nowMinutes: parseTimeToMinutes('21:15'), bedtime: '21:15', wakeTime: '08:00' })).toBe(true)
    expect(isPitchBlackSleepTime({ nowMinutes: parseTimeToMinutes('02:30'), bedtime: '21:15', wakeTime: '08:00' })).toBe(true)
    expect(isPitchBlackSleepTime({ nowMinutes: parseTimeToMinutes('07:59'), bedtime: '21:15', wakeTime: '08:00' })).toBe(true)
    expect(isPitchBlackSleepTime({ nowMinutes: parseTimeToMinutes('08:00'), bedtime: '21:15', wakeTime: '08:00' })).toBe(false)
  })

  it('7. sınıf 22:30–08:00 aralığında doğru çalışır', () => {
    expect(isPitchBlackSleepTime({ nowMinutes: parseTimeToMinutes('22:29'), bedtime: '22:30', wakeTime: '08:00' })).toBe(false)
    expect(isPitchBlackSleepTime({ nowMinutes: parseTimeToMinutes('22:30'), bedtime: '22:30', wakeTime: '08:00' })).toBe(true)
    expect(isPitchBlackSleepTime({ nowMinutes: parseTimeToMinutes('05:00'), bedtime: '22:30', wakeTime: '08:00' })).toBe(true)
    expect(isPitchBlackSleepTime({ nowMinutes: parseTimeToMinutes('08:00'), bedtime: '22:30', wakeTime: '08:00' })).toBe(false)
  })
})
