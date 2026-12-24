import { describe, it, expect } from 'vitest'
import {
  applyCourseCancelledDay,
  applyLightDayScaling,
  getFiveMinTransitionWarning,
  computeSundayThreeLineSummary,
} from '../src/utils/flexibilityEngine.js'
import {
  enqueueOfflineAction,
  loadOfflineQueue,
  flushOfflineQueue,
} from '../src/utils/offlineQueue.js'
import { computeTrafficLightDay } from '../src/utils/disciplineEngine.js'

function createMemoryStorage() {
  const map = new Map()
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  }
}

describe('Kurs / Judo İptal (Evde Gün)', () => {
  it('şablonu bozmadan yalnızca course/sport bloklarını Evde Gün akışına çevirir', () => {
    const blocks = [
      { id: '1', category: 'sport', title: 'Judo', start: '16:00', end: '18:00' },
      { id: '2', category: 'course', title: 'Dershane', start: '17:00', end: '19:00' },
      { id: '3', category: 'questions', title: '60 Soru', targetQuestions: 60 },
    ]
    const converted = applyCourseCancelledDay(blocks, true)

    expect(converted[0].title).toContain('Evde Gün')
    expect(converted[0].category).toBe('homework')
    expect(converted[1].title).toContain('Evde Gün')
    expect(converted[2].title).toBe('60 Soru')

    // Orijinal şablon değişmedi
    expect(blocks[0].title).toBe('Judo')
    expect(blocks[0].category).toBe('sport')
  })
})

describe('Hafif Gün Modu (-%25)', () => {
  it('soru hedeflerini %25 düşürür ve trafik ışığında Sarı olarak işlenir', () => {
    const blocks = [
      { id: '1', title: 'Ana Blok', targetQuestions: 60, detail: 'Soru çöz' },
      { id: '2', title: 'Ek Blok', targetQuestions: 40, detail: 'Tamamla' },
    ]
    const scaled = applyLightDayScaling(blocks, 100, true)
    expect(scaled.minQuestions).toBe(75)
    expect(scaled.blocks[0].targetQuestions).toBe(45)
    expect(scaled.blocks[1].targetQuestions).toBe(30)

    expect(computeTrafficLightDay({ lightDay: true, completedCount: 0, totalCount: 5 }).status).toBe('yellow')
  })
})

describe('5 Dakika Önce Yumuşak Geçiş Uyarısı', () => {
  it('300 sn ve altında uyarı verir, 301 sn ve üstünde vermez', () => {
    const active = { id: 'a1', title: 'Oyun' }
    const next = { id: 'a2', title: 'Matematik' }

    expect(getFiveMinTransitionWarning(active, next, 301)).toBeNull()
    const w = getFiveMinTransitionWarning(active, next, 300)
    expect(w).not.toBeNull()
    expect(w.message).toContain('5 dk sonra toplanıyoruz')
    expect(w.message).toContain('Matematik')
  })
})

describe('Çevrimdışı İşlem Kuyruğu', () => {
  it('çevrimdışı işlemleri saklar, başarılıları temizler ve başarısızları tekrar denemek için tutar', async () => {
    const mem = createMemoryStorage()
    enqueueOfflineAction({ type: 'task_completion', idRef: 1 }, mem)
    enqueueOfflineAction({ type: 'daily_exception', idRef: 2 }, mem)
    expect(loadOfflineQueue(mem)).toHaveLength(2)

    const res = await flushOfflineQueue(async (item) => item.idRef === 1, mem)
    expect(res.flushedCount).toBe(1)
    expect(res.remainingCount).toBe(1)
    expect(loadOfflineQueue(mem)[0].idRef).toBe(2)
  })
})

describe('Pazar Akşamı 3 Satırlık Özet', () => {
  it('haftalık soru, zamanında biten gün sayısı ve en yüksek yanlış oranlı dersi doğru hesaplar', () => {
    const summary = computeSundayThreeLineSummary({
      weeklySolved: 520,
      weeklyTarget: 620,
      trafficHistory: [
        { status: 'green' },
        { status: 'green' },
        { status: 'yellow' },
        { status: 'green' },
        { status: 'red' },
        { status: 'blue' },
        { status: 'green' },
      ],
      endOfDayEntries: [
        {
          ders_kayitlari: [
            { ders: 'Matematik', cozulen: 40, yanlis: 12 }, // %30
            { ders: 'Türkçe', cozulen: 50, yanlis: 5 },     // %10
          ],
        },
        {
          ders_kayitlari: [
            { ders: 'Fen Bilimleri', cozulen: 20, yanlis: 4 }, // %20
          ],
        },
      ],
    })

    expect(summary.line1.solved).toBe(520)
    expect(summary.line1.target).toBe(620)
    expect(summary.line2.onTimeDays).toBe(4)
    expect(summary.line3.subject.ders).toBe('Matematik')
    expect(summary.line3.subject.errorRatePct).toBe(30)
  })
})
