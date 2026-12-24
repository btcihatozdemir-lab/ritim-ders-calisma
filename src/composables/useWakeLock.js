import { ref, onMounted, onUnmounted } from 'vue'

/**
 * Screen Wake Lock API composable.
 * Ders / odak sayacı aktifken ekranın kapanmasını engeller ve
 * sekme tekrar görünür olduğunda kilidi otomatik yeniler.
 */
export function useWakeLock() {
  const isSupported = ref(typeof navigator !== 'undefined' && 'wakeLock' in navigator)
  const isActive = ref(false)
  const shouldKeepAwake = ref(false)
  let sentinel = null

  async function requestLock() {
    if (!isSupported.value || !shouldKeepAwake.value) return false
    if (document.visibilityState !== 'visible') return false
    try {
      if (sentinel && !sentinel.released) {
        isActive.value = true
        return true
      }
      sentinel = await navigator.wakeLock.request('screen')
      isActive.value = true
      sentinel.addEventListener('release', () => {
        isActive.value = false
      })
      return true
    } catch {
      isActive.value = false
      return false
    }
  }

  async function releaseLock() {
    if (!sentinel) {
      isActive.value = false
      return
    }
    try {
      await sentinel.release()
    } catch {
      // ignore
    } finally {
      sentinel = null
      isActive.value = false
    }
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

  onMounted(() => {
    document.addEventListener('visibilitychange', handleVisibilityChange)
  })

  onUnmounted(() => {
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    releaseLock()
  })

  return {
    isSupported,
    isActive,
    setKeepAwake,
    requestLock,
    releaseLock,
  }
}
