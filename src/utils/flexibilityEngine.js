/**
 * FAZ 2.6 — Günlük Esneklik, 5 dk Geçiş Uyarısı ve Pazar 3 Satırlık Özet
 */

/**
 * Tek tıkla "Kurs / Judo İptal" dönüşümü:
 * Haftalık şablonu BOZMADAN yalnızca o günün course/sport bloklarını "Evde Gün" akışına çevirir.
 */
export function applyCourseCancelledDay(blocks, kursIptal = false) {
  if (!Array.isArray(blocks)) return []
  if (!kursIptal) return blocks

  return blocks.map((block) => {
    if (block.category === 'course' || block.category === 'sport') {
      return {
        ...block,
        originalTitle: block.title,
        title: `Evde Gün (${block.category === 'sport' ? 'Judo İptal' : 'Kurs İptal'})`,
        category: 'homework',
        detail: 'Bugüne özel iptal — evde esnek tekrar, ödev veya dinlenme ritmi.',
        courseCancelled: true,
      }
    }
    return block
  })
}

/**
 * Hafif Gün Modu (-%25):
 * Yalnızca o günün soru alt sınırlarını %25 düşürür (ritim sıfırlanmadan korunur).
 */
export function applyLightDayScaling(blocks, baseMinQuestions = 0, hafifGun = false) {
  if (!hafifGun) {
    return {
      blocks: Array.isArray(blocks) ? blocks : [],
      minQuestions: baseMinQuestions,
      lightDayActive: false,
    }
  }

  const scaledMin = Math.round(Math.max(0, Number(baseMinQuestions) || 0) * 0.75)
  const scaledBlocks = (Array.isArray(blocks) ? blocks : []).map((block) => {
    const targetQ = Number(block.targetQuestions || 0)
    if (targetQ > 0) {
      const nextQ = Math.max(1, Math.round(targetQ * 0.75))
      return {
        ...block,
        originalTargetQuestions: targetQ,
        targetQuestions: nextQ,
        lightDay: true,
        detail: `${block.detail || ''} (Hafif Gün: -%25)`.trim(),
      }
    }
    return { ...block, lightDay: true }
  })

  return {
    blocks: scaledBlocks,
    minQuestions: scaledMin,
    lightDayActive: true,
  }
}

/**
 * 5 Dakika Önce Yumuşak Geçiş Uyarısı:
 * Aktif blok bitmeden 5 dakika (300 sn) veya daha az kaldığında sade uyarı döndürür.
 */
export function getFiveMinTransitionWarning(activeBlock, nextBlock, remainingSeconds) {
  if (!activeBlock || typeof remainingSeconds !== 'number') return null
  if (remainingSeconds <= 0 || remainingSeconds > 300) return null

  const minsLeft = Math.max(1, Math.ceil(remainingSeconds / 60))
  const nextTitle = nextBlock?.title || 'Gün sonu / dinlenme'
  return {
    blockId: activeBlock.id,
    minsLeft,
    nextTitle,
    message: `${minsLeft} dk sonra toplanıyoruz — Sıradaki: ${nextTitle}`,
  }
}

/**
 * Pazar Akşamı 3 Satırlık Özet:
 * 1. Haftalık toplam çözülen soru (hedefle karşılaştırmalı)
 * 2. Zamanında biten gün sayısı (X / 7 gün)
 * 3. Gelecek hafta dikkat edilecek tek ders (en yüksek yanlış oranına sahip ders)
 */
export function computeSundayThreeLineSummary({
  weeklySolved = 0,
  weeklyTarget = 0,
  trafficHistory = [],
  endOfDayEntries = [],
} = {}) {
  const onTimeDays = (trafficHistory || []).filter((d) => d.status === 'green').length

  const subjectTotals = {}
  for (const entry of endOfDayEntries || []) {
    for (const row of entry?.ders_kayitlari || []) {
      const name = String(row?.ders || '').trim()
      const cozulen = Math.max(0, Number(row?.cozulen) || 0)
      const yanlis = Math.max(0, Number(row?.yanlis) || 0)
      if (!name || cozulen === 0) continue
      if (!subjectTotals[name]) subjectTotals[name] = { cozulen: 0, yanlis: 0 }
      subjectTotals[name].cozulen += cozulen
      subjectTotals[name].yanlis += yanlis
    }
  }

  let focusSubject = null
  let highestRate = -1
  for (const [ders, stats] of Object.entries(subjectTotals)) {
    const rate = stats.cozulen > 0 ? stats.yanlis / stats.cozulen : 0
    if (stats.yanlis > 0 && rate > highestRate) {
      highestRate = rate
      focusSubject = {
        ders,
        errorRatePct: Math.round(rate * 100),
        yanlis: stats.yanlis,
        cozulen: stats.cozulen,
      }
    }
  }

  const pct = weeklyTarget > 0 ? Math.round((weeklySolved / weeklyTarget) * 100) : 0
  return {
    line1: {
      solved: weeklySolved,
      target: weeklyTarget,
      pct,
      text: `${weeklySolved} / ${weeklyTarget} soru (%${pct})`,
    },
    line2: {
      onTimeDays,
      totalDays: 7,
      text: `${onTimeDays} / 7 gün zamanında bitti`,
    },
    line3: {
      subject: focusSubject,
      text: focusSubject
        ? `${focusSubject.ders} (%${focusSubject.errorRatePct} yanlış — ${focusSubject.yanlis}/${focusSubject.cozulen})`
        : 'Henüz yeterli ders bazlı yanlış kaydı yok',
    },
  }
}
