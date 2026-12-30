import { describe, it, expect } from 'vitest'
import {
  calculateNet,
  getTopicReviewWarning,
  isEndOfDayTime,
  getEndOfDayWindowState,
  validateEndOfDayEntry,
  createEmptyEndOfDayEntry,
  extractFirstValidRotaEntries,
  mergeRotaDayPayload,
  mergeRotaNativeDayPayload,
  ROTA_SUBJECTS_BY_LEVEL,
  getSubjectsForGrade,
} from '../src/utils/endOfDayLogic.js'
import { syncEndOfDayToRota } from '../src/services/rotaBridgeService.js'

describe('Gün Sonu Net Hesaplaması ve Konu Tekrarı Uyarıları', () => {
  it('7. sınıfta 3 yanlış 1 doğruyu götürür, 3. sınıfta yanlış götürmez', () => {
    expect(calculateNet(17, 3, 'grade7')).toBe(16)
    expect(calculateNet(15, 5, 'grade7')).toBeCloseTo(13.33, 2)
    expect(calculateNet(7, 3, 'grade3')).toBe(7)
  })

  it('7. sınıf için 20 soruda 3-4 yanlış ve 5+ yanlış (%25+) uyarılarını doğru verir', () => {
    expect(getTopicReviewWarning({ cozulen: 20, yanlis: 2 }, 'grade7')).toBeNull()

    const w1 = getTopicReviewWarning({ cozulen: 20, yanlis: 3 }, 'grade7')
    expect(w1?.level).toBe('warning')
    expect(w1?.message).toContain('10 dk')

    const w2 = getTopicReviewWarning({ cozulen: 20, yanlis: 5 }, 'grade7')
    expect(w2?.level).toBe('critical')
    expect(w2?.message).toContain('Doping konu tekrarı')
  })

  it('3. sınıf için 10 soruda 3+ yanlış uyarısını verir', () => {
    expect(getTopicReviewWarning({ cozulen: 10, yanlis: 2 }, 'grade3')).toBeNull()
    const w = getTopicReviewWarning({ cozulen: 10, yanlis: 3 }, 'grade3')
    expect(w?.level).toBe('warning')
    expect(w?.message).toContain('5 dk birlikte tekrar')
  })

  it('gün sonu tetik saatlerini (3. Sınıf 20:30 / 7. Sınıf 22:05) doğru algılar', () => {
    expect(isEndOfDayTime(20 * 60 + 29, 'grade3')).toBe(false)
    expect(isEndOfDayTime(20 * 60 + 30, 'grade3')).toBe(true)
    expect(isEndOfDayTime(22 * 60 + 4, 'grade7')).toBe(false)
    expect(isEndOfDayTime(22 * 60 + 5, 'grade7')).toBe(true)
  })

  it('zorunlu modal ve süre doldu durumlarını doğru hesaplar', () => {
    expect(getEndOfDayWindowState({ nowMinutes: 22 * 60 + 4, profileId: 'grade7', bedtime: '22:30', isSubmitted: false })).toBe('before')
    expect(getEndOfDayWindowState({ nowMinutes: 22 * 60 + 10, profileId: 'grade7', bedtime: '22:30', isSubmitted: false })).toBe('forced')
    expect(getEndOfDayWindowState({ nowMinutes: 22 * 60 + 30, profileId: 'grade7', bedtime: '22:30', isSubmitted: false })).toBe('expired')
    expect(getEndOfDayWindowState({ nowMinutes: 22 * 60 + 35, profileId: 'grade7', bedtime: '22:30', isSubmitted: true })).toBe('submitted')

    // +20 dk tampon açıkken ROTA penceresi 22:25–22:50'ye kayar
    expect(getEndOfDayWindowState({ nowMinutes: 22 * 60 + 10, profileId: 'grade7', bedtime: '22:30', isSubmitted: false, bufferMinutes: 20 })).toBe('before')
    expect(getEndOfDayWindowState({ nowMinutes: 22 * 60 + 30, profileId: 'grade7', bedtime: '22:30', isSubmitted: false, bufferMinutes: 20 })).toBe('forced')
    expect(getEndOfDayWindowState({ nowMinutes: 22 * 60 + 50, profileId: 'grade7', bedtime: '22:30', isSubmitted: false, bufferMinutes: 20 })).toBe('expired')
  })

  it('tamamen boş gün sonu gönderimini engeller, en az 1 anlamlı veri varsa izin verir', () => {
    const empty = createEmptyEndOfDayEntry('grade7', '2026-12-27')
    expect(validateEndOfDayEntry(empty).ok).toBe(false)

    const withBook = { ...empty, kitap_sayfa: 15 }
    expect(validateEndOfDayEntry(withBook).ok).toBe(true)

    const withWord = { ...empty, tr_kelimeler: [{ kelime: 'Azim', anlam: 'Kararlılık' }] }
    expect(validateEndOfDayEntry(withWord).ok).toBe(true)

    const withExam = { ...empty, denemeler: [{ id: 'd1', toplamSoru: 90 }] }
    expect(validateEndOfDayEntry(withExam).ok).toBe(true)

    const missingDogruYanlis = {
      ...empty,
      ders_kayitlari: [{ ders: 'Hayat Bilgisi', cozulen: 30, dogru: 0, yanlis: 0, net: 0 }],
    }
    expect(validateEndOfDayEntry(missingDogruYanlis).ok).toBe(false)
    expect(validateEndOfDayEntry(missingDogruYanlis).error).toContain('doğru ve yanlış')
  })
})

