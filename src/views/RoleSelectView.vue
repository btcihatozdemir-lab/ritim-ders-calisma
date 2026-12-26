<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAppState } from '../composables/useAppState.js'
import { verifyParentPin } from '../services/syncService.js'
import Icons from '../components/Icons.vue'

const router = useRouter()
const iconUrl = `${import.meta.env.BASE_URL}icon.svg`
const {
  isSupabaseConfigured,
  parentVerified,
  setRole,
  setParentVerified,
} = useAppState()

// Supabase bağlıysa #/rol-sec ebeveyn PIN'i ile kilitlenir (yabancılar göremez/değiştiremez).
const unlocked = ref(!isSupabaseConfigured || parentVerified.value)
const pinInput = ref('')
const pinBusy = ref(false)
const pinError = ref('')
const pinSetupMode = ref(false)

async function submitPin() {
  if (!pinInput.value.trim()) return
  pinBusy.value = true
  pinError.value = ''
  try {
    const res = await verifyParentPin(
      pinInput.value.trim(),
      undefined,
      pinSetupMode.value ? 'set-pin' : 'verify'
    )
    if (res?.ok && res.token) {
      setParentVerified(true, res.token)
      unlocked.value = true
      pinInput.value = ''
    } else if (res?.needsSetup) {
      pinSetupMode.value = true
      pinError.value = 'Henüz ebeveyn PIN tanımlanmamış. Tekrar basarak ilk PIN’inizi oluşturabilirsiniz.'
    } else {
      pinError.value = res?.error || 'Hatalı PIN.'
    }
  } finally {
    pinBusy.value = false
  }
}

function chooseRole(role) {
  setRole(role)
  if (role === 'grade7') router.push('/kokpit/grade7')
  else if (role === 'grade3') router.push('/kokpit/grade3')
  else router.push('/ebeveyn')
}
</script>

<template>
  <div class="min-h-screen theme-dark flex flex-col items-center justify-center p-4 sm:p-6">
    <!-- PIN Kapısı: Supabase bağlıysa dışarıdan açan kişi rol ekranını göremez -->
    <div
      v-if="!unlocked"
      class="w-full max-w-sm rounded-3xl p-7 bg-slate-900/90 border border-slate-700/80 shadow-2xl text-center space-y-5"
    >
      <img :src="iconUrl" alt="Ritim" class="w-16 h-16 mx-auto rounded-2xl shadow-lg" />
      <div>
        <h1 class="text-2xl font-extrabold text-white tracking-tight">Ritim • Aile Girişi</h1>
        <p class="text-xs text-slate-300 mt-1.5">
          Bu ekran yalnızca ebeveyn kurulumu içindir. Devam etmek için 4–8 haneli aile PIN’ini girin.
        </p>
      </div>

      <form @submit.prevent="submitPin" class="space-y-3">
        <input
          v-model="pinInput"
          type="password"
          inputmode="numeric"
          pattern="\d{4,8}"
          maxlength="8"
          :disabled="pinBusy"
          placeholder="••••"
          class="w-full text-center tracking-[0.4em] text-2xl font-bold rounded-2xl bg-slate-950/80 border border-slate-600 focus:border-amber-400 outline-none px-4 py-3 text-white tabular-nums"
        />
        <button
          type="submit"
          :disabled="pinBusy"
          class="w-full rounded-2xl py-3 text-sm font-extrabold bg-amber-400 hover:bg-amber-300 text-slate-950 transition cursor-pointer disabled:opacity-50"
        >
          {{ pinBusy ? 'Kontrol ediliyor...' : (pinSetupMode ? 'PIN Oluştur & Devam Et' : 'Giriş Yap') }}
        </button>
      </form>

      <p v-if="pinError" class="text-xs font-semibold text-rose-300 bg-rose-500/15 border border-rose-400/30 rounded-xl px-3 py-2">
        {{ pinError }}
      </p>
    </div>

    <!-- Doğrulanmış Ebeveyn Cihaz Rolü Seçimi -->
    <div v-else class="w-full max-w-4xl">
      <div class="text-center mb-8">
        <div class="inline-flex items-center gap-2 rounded-full bg-sky-500/15 border border-sky-400/30 px-4 py-1.5 text-xs font-bold tracking-wider uppercase text-sky-300 mb-4">
          <Icons name="clock" :size="14" />
          <span>Ritim • Aile Programı</span>
        </div>
        <h1 class="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
          Bu cihazı kim kullanacak?
        </h1>
        <p class="mt-2.5 text-sm sm:text-base text-slate-300 max-w-xl mx-auto">
          Seçiminiz bu cihazda kalıcı olarak kaydedilir. Öğrenci cihazlarında Ebeveyn sekmesi gizlenir.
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
          <span class="text-[11px] font-bold uppercase tracking-wider text-indigo-300">Önizleme & Yönetim</span>
          <h2 class="text-xl font-bold text-white mt-1">Ebeveyn Modu</h2>
          <p class="text-sm text-slate-300 mt-2 leading-relaxed flex-1">
            Her iki çocuğun canlı durumunu takip et, +20 dk tampon ve sabah alarmlarını yönet.
          </p>
          <div class="mt-5 inline-flex items-center gap-2 text-sm font-bold text-indigo-300">
            <span>Panele Geç</span>
            <span aria-hidden="true">→</span>
          </div>
        </button>
      </div>
    </div>
  </div>
</template>
