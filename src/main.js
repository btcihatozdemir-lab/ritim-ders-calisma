import { createApp } from 'vue'
import App from './App.vue'
import router from './router/index.js'
import './style.css'

const app = createApp(App)
app.use(router)
app.mount('#app')

// Basit Service Worker kaydı (GitHub Pages alt yol uyumlu)
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    const swUrl = new URL('./sw.js', window.location.href).href
    navigator.serviceWorker.register(swUrl, { scope: './' }).catch(() => {
      // SW kaydı başarısız olursa uygulama yine çalışmaya devam eder
    })
  })
}
