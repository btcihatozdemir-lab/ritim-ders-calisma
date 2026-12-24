import { ref } from 'vue'

/**
 * Türkçe Sesli Alarm & iOS 15.8 Uyumlu Ses Yöneticisi:
 * - Tek dokunuşluk unlockAudioContext() ile iOS Safari ses kısıtını açar.
 * - Yumuşak Web Audio melodisi (sıfır harici bağımlılık, çevrimdışı çalışır).
 * - Web Speech API Türkçe anonsu strictly optional (desteklenmeyen cihazda hata vermez).
 * - 20:00–20:30 Tam Sessizlik penceresinde tüm alarmlar otomatik susar.
 */

let audioCtx = null
const audioUnlocked = ref(false)

function getAudioContext() {
  if (typeof window === 'undefined') return null
  const Ctx = window.AudioContext || window.webkitAudioContext
  if (!Ctx) return null
  if (!audioCtx) {
    try {
      audioCtx = new Ctx()
    } catch {
      return null
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {})
  }
  return audioCtx
}

/**
 * iOS 15.8 Safari için tek dokunuşluk ses uyandırma ("Günü Başlat / Sesi Aç 🔊").
 */
export function unlockAudioContext() {
  const ctx = getAudioContext()
  if (!ctx) return false
  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {})
    }
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, ctx.currentTime)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(ctx.currentTime)
    osc.stop(ctx.currentTime + 0.03)
    audioUnlocked.value = true
    return true
  } catch {
    return false
  }
}

export function playSoftChime(type = 'transition') {
  const ctx = getAudioContext()
  if (!ctx) return

  const patterns = {
    transition: [523.25, 659.25, 783.99], // C5 - E5 - G5
    warning: [440, 523.25], // A4 - C5 (yumuşak uyarı)
    complete: [523.25, 659.25, 783.99, 1046.5], // C5 - E5 - G5 - C6
    break: [587.33, 493.88, 392.0], // D5 - B4 - G4
    morning: [523.25, 659.25, 783.99, 659.25, 1046.5], // Neşeli sabah melodisi
  }

  const notes = patterns[type] || patterns.transition
  const now = ctx.currentTime

  notes.forEach((freq, idx) => {
    try {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + idx * 0.2)

      gain.gain.setValueAtTime(0.0001, now + idx * 0.2)
      gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.2 + 0.04)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.2 + 0.55)

      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + idx * 0.2)
      osc.stop(now + idx * 0.2 + 0.6)
    } catch {
      // Eski Safari sürümlerinde ses hatasını sessizce yut
    }
  })
}

export function speakTurkish(text) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  try {
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'tr-TR'
    utterance.rate = 0.96
    utterance.pitch = 1.0
    utterance.volume = 0.9

    const voices = window.speechSynthesis.getVoices?.() || []
    const trVoice = voices.find((v) => v.lang?.toLowerCase().startsWith('tr'))
    if (trVoice) {
      utterance.voice = trVoice
    }

    window.speechSynthesis.speak(utterance)
  } catch {
    // Web Speech API desteklenmiyorsa sessizce geç (iOS 15.8 uyumlu)
  }
}

export function stopAllSpeech() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  try {
    window.speechSynthesis.cancel()
  } catch {
    // ignore
  }
}

export function useAudioAlerts() {
  function announce(message, { soundEnabled = true, isQuietNow = false, chimeType = 'transition', force = false } = {}) {
    if (!soundEnabled) return false
    if (isQuietNow && !force) {
      stopAllSpeech()
      return false
    }
    playSoftChime(chimeType)
    setTimeout(() => {
      if (isQuietNow && !force) return
      speakTurkish(message)
    }, 350)
    return true
  }

  return {
    audioUnlocked,
    unlockAudioContext,
    announce,
    playSoftChime,
    speakTurkish,
    stopAllSpeech,
  }
}
