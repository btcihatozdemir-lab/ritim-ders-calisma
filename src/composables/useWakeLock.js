import { ref, onMounted, onUnmounted } from 'vue'

/**
 * Gömülü minimal 1x1 sessiz MP4 (iOS 15.8 ve Wake Lock desteklemeyen tarayıcılar için NoSleep tekniği).
 */
const SILENT_MP4_DATA_URI =
  'data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAAIZnJlZQAAAu1tZGF0AAACrgYF//+q3EXpvebZSLeWLNgg2SPu73gyNjQgLSBjb3JlIDE1NSByMjkwMSAxZDBmZjljIC0gSC4yNjQvTVBFRy00IEFWQyBjb2RlYyAtIENvcHlyaWdodCAyMDAzLTIwMTggLSBodHRwOi8vd3d3LnZpZGVvbGFuLm9yZy94MjY0Lmh0bWwgLSBv' +
  'cHRpb25zOiBjYWJhYz0xIHJlZj0zIGRlYmxvY2s9MTowOjAgYW5hbHlzZT0weDM6MHgxMTMgbWU9aGV4IHN1Ym1lPTcgcHN5PTEgcHN5X3JkPTEuMDA6MC4wMCBtaXhlZF9yZWY9MSBtZV9yYW5nZT0xNiBjaHJvbWFfbWU9MSB0cmVsbGlzPTEgOHg4ZGN0PTEgY3FtPTAgZGVhZHpvbmU9MjEsMTEgZmFzdF9wc2tpcD0xIGNocm9tYV9xcF9vZmZzZXQ9LTIgdGhyZWFkcz0xIGxvb2thaGVhZF90aHJlYWRzPTEgc2xpY2VkX3RocmVhZHM9MCBucj0wIGRlY2ltYXRlPTEgaW50ZXJsYWNlZD0wIGJsdXJheV9jb21wYXQ9MCBjb25zdHJhaW5lZF9pbnRyYT0wIGJmcmFtZXM9MyBiX3B5cmFtaWQ9MiBiX2FkYXB0PTEgYl9iaWFzPTAgZGlyZWN0PTEgd2VpZ2h0Yj0xIG9wZW5fZ29wPTAgd2VpZ2h0cD0yIGtleWludD0yNTAga2V5aW50X21pbj0yNSBzY2VuZWN1dD00MCBpbnRyYV9yZWZyZXNoPTAgcmNfbG9va2FoZWFkPTQwIHJjPWNyZiBtYnRyZWU9MSBjcmY9MjMuMCBxY29tcD0wLjYwIHFwbWluPTAgcXBtYXg9NjkgcXBzdGVwPTQgaXBfcmF0aW89MS40MCBhcT0xOjEuMDAAgAAAAB5liIQA//74l/38f/gAAAMAAAMAAAMAAAMAAAMAAAMAAAMAAA=='

/**
 * Screen Wake Lock API + iOS 15.8 NoSleep video fallback composable.
 * Ders / odak sayacı aktifken ekranın kapanmasını engeller ve
 * sekme tekrar görünür olduğunda veya ilk dokunuşta kilidi otomatik yeniler.
 */
export function useWakeLock() {
  const hasNativeWakeLock = typeof navigator !== 'undefined' && 'wakeLock' in navigator
  const isSupported = ref(true) // Native Wake Lock veya sessiz video fallback daima desteklenir
  const isActive = ref(false)
  const shouldKeepAwake = ref(false)

  let sentinel = null
  let videoEl = null

  function ensureVideoElement() {
    if (videoEl || typeof document === 'undefined') return videoEl
    const v = document.createElement('video')
    v.setAttribute('playsinline', '')
    v.setAttribute('webkit-playsinline', '')
    v.setAttribute('muted', '')
    v.setAttribute('loop', '')
    v.muted = true
    v.loop = true
    v.playsInline = true
    v.src = SILENT_MP4_DATA_URI
    v.style.position = 'fixed'
    v.style.width = '1px'
    v.style.height = '1px'
    v.style.opacity = '0.001'
    v.style.pointerEvents = 'none'
    v.style.left = '-10px'
    v.style.top = '-10px'
    v.setAttribute('aria-hidden', 'true')
    document.body.appendChild(v)
    videoEl = v
    return v
  }

  async function startVideoFallback() {
    try {
      const v = ensureVideoElement()
      if (!v) return false
      await v.play()
      isActive.value = true
      return true
    } catch {
      // Kullanıcı etkileşimi öncesi tarayıcı play() engelleyebilir; sonraki dokunuşta tekrar denenecek
      return false
    }
  }

  function stopVideoFallback() {
    if (!videoEl) return
    try {
      videoEl.pause()
    } catch {
      // ignore
    }
  }

  async function requestLock() {
    if (!shouldKeepAwake.value) return false
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return false

    if (hasNativeWakeLock) {
      try {
        if (sentinel && !sentinel.released) {
          isActive.value = true
          return true
        }
        sentinel = await navigator.wakeLock.request('screen')
        isActive.value = true
        sentinel.addEventListener('release', () => {
          if (!videoEl || videoEl.paused) isActive.value = false
        })
        return true
      } catch {
        // Native başarısızsa iOS fallback'e düş
      }
    }

    return startVideoFallback()
  }

  async function releaseLock() {
    stopVideoFallback()
    if (sentinel) {
      try {
        await sentinel.release()
      } catch {
        // ignore
      } finally {
        sentinel = null
      }
    }
    isActive.value = false
  }

  function setKeepAwake(enabled) {
    shouldKeepAwake.value = Boolean(enabled)
    if (shouldKeepAwake.value) {
      requestLock()
    } else {
      releaseLock()
    }
  }

  function handleVisibilityChange() {
    if (document.visibilityState === 'visible' && shouldKeepAwake.value) {
      requestLock()
    }
  }

  function handleUserGesture() {
    if (shouldKeepAwake.value && !isActive.value) {
      requestLock()
    }
  }

  onMounted(() => {
    document.addEventListener('visibilitychange', handleVisibilityChange)
    document.addEventListener('touchstart', handleUserGesture, { passive: true })
    document.addEventListener('click', handleUserGesture, { passive: true })
  })

  onUnmounted(() => {
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    document.removeEventListener('touchstart', handleUserGesture)
    document.removeEventListener('click', handleUserGesture)
    releaseLock()
    if (videoEl) {
      videoEl.remove()
      videoEl = null
    }
  })

  return {
    isSupported,
    isActive,
    setKeepAwake,
    requestLock,
    releaseLock,
  }
}