describe('ROTA Köprüsü: İlk Girilen Geçerli Kuralı', () => {
  it('çoklu kelime/deyim listesinden YALNIZCA ilk dolu kaydı Rota tekil alanlarına aktarır', () => {
    const entry = {
      tr_kelimeler: [
        { kelime: '', anlam: '' },
        { kelime: 'Müteakip', anlam: 'Ardından gelen' },
        { kelime: 'Tevazu', anlam: 'Alçak gönüllülük' },
      ],
      ing_kelimeler: [
        { kelime: 'Resilient', anlam: 'Dayanıklı' },
        { kelime: 'Curious', anlam: 'Meraklı' },
      ],
      atasozu_deyimler: [
        { ifade: 'Damlaya damlaya göl olur', anlam: 'Küçük birikimler büyür', tur: 'atasozu' },
        { ifade: 'Göz boyamak', anlam: 'Aldatmak', tur: 'deyim' },
      ],
    }

    const singles = extractFirstValidRotaEntries(entry)
    expect(singles).toEqual({
      Kelime: 'Müteakip',
      KelimeAnlam: 'Ardından gelen',
      IngilizceKelime: 'Resilient',
      IngilizceAnlam: 'Dayanıklı',
      Deyim: 'Damlaya damlaya göl olur',
      DeyimAnlam: 'Küçük birikimler büyür',
    })
  })
})

