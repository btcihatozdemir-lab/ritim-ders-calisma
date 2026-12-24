<script setup>
import { computed } from 'vue'
import { formatCountdown } from '../utils/timeEngine.js'
import Icons from './Icons.vue'

const props = defineProps({
  blockInfo: { type: Object, required: true },
  theme: { type: String, default: 'dark' }, // 'dark' | 'pastel'
  isQuiet: { type: Boolean, default: false },
  currentTimeLabel: { type: String, default: '' },
})

const radius = 112
const circumference = 2 * Math.PI * radius

const dashOffset = computed(() => {
  const p = Math.min(1, Math.max(0, props.blockInfo.progress || 0))
  return circumference * (1 - p)
})

const countdownText = computed(() => formatCountdown(props.blockInfo.remainingSeconds || 0))

const statusLabel = computed(() => {
  if (props.isQuiet) return 'Tam Sessizlik • Ay Işığı Modu'
  if (props.blockInfo.mode === 'active') return 'Şu Anki Blok'
  if (props.blockInfo.mode === 'upcoming') return 'Sıradaki Bloğa Kalan'
  return 'Günlük Program Tamamlandı'
})

const ringColors = computed(() => {
  if (props.isQuiet) {
    return { track: 'rgba(99, 102, 241, 0.2)', stroke: '#818cf8' }
  }
  if (props.theme === 'pastel') {
    return { track: 'rgba(251, 146, 60, 0.2)', stroke: '#f59e0b' }
  }
  return { track: 'rgba(56, 189, 248, 0.16)', stroke: '#38bdf8' }
})
</script>

<template>
  <div
    class="relative rounded-3xl p-5 sm:p-6 transition-all duration-500 border"
    :class="[
      isQuiet
        ? 'bg-indigo-950/50 border-indigo-400/20 text-indigo-100'
        : theme === 'pastel'
          ? 'bg-white/85 border-amber-200/80 shadow-lg shadow-amber-100/60 text-slate-700'
          : 'bg-slate-900/80 border-slate-700/70 shadow-xl shadow-slate-950/50 text-slate-100'
    ]"
  >
    <div class="flex flex-col items-center">
      <!-- Üst durum etiketi -->
      <div
        class="inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-xs font-semibold tracking-wide uppercase mb-4"
        :class="[
          isQuiet
            ? 'bg-indigo-500/20 text-indigo-200'
            : theme === 'pastel'
              ? 'bg-amber-100 text-amber-800'
              : 'bg-sky-500/15 text-sky-300'
        ]"
      >
        <Icons :name="isQuiet ? 'moon' : 'clock'" :size="14" />
        <span>{{ statusLabel }}</span>
        <span class="opacity-60">• {{ currentTimeLabel }}</span>
      </div>

      <!-- Büyük Dairesel Sayaç -->
      <div class="relative w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center">
        <svg class="w-full h-full -rotate-90" viewBox="0 0 260 260">
          <circle
            cx="130"
            cy="130"
            :r="radius"
            fill="none"
            :stroke="ringColors.track"
            stroke-width="16"
          />
          <circle
            cx="130"
            cy="130"
            :r="radius"
            fill="none"
            :stroke="ringColors.stroke"
            stroke-width="16"
            stroke-linecap="round"
            :stroke-dasharray="circumference"
            :stroke-dashoffset="dashOffset"
            class="transition-all duration-700 ease-out"
          />
        </svg>

        <div class="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
          <p
            v-if="blockInfo.active"
            class="text-xs font-medium opacity-75 mb-1"
          >
            {{ blockInfo.active.start }} – {{ blockInfo.active.end }}
          </p>
          <p
            v-else-if="blockInfo.next"
            class="text-xs font-medium opacity-75 mb-1"
          >
            Başlangıç: {{ blockInfo.next.start }}
          </p>

          <div
            class="tabular-nums font-bold tracking-tight leading-none"
            :class="[
              countdownText.length > 5 ? 'text-4xl sm:text-5xl' : 'text-5xl sm:text-6xl'
            ]"
          >
            {{ countdownText }}
          </div>

          <p class="mt-3 text-sm sm:text-base font-semibold line-clamp-2">
            {{
              blockInfo.active
                ? blockInfo.active.title
                : blockInfo.next
                  ? blockInfo.next.title
                  : 'Tebrikler! Bugün bitti.'
            }}
          </p>
          <p
            v-if="blockInfo.active?.detail"
            class="mt-1 text-xs opacity-70 line-clamp-2"
          >
            {{ blockInfo.active.detail }}
          </p>
        </div>
      </div>

      <!-- Sıradaki Görev Kutusu -->
      <div
        class="mt-5 w-full rounded-2xl px-4 py-3 flex items-center justify-between gap-3 border"
        :class="[
          isQuiet
            ? 'bg-indigo-900/30 border-indigo-400/20'
            : theme === 'pastel'
              ? 'bg-amber-50/90 border-amber-200/70'
              : 'bg-slate-800/70 border-slate-700/60'
        ]"
      >
        <div class="min-w-0">
          <p class="text-[11px] font-semibold uppercase tracking-wider opacity-65">
            Sıradaki Görev
          </p>
          <p v-if="blockInfo.next" class="text-sm font-semibold truncate">
            {{ blockInfo.next.title }}
          </p>
          <p v-else class="text-sm font-medium opacity-75">
            Bugün için sıradaki blok yok
          </p>
        </div>
        <span
          v-if="blockInfo.next"
          class="shrink-0 rounded-xl px-2.5 py-1 text-xs font-bold tabular-nums"
          :class="[
            isQuiet
              ? 'bg-indigo-500/25 text-indigo-200'
              : theme === 'pastel'
                ? 'bg-violet-100 text-violet-800'
                : 'bg-sky-500/20 text-sky-300'
          ]"
        >
          {{ blockInfo.next.start }}–{{ blockInfo.next.end }}
        </span>
      </div>
    </div>
  </div>
</template>
