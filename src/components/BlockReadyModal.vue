<script setup>
import { computed } from 'vue'
import { formatCountdown } from '../utils/timeEngine.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  block: { type: Object, default: null },
  remainingSeconds: { type: Number, default: 0 },
  theme: { type: String, default: 'dark' },
  rewardLabel: { type: String, default: '+5 XP' },
})

const emit = defineEmits(['ready'])

const isPastel = computed(() => props.theme === 'pastel')

const guidanceText = computed(() => {
  const b = props.block
  if (!b) return 'Masada kalemin, defterin hazırsa başlayalım!'
  if (b.category === 'questions') {
    return 'Masada kalemin ve çözüm kağıdın hazır olsun. Süre arka planda başladı; çözdüğün soru, doğru ve yanlış sayılarını hemen alttaki panele girebilirsin.'
  }
  if (b.category === 'reading') {
    return 'Kitabını aç ve sessizce okumaya başla. Bitince kitap adını, okuduğun sayfa sayısını ve yeni kelimeleri panele kaydedeceksin.'
  }
  if (b.category === 'exam') {
    return 'Deneme süren başladı. Optik ve kalemin hazır olsun; bitince sonuçlarını panele ekle.'
  }
  return b.detail || 'Bu zaman dilimi başladı. Hazırsan düğmeye dokun ve odaklan!'
})
</script>

<template>
  <transition
    enter-active-class="transition duration-300 ease-out"
    enter-from-class="opacity-0 scale-95"
    enter-to-class="opacity-100 scale-100"
    leave-active-class="transition duration-200 ease-in"
    leave-from-class="opacity-100 scale-100"
    leave-to-class="opacity-0 scale-95"
  >
    <div
      v-if="open && block"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md"
      :class="isPastel ? 'bg-pink-950/55' : 'bg-slate-950/85'"
    >
      <div
        class="w-full max-w-md rounded-3xl p-6 sm:p-7 border shadow-2xl text-center space-y-5"
        :class="[
          isPastel
            ? 'bg-white border-pink-200 text-rose-950 shadow-pink-900/20'
            : 'bg-slate-900 border-sky-400/35 text-slate-100 shadow-slate-950/80'
        ]"
      >
        <div
          class="inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider"
          :class="isPastel ? 'bg-pink-100 text-pink-700' : 'bg-sky-500/20 text-sky-300'"
        >
          <span>⏱️ {{ block.start }} – {{ block.end }}</span>
          <span class="opacity-60">•</span>
          <span class="tabular-nums">{{ formatCountdown(remainingSeconds) }}</span>
        </div>

        <div class="space-y-2">
          <div class="text-4xl">🚀</div>
          <h2 class="text-xl sm:text-2xl font-extrabold leading-tight">
            {{ block.title }}
          </h2>
          <p class="text-sm opacity-80 leading-relaxed">
            {{ guidanceText }}
          </p>
        </div>

        <div
          class="rounded-2xl px-4 py-2.5 text-xs font-semibold border"
          :class="isPastel ? 'bg-pink-50 border-pink-200 text-pink-900' : 'bg-slate-800/80 border-slate-700 text-slate-300'"
        >
          Süre arka planda akıyor — hazır olduğunda başlat! ({{ rewardLabel }})
        </div>

        <button
          type="button"
          @click="emit('ready', block)"
          class="w-full rounded-2xl py-4 text-base font-extrabold shadow-lg transition active:scale-95 cursor-pointer"
          :class="
            isPastel
              ? 'bg-pink-500 hover:bg-pink-600 text-white shadow-pink-200'
              : 'bg-sky-400 hover:bg-sky-300 text-slate-950 shadow-sky-900/40'
          "
        >
          Ben Hazırım, Başlıyorum! ✓
        </button>
      </div>
    </div>
  </transition>
</template>
