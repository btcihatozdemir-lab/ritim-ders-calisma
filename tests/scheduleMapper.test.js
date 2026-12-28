import { describe, it, expect } from 'vitest'
import { PROFILES, DAY_ORDER } from '../src/data/seedSchedule.js'
import {
  jsDayToGunNo,
  gunNoToJsDay,
  uiBlockToDbRow,
  dbRowToUiBlock,
  buildSeedRowsForProfile,
  buildAiSchedulePrompt,
  parseAndValidateAiSchedule,
} from '../src/utils/scheduleMapper.js'

describe('Gün indeks eşlemesi (JS 0..6 ↔ DB gun_no 1..7)', () => {
  it('Pazar=7 ve Pazartesi=1 olarak doğru dönüşür', () => {
    expect(jsDayToGunNo(1)).toBe(1)
    expect(jsDayToGunNo(6)).toBe(6)
    expect(jsDayToGunNo(0)).toBe(7)

    expect(gunNoToJsDay(1)).toBe(1)
    expect(gunNoToJsDay(6)).toBe(6)
    expect(gunNoToJsDay(7)).toBe(0)
  })
})

describe('Blok dönüşümleri (UI ↔ Supabase program_bloklari)', () => {
  it('UI bloğunu DB satırına ve geri çevirir', () => {
    const uiBlock = {
      id: 'g7-1-2',
      start: '17:00',
      end: '18:20',
      category: 'questions',
      title: '60 Soru (Ana Blok)',
      targetQuestions: 60,
    }
    const dbRow = uiBlockToDbRow(uiBlock, 'profil-uuid-1', 1, 1)
    expect(dbRow).toEqual({
      profil_id: 'profil-uuid-1',
      gun_no: 1,
      baslangic: '17:00',
      bitis: '18:20',
      tur: 'questions',
      baslik: '60 Soru (Ana Blok)',
      soru_hedefi: 60,
      sira: 1,
    })

    const roundTrip = dbRowToUiBlock({ ...dbRow, id: 'db-uuid-99' })
    expect(roundTrip.start).toBe('17:00')
    expect(roundTrip.end).toBe('18:20')
    expect(roundTrip.targetQuestions).toBe(60)
    expect(roundTrip.isQuiet).toBe(false)
  })

  it('Faz 1 hazır şablonlarını tam 7 gün olarak seed satırlarına dönüştürür', () => {
    const g7Rows = buildSeedRowsForProfile('grade7', 'p7')
    const g3Rows = buildSeedRowsForProfile('grade3', 'p3')

    expect(g7Rows.length).toBeGreaterThan(40)
    expect(g3Rows.length).toBeGreaterThan(40)
    expect(new Set(g7Rows.map((r) => r.gun_no)).size).toBe(7)
    expect(new Set(g3Rows.map((r) => r.gun_no)).size).toBe(7)
    expect(g7Rows.reduce((s, r) => s + r.soru_hedefi, 0)).toBe(620)
    expect(g3Rows.reduce((s, r) => s + r.soru_hedefi, 0)).toBe(160)
  })

  it('her iki profilde tüm 7 gün yatma göreviyle biter ve oda temizliği/toplu mu açıklaması içerir', () => {
    for (const profileId of ['grade7', 'grade3']) {
      for (const dayIdx of DAY_ORDER) {
        const blocks = PROFILES[profileId].schedule[dayIdx].blocks
        const last = blocks[blocks.length - 1]
        expect(last.category).toBe('sleep')
        const detailLower = last.detail.toLocaleLowerCase('tr-TR')
        expect(detailLower).toContain('oda temizliği')
        expect(detailLower).toContain('odası toplu mu')
      }
    }

    const mappedSleep = dbRowToUiBlock({
      id: 'sleep-uuid-1',
      gun_no: 1,
      baslangic: '22:20',
      bitis: '22:30',
      tur: 'sleep',
      baslik: 'Yatma Hazırlığı & Uyku',
      soru_hedefi: 0,
      sira: 7,
    })
    expect(mappedSleep.category).toBe('sleep')
    expect(mappedSleep.detail.toLocaleLowerCase('tr-TR')).toContain('oda temizliği')
    expect(mappedSleep.detail.toLocaleLowerCase('tr-TR')).toContain('odası toplu mu')
  })
})

describe('YZ Program Önerisi (Prompt + JSON Doğrulama)', () => {
  it('öğrenci bilgilerini ve sabit sessiz pencere kuralını içeren prompt üretir', () => {
    const prompt = buildAiSchedulePrompt({
      sinif: 3,
      mod: 'ilkokul',
      sporSaatleri: 'Pzt/Çar/Cum 16:00-18:00 Judo',
      uykuSaati: '21:15',
      gunlukSoruHedefi: 25,
    })
    expect(prompt).toContain('3. Sınıf')
    expect(prompt).toContain('Judo')
    expect(prompt).toContain('21:15')
    expect(prompt).toContain('20:00–20:30')
    expect(prompt).toContain('"bloklar"')
  })

  it('markdown ```json çitleri içindeki geçerli JSON çıktısını ayrıştırır', () => {
    const raw = `\`\`\`json
{
  "bloklar": [
    { "gun_no": 1, "baslangic": "17:00", "bitis": "18:00", "tur": "questions", "baslik": "40 Soru", "soru_hedefi": 40 },
    { "gun_no": 1, "baslangic": "20:00", "bitis": "20:30", "tur": "quiet", "baslik": "Tam Sessizlik", "soru_hedefi": 0 }
  ]
}
\`\`\``
    const res = parseAndValidateAiSchedule(raw)
    expect(res.ok).toBe(true)
    expect(res.blocks).toHaveLength(2)
    expect(res.totalQuestions).toBe(40)
    expect(res.warnings).toHaveLength(0)
  })

  it('eksik 20:00–20:30 sessiz pencere için uyarı üretir', () => {
    const raw = JSON.stringify({
      bloklar: [
        { gun_no: 2, baslangic: '17:00', bitis: '18:00', tur: 'questions', baslik: '30 Soru', soru_hedefi: 30 },
      ],
    })
    const res = parseAndValidateAiSchedule(raw)
    expect(res.ok).toBe(true)
    expect(res.warnings.length).toBeGreaterThan(0)
    expect(res.warnings[0]).toContain('Salı')
  })

  it('hatalı JSON veya ters saat aralığını reddeder', () => {
    expect(parseAndValidateAiSchedule('bu json değil').ok).toBe(false)
    const badRange = JSON.stringify({
      bloklar: [
        { gun_no: 1, baslangic: '19:00', bitis: '18:00', tur: 'questions', baslik: 'Ters saat', soru_hedefi: 10 },
      ],
    })
    const res = parseAndValidateAiSchedule(badRange)
    expect(res.ok).toBe(false)
    expect(res.errors.length).toBeGreaterThan(0)
  })
})
