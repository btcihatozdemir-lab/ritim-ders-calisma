<script setup>
import { ref } from 'vue'

const props = defineProps({
  ringing: { type: Boolean, default: false },
  showPrepCard: { type: Boolean, default: false },
  profileId: { type: String, default: 'grade7' },
  morningNote: { type: String, default: '' },
  morningItems: { type: Array, default: () => ['💧 El-yüz & giyinme', '🍳 Kahvaltı', '🎒 Çanta kontrolü'] },
  snoozeUsed: { type: Boolean, default: false },
  theme: { type: String, default: 'dark' },
})

const emit = defineEmits(['wake-up', 'snooze', 'close-prep'])

const checked = ref({})
</script>

<template>
  <!-- Neşeli Uyanma Modalı -->
  <div
    v-if="ringing"
    class="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4"
  >
    <div class="w-full max-w-md rounded-3xl p-6 sm:p-8 text-center bg-gradient-to-br from-amber-100 via-yellow-50 to-sky-100 text-slate-900 shadow-2xl space-y-5">
      <div class="text-5xl">☀️</div>
      <div>
        <h2 class="text-2xl sm:text-3xl font-extrabold">Günaydın!</h2>
        <p class="text-sm text-slate-700 mt-1">Yeni bir güne neşeyle başlamaya hazır mısın?</p>
      </div>

      <div v-if="morningNote" class="rounded-2xl p-3.5 bg-white/80 border border-amber-300 text-sm font-medium text-slate-800">
        <span class="text-[10px] font-bold uppercase tracking-wider text-amber-700 block mb-0.5">Ebeveynin Sabah Notu</span>
        {{ morningNote }}
      </div>

      <div class="space-y-2.5">
        <button
          type="button"
          @click="emit('wake-up')"
          class="w-full rounded-2xl py-3.5 text-base font-extrabold bg-amber-400 hover:bg-amber-500 text-slate-950 shadow-md transition cursor-pointer"
        >
          Günaydın! Uyandım ☀️ ({{ profileId === 'grade7' ? '+5 XP' : '+1 Yıldız' }})
        </button>

        <button
          v-if="!snoozeUsed"
          type="button"
          @click="emit('snooze')"
          class="w-full rounded-2xl py-2.5 text-xs font-bold bg-white/80 hover:bg-white border border-slate-300 text-slate-700 transition cursor-pointer"
        >
          5 dk daha 😴 (tek seferlik)
        </button>
      </div>
    </div>
  </div>

  <!-- 45 Dakikalık Baskısız Sabah Hazırlık Kartı (±1 kilidine tabi değildir) -->
  <div
    v-if="showPrepCard"
    class="rounded-3xl p-4 sm:p-5 border space-y-3"
    :class="theme === 'pastel' ? 'bg-amber-50/90 border-amber-200 text-slate-800' : 'bg-sky-950/60 border-sky-400/30 text-sky-100'"
  >
    <div class="flex items-start justify-between gap-2">
      <div>
        <span class="text-[10px] font-bold uppercase tracking-wider opacity-75">Sabah Hazırlık Kartı (45 dk • Baskısız)</span>
        <h3 class="text-sm font-bold mt-0.5">Günaydın Rutini</h3>
      </div>
      <button
        type="button"
        @click="emit('close-prep')"
        class="text-xs font-semibold opacity-70 hover:opacity-100 underline cursor-pointer"
      >
        Gizle
      </button>
    </div>

    <div v-if="morningNote" class="text-xs rounded-xl px-3 py-2 bg-white/10 border border-current/15">
      💌 {{ morningNote }}
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
      <label
        v-for="(item, idx) in morningItems"
        :key="idx"
        class="flex items-center gap-2 rounded-2xl px-3 py-2.5 border text-xs font-semibold cursor-pointer"
        :class="checked[idx] ? 'bg-emerald-500/20 border-emerald-400/40 line-through opacity-80' : theme === 'pastel' ? 'bg-white border-amber-200' : 'bg-slate-900/50 border-slate-700'"
      >
        <input v-model="checked[idx]" type="checkbox" class="w-4 h-4 accent-emerald-500" />
        <span>{{ item }}</span>
      </label>
    </div>
  </div>
</template>
