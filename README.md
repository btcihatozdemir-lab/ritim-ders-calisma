# Ritim — Çevrimdışı Aile Ders & Odak Kokpiti (Faz 1)

Vue 3 (Composition API) + Vite + Vue Router (**Hash mode**) + Tailwind CSS ile geliştirilmiş, tamamen çevrimdışı (`localStorage`) çalışan ve GitHub Pages üzerinden tablet/telefonda kullanıma hazır aile çalışma programı uygulaması.

## Özellikler
- **İki Ayrı Profil & Tema:**
  - **7. Sınıf LGS Kokpiti (Oğlum):** Koyu odak teması, XP kazanımı, **40 dk Ders / 10 dk Mola** kronometresi, haftalık **620+ soru**, günde 30 syf kitap, 5 İng + 3 Tr kelime, 1 atasözü + 1 deyim, **22:05 Gün Sonu ROTA**.
  - **3. Sınıf Yıldız & Odak Ekranı (Kızım):** Göz yormayan pastel tema, Yıldız ⭐ kazanımı, **20 dk Odak / 5-10 dk Hareketli Mola**, haftalık **160+ soru**, günde 15 syf kitap (5 sesli + 10 sessiz), 3 İng + 2 Tr kelime, 1 atasözü/deyim, **20:30 Gün Sonu ROTA**.
  - **Ebeveyn Önizleme / Ayar Modu:** Profil değiştirme, haftalık özet, +20 dk tampon ve saat simülasyonu.
- **20:00–20:30 Otomatik Tam Sessizlik:** 19:58'de nazik sesli ön uyarı, 20:00'de ekran otomatik ay ışığı/loş moda geçer ve tüm sesli alarmlar susar.
- **Türkçe Sesli Alarm:** Web Audio yumuşak melodi + Web Speech API (`tr-TR`) anonsu (ses aç/kapa düğmesi).
- **Yerel +20 dk Ufaklık Tamponu:** 18:30 sonrası blokları +20 dk kaydırır, **20:00–20:30 Tam Sessizlik penceresi sabit kalır**.
- **Ekran Kapanmama (Wake Lock API):** Odak kronometresi veya aktif ders bloğu sırasında ekran açık tutulur, sekme geri döndüğünde kilit otomatik yenilenir.
- **PWA & Çevrimdışı Destek:** `manifest.webmanifest` ve `sw.js` alt yol (`./`) uyumludur.
- **Zaman Simülasyonu (Test Modu):** Ayarlar ve Ebeveyn ekranından gün/saat değiştirerek tüm geçişler anında test edilebilir.

## Yerel Geliştirme

```bash
npm install
npm run dev
```

## Test ve Build

```bash
npm test
npm run build
```

## GitHub Pages Yayınlama

Depo ayarlarında **Settings → Pages → Source: GitHub Actions** seçildiğinde `.github/workflows/deploy.yml` her `main` push işleminde testleri çalıştırır, repo adına göre `BASE_PATH` ayarlar ve uygulamayı otomatik yayınlar.
