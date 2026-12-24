<script setup>
import { useRouter } from 'vue-router'
import { useAppState } from '../composables/useAppState.js'
import Icons from '../components/Icons.vue'

const router = useRouter()
const { setRole } = useAppState()

function chooseRole(role) {
  setRole(role)
  if (role === 'grade7') router.push('/kokpit/grade7')
  else if (role === 'grade3') router.push('/kokpit/grade3')
  else router.push('/ebeveyn')
}
</script>

<template>
  <div class="min-h-screen theme-dark flex flex-col items-center justify-center p-4 sm:p-6">
    <div class="w-full max-w-4xl">
      <div class="text-center mb-8">
        <div class="inline-flex items-center gap-2 rounded-full bg-sky-500/15 border border-sky-400/30 px-4 py-1.5 text-xs font-bold tracking-wider uppercase text-sky-300 mb-4">
          <Icons name="clock" :size="14" />
          <span>Ritim • Çevrimdışı Aile Programı</span>
        </div>
        <h1 class="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
          Bu cihazı kim kullanacak?
        </h1>
        <p class="mt-2.5 text-sm sm:text-base text-slate-300 max-w-xl mx-auto">
          Seçiminiz bu cihazda kalıcı olarak kaydedilir. İstediğiniz zaman Ayarlar veya Ebeveyn Modu üzerinden profil değiştirebilirsiniz.
        </p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
        <!-- 7. Sınıf LGS -->
        <button
          type="button"
          @click="chooseRole('grade7')"
          class="group rounded-3xl p-6 text-left bg-slate-900/90 border border-slate-700 hover:border-sky-400 hover:bg-slate-900 transition shadow-xl flex flex-col cursor-pointer"
        >
          <div class="w-12 h-12 rounded-2xl bg-sky-500/20 text-sky-300 flex items-center justify-center mb-4 group-hover:scale-105 transition">
            <Icons name="zap" :size="24" />
          </div>
          <span class="text-[11px] font-bold uppercase tracking-wider text-sky-400">Oğlum • Koyu Odak Teması</span>
          <h2 class="text-xl font-bold text-white mt-1">7. Sınıf LGS Kokpiti</h2>
          <p class="text-sm text-slate-300 mt-2 leading-relaxed flex-1">
            40 dk Ders / 10 dk Mola kronometresi, XP kazanımı, haftalık 620+ soru takibi ve 22:05 Gün Sonu ROTA.
          </p>
          <div class="mt-5 inline-flex items-center gap-2 text-sm font-bold text-sky-300">
            <span>Kokpiti Aç</span>
            <span aria-hidden="true">→</span>
          </div>
        </button>

        <!-- 3. Sınıf Yıldız -->
        <button
          type="button"
          @click="chooseRole('grade3')"
          class="group rounded-3xl p-6 text-left bg-gradient-to-br from-amber-50 via-violet-50 to-emerald-50 border border-amber-200 hover:border-amber-400 transition shadow-xl flex flex-col cursor-pointer text-slate-800"
        >
          <div class="w-12 h-12 rounded-2xl bg-amber-300/60 text-amber-800 flex items-center justify-center mb-4 group-hover:scale-105 transition">
            <Icons name="star" :size="24" />
          </div>
          <span class="text-[11px] font-bold uppercase tracking-wider text-amber-700">Kızım • Pastel Tema</span>
          <h2 class="text-xl font-bold text-slate-900 mt-1">3. Sınıf Yıldız Ekranı</h2>
          <p class="text-sm text-slate-600 mt-2 leading-relaxed flex-1">
            20 dk Odak / 5-10 dk Hareketli Mola, Yıldız ⭐ kazanımı, Judo günleri ve 20:30 Gün Sonu ROTA.
          </p>
          <div class="mt-5 inline-flex items-center gap-2 text-sm font-bold text-amber-700">
            <span>Ekranı Aç</span>
            <span aria-hidden="true">→</span>
          </div>
        </button>

        <!-- Ebeveyn Modu -->
        <button
          type="button"
          @click="chooseRole('parent')"
          class="group rounded-3xl p-6 text-left bg-slate-800/80 border border-slate-600 hover:border-indigo-400 transition shadow-xl flex flex-col cursor-pointer"
        >
          <div class="w-12 h-12 rounded-2xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center mb-4 group-hover:scale-105 transition">
            <Icons name="users" :size="24" />
          </div>
          <span class="text-[11px] font-bold uppercase tracking-wider text-indigo-300">Önizleme & Test</span>
          <h2 class="text-xl font-bold text-white mt-1">Ebeveyn Modu</h2>
          <p class="text-sm text-slate-300 mt-2 leading-relaxed flex-1">
            Her iki çocuğun haftalık programını incele, profil değiştir, +20 dk tampon ve saat simülasyonunu test et.
          </p>
          <div class="mt-5 inline-flex items-center gap-2 text-sm font-bold text-indigo-300">
            <span>Panele Geç</span>
            <span aria-hidden="true">→</span>
          </div>
        </button>
      </div>

      <p class="mt-6 text-center text-xs text-slate-400">
        Ortak kurallar: Akşam yemeği 18:30 (Salı 19:00) • 20:00–20:30 Tam Sessizlik • Pzt–Per sıfır eğlence ekranı
      </p>
    </div>
  </div>
</template>