describe('ROTA Köprüsü: Oku-Birleştir-Yaz Mantığı', () => {
  it('mevcut Rota alanlarını silmeden Ritim verilerini üzerine birleştirir', () => {
    const existingRotaRecord = {
      RotaOzelNot: 'Öğretmen geri bildirimi korunmalı',
      DersCalismaDk: 95,
      Kelime: 'EskiKelime',
      KelimeAnlam: 'Eski anlam',
      DisFircalama: true,
    }

    const ritimEntry = {
      ders_kayitlari: [
        { ders: 'Matematik', cozulen: 40, dogru: 34, yanlis: 6, net: 32 },
        { ders: 'Türkçe', cozulen: 20, dogru: 18, yanlis: 2, net: 17.33 },
      ],
      kitap_adi: 'Küçük Prens',
      kitap_sayfa: 30,
      tr_kelimeler: [
        { kelime: 'Azim', anlam: 'Kararlılık' },
        { kelime: 'Dirayet', anlam: 'Sağlamlık' },
      ],
      ing_kelimeler: [{ kelime: '', anlam: '' }],
      atasozu_deyimler: [{ ifade: '', anlam: '', tur: 'deyim' }],
      yatma_onaylari: { el_yuz: true, dis: false, canta_oda: true },
    }

    const merged = mergeRotaDayPayload(existingRotaRecord, ritimEntry, 'grade7')

    // Mevcut ilgisiz alanlar KORUNUR
    expect(merged.RotaOzelNot).toBe('Öğretmen geri bildirimi korunmalı')
    expect(merged.DersCalismaDk).toBe(95)
    // Mevcut true onay ezilmez
    expect(merged.DisFircalama).toBe(true)
    expect(merged.ElYuzYikama).toBe(true)
    expect(merged.CantaOdaDuzeni).toBe(true)
    // Soru & kitap birleştirilir
    expect(merged.CozulenSoru).toBe(60)
    expect(merged.DogruSayisi).toBe(52)
    expect(merged.YanlisSayisi).toBe(8)
    expect(merged.NetSayisi).toBeCloseTo(49.33, 2)
    expect(merged.KitapAdi).toBe('Küçük Prens')
    expect(merged.KitapSayfa).toBe(30)
    // İlk girilen geçerli Türkçe kelime yazılır
    expect(merged.Kelime).toBe('Azim')
    expect(merged.KelimeAnlam).toBe('Kararlılık')
    // Boş İngilizce/Deyim mevcut alanları kirletmez
    expect('IngilizceKelime' in merged).toBe(false)
    expect('Deyim' in merged).toBe(false)
  })

  it('ilk/orta/lise kademe derslerini doğru döner ve ROTA alan kodlarına eksiksiz eşler', () => {
    expect(getSubjectsForGrade(3)).toEqual(ROTA_SUBJECTS_BY_LEVEL.ilkokul)
    expect(getSubjectsForGrade(7)).toEqual(ROTA_SUBJECTS_BY_LEVEL.ortaokul)
    expect(getSubjectsForGrade(11)).toEqual(ROTA_SUBJECTS_BY_LEVEL.lise)

    const ilkokulPayload = mergeRotaNativeDayPayload({}, {
      ders_kayitlari: [
        { ders: 'Hayat Bilgisi', cozulen: 30, dogru: 28, yanlis: 2 },
      ],
    })
    expect(ilkokulPayload.inkilap_soru).toBe(30)
    expect(ilkokulPayload.inkilap_dogru).toBe(28)
    expect(ilkokulPayload.inkilap_yanlis).toBe(2)

    const ortaokulPayload = mergeRotaNativeDayPayload({}, {
      ders_kayitlari: [
        { ders: 'Sosyal Bilgiler', cozulen: 15, dogru: 13, yanlis: 2 },
      ],
    })
    expect(ortaokulPayload.inkilap_soru).toBe(15)

    const lisePayload = mergeRotaNativeDayPayload({}, {
      ders_kayitlari: [
        { ders: 'Fizik', cozulen: 20, dogru: 18, yanlis: 2 },
        { ders: 'Kimya', cozulen: 15, dogru: 14, yanlis: 1 },
        { ders: 'Biyoloji', cozulen: 10, dogru: 9, yanlis: 1 },
        { ders: 'Tarih', cozulen: 12, dogru: 10, yanlis: 2 },
        { ders: 'Coğrafya', cozulen: 8, dogru: 7, yanlis: 1 },
        { ders: 'Felsefe', cozulen: 6, dogru: 6, yanlis: 0 },
      ],
    })
    expect(lisePayload.fizik_soru).toBe(20)
    expect(lisePayload.kimya_soru).toBe(15)
    expect(lisePayload.biyoloji_soru).toBe(10)
    expect(lisePayload.tarih_soru).toBe(12)
    expect(lisePayload.cografya_soru).toBe(8)
    expect(lisePayload.felsefe_soru).toBe(6)
  })

  it('rota_bagli=false ise ROTA servisi hiçbir aktarım yapmadan atlar', async () => {
    const res = await syncEndOfDayToRota({
      rotaBagli: false,
      bridgeToken: null,
      entry: {},
      profileId: 'grade3',
    })
    expect(res.ok).toBe(true)
    expect(res.skipped).toBe(true)
    expect(res.reason).toBe('not_connected')
  })

  it('Rota gerçek snake_case şemasında (turkce_soru, kelime, deyim) oku-birleştir-yaz yapar', () => {
    const existingKayit = {
      gun_notu: 'Korunmalı not',
      verim: 5,
      turkce_soru: 20,
      turkce_dogru: 18,
      turkce_yanlis: 2,
      ingilizce_kelime: 'Existing',
      ingilizce_anlam: 'Mevcut',
    }
    const entry = {
      ders_kayitlari: [
        { ders: 'Matematik', cozulen: 40, dogru: 35, yanlis: 5 },
        { ders: 'Fen Bilimleri', cozulen: 20, dogru: 17, yanlis: 3 },
      ],
      kitap_adi: 'Simyacı',
      kitap_sayfa: 30,
      tr_kelimeler: [
        { kelime: 'Azim', anlam: 'Kararlılık' },
        { kelime: 'Gayret', anlam: 'Çaba' },
      ],
      ing_kelimeler: [{ kelime: '', anlam: '' }],
      atasozu_deyimler: [
        { ifade: 'Sabır acıdır', anlam: 'Sonu tatlıdır', tur: 'atasozu' },
        { ifade: 'İkinci deyim', anlam: 'Aktarılmaz', tur: 'deyim' },
      ],
    }

    const merged = mergeRotaNativeDayPayload(existingKayit, entry)
    // Mevcut alanlar korunur
    expect(merged.gun_notu).toBe('Korunmalı not')
    expect(merged.verim).toBe(5)
    expect(merged.turkce_soru).toBe(20)
    expect(merged.ingilizce_kelime).toBe('Existing')
    // Yeni ders ve kitap alanları eklenir
    expect(merged.matematik_soru).toBe(40)
    expect(merged.matematik_dogru).toBe(35)
    expect(merged.matematik_yanlis).toBe(5)
    expect(merged.fen_soru).toBe(20)
    expect(merged.kitap_adi).toBe('Simyacı')
    expect(merged.kitap_sayfa).toBe(30)
    // İlk girilen geçerli kelime ve atasözü/deyim yazılır
    expect(merged.kelime).toBe('Azim')
    expect(merged.kelime_anlam).toBe('Kararlılık')
    expect(merged.deyim).toBe('Sabır acıdır')
    expect(merged.deyim_anlam).toBe('Sonu tatlıdır')
  })
})
