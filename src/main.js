import { createApp } from 'vue'
import App from './App.vue'
import router from './router/index.js'
import './style.css'

const app = createApp(App)
app.use(router)
app.mount('#app')

// Otomatik güncellenen Service Worker kaydı (GitHub Pages alt yol + iOS PWA uyumlu)
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    const swUrl = new URL('./sw.js', window.location.href).href
    const hadController = Boolean(navigator.serviceWorker.controller)
    let refreshing = false

    // Yeni bir sürüm aktif olduğunda (ilk kurulum hariç) sayfayı tek seferlik otomatik yenile
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || refreshing) return
      refreshing = true
      window.location.reload()
    })

    navigator.serviceWorker
      .register(swUrl, { scope: './', updateViaCache: 'none' })
      .then((reg) => {
        // Uygulama her öne geldiğinde yeni sürüm var mı kontrol et
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            reg.update().catch(() => {})
          }
        })

        // Bekleyen yeni sürüm varsa hemen devreye al
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' })
        }

        reg.addEventListener('updatefound', () => {
          const installing = reg.installing
          if (!installing) return
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              installing.postMessage({ type: 'SKIP_WAITING' })
            }
          })
        })
      })
      .catch(() => {
        // SW kaydı başarısız olursa uygulama yine çalışmaya devam eder
      })
  })
}
