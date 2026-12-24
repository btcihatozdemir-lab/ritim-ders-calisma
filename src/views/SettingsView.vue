<script setup>
import { useRouter } from 'vue-router'
import { useAppState } from '../composables/useAppState.js'
import { DAY_ORDER, DAY_NAMES } from '../data/seedSchedule.js'
import BottomNav from '../components/BottomNav.vue'
import Icons from '../components/Icons.vue'

const router = useRouter()
const {
  state,
  formattedClock,
  quietModeActive,
  setRole,
  toggleSound,
  toggleBuffer,
  setForceDarkTheme,
  setSimulation,
  resetAllData,
} = useAppState()

function switchRole(role) {
  setRole(role)
  if (role === 'grade7') router.push('/kokpit/grade7')
  else if (role === 'grade3') router.push('/kokpit/grade3')
  else router.push('/ebeveyn')
}

function handleReset() {
  if (window.confirm('Tüm yerel kayıtlar (XP, Yıldız, tamamlanan bloklar ve ayarlar) sıfırlanacak. Emin misiniz?')) {
    resetAllData()
    router.push('/rol-sec')
  }
}
</script>

<template>
  <div class="min-h-screen theme-parent pb-24">
    <div class="max-w-3xl mx-auto px-4 pt-5 sm:pt-7 space-y-5">
      <header>
        <span class="text-xs font-bold uppercase tracking-wider text-indigo-600">Sistem & Test</span>
        <h1 class="text-2xl font-extrabold text-slate-900 mt-0.5">Ayarlar</h1>
        <p class="text-sm text-slate-600">
          Şu anki saat: <span class="font-bold tabular-nums">{{ formattedClock }}</span>
          <span v-if="state.simulation.enabled" class="ml-1 text-fuchsia-700 font-semibold">(Simülasyon)</span>
          <span v-if="quietModeActive" class="ml-2 rounded-full bg-indigo-100 text-indigo-800 px-2 py-0.5 text-xs font-bold">Tam Sessizlik</span>
        </p>
      </header>

      <!-- Cihaz Profili -->
      <section class="rounded-3xl p-5 bg-white border border-slate-200 shadow-sm space-y-3">
        <h2 class="text-sm font-bold text-slate-900">Cihaz Profili</h2>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            @click="switchRole('grade7')"
            class="rounded-2xl p-3 text-left border transition cursor-pointer"
            :class="state.role === 'grade7' ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'"
          >
            <div class="text-xs font-bold">7. Sınıf LGS</div>
            <div class="text-[11px] opacity-75">Koyu tema • XP</div>
          </button>
          <button
            type="button"
            @click="switchRole('grade3')"
            class="rounded-2xl p-3 text-left border transition cursor-pointer"
            :class="state.role === 'grade3' ? 'bg-amber-300 text-slate-900 border-amber-400' : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'"
          >
            <div class="text-xs font-bold">3. Sınıf Yıldız</div>
            <div class="text-[11px] opacity-75">Pastel tema • Yıldız</div>
          </button>
          <button
            type="button"
            @click="switchRole('parent')"
            class="rounded-2xl p-3 text-left border transition cursor-pointer"
            :class="state.role === 'parent' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'"
          >
            <div class="text-xs font-bold">Ebeveyn Modu</div>
            <div class="text-[11px] opacity-75">Önizleme & Yönetim</div>
          </button>
        </div>
      </section>

      <!-- Ses & Tampon -->
      <section class="rounded-3xl p-5 bg-white border border-slate-200 shadow-sm space-y-4">
        <div class="flex items-center justify-between gap-4">
          <div>
            <h2 class="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Icons :name="state.soundEnabled ? 'volume' : 'volume-off'" :size="16" />
              Türkçe Sesli Alarmlar & Melodi
            </h2>
            <p class="text-xs text-slate-500">20:00–20:30 arasında bu ayar açık olsa bile tüm sesler otomatik susar.</p>
          </div>
          <button
            type="button"
            @click="toggleSound"
            class="rounded-full px-4 py-1.5 text-xs font-bold transition cursor-pointer shrink-0"
            :class="state.soundEnabled ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-700'"
          >
            {{ state.soundEnabled ? 'AÇIK' : 'KAPALI' }}
          </button>
        </div>

        <hr class="border-slate-100" />

        <div class="flex items-center justify-between gap-4">
          <div>
            <h2 class="text-sm font-bold text-slate-900">Yerel +20 dk Ufaklık Tamponu</h2>
            <p class="text-xs text-slate-500">18:30 sonrası blokları +20 dk kaydırır. 20:00–20:30 sessiz penceresi sabit kalır.</p>
          </div>
          <button
            type="button"
            @click="toggleBuffer"
            class="rounded-full px-4 py-1.5 text-xs font-bold transition cursor-pointer shrink-0"
            :class="state.bufferEnabled ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-700'"
          >
            {{ state.bufferEnabled ? 'AÇIK' : 'KAPALI' }}
          </button>
        </div>

        <hr class="border-slate-100" />

        <div class="flex items-center justify-between gap-4">
          <div>
            <h2 class="text-sm font-bold text-slate-900">Sürekli Koyu Tema</h2>
            <p class="text-xs text-slate-500">Açıldığında öğrenci kokpiti gün boyu göz yormayan koyu temada çalışır.</p>
          </div>
          <button
            type="button"
            @click="setForceDarkTheme(!state.forceDarkTheme)"
            class="rounded-full px-4 py-1.5 text-xs font-bold transition cursor-pointer shrink-0"
            :class="state.forceDarkTheme ? 'bg-slate-900 text-white' : 'bg-slate-200 text-slate-700'"
          >
            {{ state.forceDarkTheme ? 'AÇIK' : 'KAPALI' }}
          </button>
        </div>
      </section>

      <!-- Zaman Simülasyonu (Test Modu) -->
      <section class="rounded-3xl p-5 bg-white border border-slate-200 shadow-sm space-y-4">
        <div class="flex items-center justify-between gap-4">
          <div>
            <h2 class="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Icons name="clock" :size="16" />
              Zaman Simülasyonu (Test Modu)
            </h2>
            <p class="text-xs text-slate-500">Tüm geçişleri, 19:58 uyarısını ve 20:00 ay ışığı modunu anında test edin.</p>
          </div>
          <button
            type="button"
            @click="setSimulation({ enabled: !state.simulation.enabled })"
            class="rounded-full px-4 py-1.5 text-xs font-bold transition cursor-pointer shrink-0"
            :class="state.simulation.enabled ? 'bg-fuchsia-600 text-white' : 'bg-slate-200 text-slate-700'"
          >
            {{ state.simulation.enabled ? 'AKTİF' : 'KAPALI' }}
          </button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label class="block">
            <span class="text-xs font-semibold text-slate-600">Gün Seç</span>
            <select
              :value="state.simulation.dayIndex"
              @change="setSimulation({ enabled: true, dayIndex: Number($event.target.value) })"
              class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option v-for="d in DAY_ORDER" :key="d" :value="d">{{ DAY_NAMES[d] }}</option>
            </select>
          </label>

          <label class="block">
            <span class="text-xs font-semibold text-slate-600">Saat Seç (HH:MM)</span>
            <input
              type="time"
              :value="state.simulation.time"
              @input="setSimulation({ enabled: true, time: $event.target.value })"
              class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white tabular-nums"
            />
          </label>
        </div>

        <div class="flex flex-wrap gap-2">
          <button type="button" @click="setSimulation({ enabled: true, time: '08:00' })" class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-100 hover:bg-amber-200 text-amber-900 cursor-pointer">08:00 (Sabah)</button>
          <button type="button" @click="setSimulation({ enabled: true, time: '16:35' })" class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 cursor-pointer">16:35</button>
          <button type="button" @click="setSimulation({ enabled: true, time: '19:20' })" class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 cursor-pointer">19:20</button>
          <button type="button" @click="setSimulation({ enabled: true, time: '19:58' })" class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-100 hover:bg-amber-200 text-amber-900 cursor-pointer">19:58 (Uyarı)</button>
          <button type="button" @click="setSimulation({ enabled: true, time: '20:00' })" class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-100 hover:bg-indigo-200 text-indigo-900 cursor-pointer">20:00 (Sessiz)</button>
          <button type="button" @click="setSimulation({ enabled: true, time: '20:30' })" class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-100 hover:bg-emerald-200 text-emerald-900 cursor-pointer">20:30 (Bitiş)</button>
          <button type="button" @click="setSimulation({ enabled: true, time: '21:20' })" class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 text-white cursor-pointer">21:20 (3.s Uyku)</button>
          <button type="button" @click="setSimulation({ enabled: true, time: '22:06' })" class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-sky-100 hover:bg-sky-200 text-sky-900 cursor-pointer">22:06 (ROTA)</button>
          <button type="button" @click="setSimulation({ enabled: true, time: '22:35' })" class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 text-white cursor-pointer">22:35 (7.s Uyku)</button>
        </div>
      </section>

      <!-- Yerel Veri Sıfırlama -->
      <section class="rounded-3xl p-5 bg-white border border-rose-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-sm font-bold text-rose-700">Yerel Verileri Sıfırla</h2>
          <p class="text-xs text-slate-500">localStorage üzerindeki tüm kayıtlar silinir ve ilk kurulum ekranına dönülür.</p>
        </div>
        <button
          type="button"
          @click="handleReset"
          class="rounded-2xl px-4 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white transition cursor-pointer"
        >
          Tümünü Sıfırla
        </button>
      </section>
    </div>

    <BottomNav :role="state.role" theme="parent" :is-quiet="false" />
  </div>
</template>
