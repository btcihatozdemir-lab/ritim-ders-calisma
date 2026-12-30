import { describe, it, expect } from 'vitest'
import {
  validateSlotQuestionRow,
  validateSlotQuestionRows,
  buildEndOfDayEntryFromDraft,
  getDraftTotalQuestions,
  sanitizeDigits,
  normalizeDigitInput,
  blockNonDigitKeydown,
} from '../src/utils/dailyRotaDraft.js'

describe('Gün İçi Parçalı ROTA Veri Girişi', () => {
  it('aynı zaman diliminde aynı dersin tekrar girilmesini engeller', () => {
    const res = validateSlotQuestionRows([
      { ders: 'Matematik', cozulen: 20, dogru: 17, yanlis: 3 },
      { ders: 'Matematik', cozulen: 10, dogru: 8, yanlis: 2 },
    ])
    expect(res.ok).toBe(false)
    expect(res.error).toContain('birden fazla kez')
  })

  it('doğru + yanlış > soru sayısını reddeder ve boş sayısını doğru hesaplar', () => {
    const invalid = validateSlotQuestionRow({ ders: 'Türkçe', cozulen: 10, dogru: 8, yanlis: 4 })
    expect(invalid.ok).toBe(false)

    const valid = validateSlotQuestionRow({ ders: 'Türkçe', cozulen: 20, dogru: 15, yanlis: 3 })
    expect(valid.ok).toBe(true)
    expect(valid.bos).toBe(2)

    const missingResults = validateSlotQuestionRow({ ders: 'Hayat Bilgisi', cozulen: 30, dogru: 0, yanlis: 0 })
    expect(missingResults.ok).toBe(false)
    expect(missingResults.error).toContain('doğru ve yanlış')
  })

  it('farklı zaman dilimlerindeki aynı dersleri toplayarak ROTA özetini üretir', () => {
    const draft = {
      slotLogs: {
        slot1: {
          rows: [
            { ders: 'Matematik', cozulen: 20, dogru: 17, yanlis: 3 },
            { ders: 'Türkçe', cozulen: 15, dogru: 13, yanlis: 2 },
          ],
        },
        slot2: {
          rows: [
            { ders: 'Matematik', cozulen: 20, dogru: 18, yanlis: 2 },
          ],
        },
      },
      kitap_adi: 'Küçük Prens',
      kitap_sayfa: 35,
      kitap_bitti: false,
      tr_kelimeler: [{ kelime: 'Azim', anlam: 'Kararlılık' }],
      ing_kelimeler: [{ kelime: 'Brave', anlam: 'Cesur' }],
      atasozu_deyimler: [{ ifade: 'Damlaya damlaya göl olur', anlam: 'Küçük birikimler büyür', tur: 'atasozu' }],
    }

    expect(getDraftTotalQuestions(draft)).toBe(55)
    const entry = buildEndOfDayEntryFromDraft(draft, 'grade7', '2026-12-27')
    const mat = entry.ders_kayitlari.find((d) => d.ders === 'Matematik')
    expect(mat.cozulen).toBe(40)
    expect(mat.dogru).toBe(35)
    expect(mat.yanlis).toBe(5)
    expect(entry.kitap_adi).toBe('Küçük Prens')
    expect(entry.kitap_sayfa).toBe(35)
    expect(entry.tr_kelimeler[0].kelime).toBe('Azim')
  })

  it('sanitizeDigits yalnızca rakamları korur ve harf/sembolleri temizler', () => {
    expect(sanitizeDigits('60')).toBe('60')
    expect(sanitizeDigits('a6b0e-+.,')).toBe('60')
    expect(sanitizeDigits('abc')).toBe('')
    expect(sanitizeDigits(null)).toBe('')
  })

  it('normalizeDigitInput boş bırakmaya izin verir ve baştaki gereksiz sıfırları temizler', () => {
    expect(normalizeDigitInput('')).toBe('')
    expect(normalizeDigitInput('0')).toBe('0')
    expect(normalizeDigitInput('00')).toBe('0')
    expect(normalizeDigitInput('05')).toBe('5')
    expect(normalizeDigitInput('25')).toBe('25')
    expect(normalizeDigitInput('02a5')).toBe('25')
    expect(normalizeDigitInput('abc')).toBe('')
  })

  it('blockNonDigitKeydown harfleri engeller, rakamları, IME ve kontrol tuşlarını serbest bırakır', () => {
    const makeEvent = (key, extras = {}) => {
      let prevented = false
      return {
        key,
        isComposing: false,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        ...extras,
        preventDefault: () => { prevented = true },
        wasPrevented: () => prevented,
      }
    }

    const digit = makeEvent('5')
    blockNonDigitKeydown(digit)
    expect(digit.wasPrevented()).toBe(false)

    const letter = makeEvent('e')
    blockNonDigitKeydown(letter)
    expect(letter.wasPrevented()).toBe(true)

    const minus = makeEvent('-')
    blockNonDigitKeydown(minus)
    expect(minus.wasPrevented()).toBe(true)

    const backspace = makeEvent('Backspace')
    blockNonDigitKeydown(backspace)
    expect(backspace.wasPrevented()).toBe(false)

    const copy = makeEvent('c', { ctrlKey: true })
    blockNonDigitKeydown(copy)
    expect(copy.wasPrevented()).toBe(false)

    const composing = makeEvent('a', { isComposing: true })
    blockNonDigitKeydown(composing)
    expect(composing.wasPrevented()).toBe(false)
  })
})
