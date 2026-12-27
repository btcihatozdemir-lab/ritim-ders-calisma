<script setup>
import { computed } from 'vue'
import { formatCountdown } from '../utils/timeEngine.js'
import Icons from './Icons.vue'

const props = defineProps({
  blockInfo: { type: Object, required: true },
  theme: { type: String, default: 'dark' }, // 'dark' | 'pastel'
  isQuiet: { type: Boolean, default: false },
  currentTimeLabel: { type: String, default: '' },
  activeAccess: { type: Object, default: null },
  isCompleted: { type: Boolean, default: false },
  isParentApproved: { type: Boolean, default: false },
})

const emit = defineEmits(['toggle-complete'])

const radius = 38
const circumference = 2 * Math.PI * radius

const dashOffset = computed(() => {
  const p = Math.min(1, Math.max(0, props.blockInfo.progress || 0))
  return circumference * (1 - p)
})

const countdownText = computed(() => formatCountdown(props.blockInfo.remainingSeconds || 0))

const statusLabel = computed(() => {
  if (props.isQuiet) return 'Tam Sessizlik'
  if (props.blockInfo.mode === 'active') return 'Şu An Yapman Gereken'
  if (props.blockInfo.mode === 'upcoming') return 'Sıradaki Görev'
  return 'Bugün Tamamlandı'
})

const ringColors = computed(() => {
  if (props.isQuiet) {
    return { track: 'rgba(129, 140, 248, 0.25)', stroke: '#818cf8' }
  }
  if (props.theme === 'pastel') {
    return { track: 'rgba(244, 114, 182, 0.22)', stroke: '#ec4899' }
  }
  return { track: 'rgba(56, 189, 248, 0.18)', stroke: '#38bdf8' }
})

const canApproveNow = computed(() => {
  if (!props.blockInfo.active) return false
  if (props.isCompleted || props.isParentApproved) return false
  return Boolean(props.activeAccess?.canComplete)
})

const approveButtonLabel = computed(() => {
  if (props.isParentApproved) return 'Ebeveyn Onaylı ✓'
  if (props.isCompleted) return 'Tamamlandı ✓'
  if (props.activeAccess?.status === 'locked_parent_only') return 'Ebeveyn Onaylar'
  if (props.activeAccess?.status === 'locked_duration') {
    return props.activeAccess.label || 'Son 5 dk açılacak'
  }
  if (props.activeAccess?.status === 'locked_past') return 'Ebeveyn Onayı Bekliyor'
  if (props.activeAccess?.canComplete) return 'Bu Saati Onayla ✓'
  return 'Onay Kilitli'
})
</script>

<template>
  <div
    class="rounded-3xl p-3.5 sm:p-4 transition-all duration-500 border backdrop-blur-md shadow-xl"
    :class="[
      isQuiet
        ? 'bg-indigo-950/90 border-indigo-400/35 text-indigo-100'
        : theme === 'pastel'
          ? 'bg-white/95 border-pink-200 shadow-pink-100/80 text-rose-950'
          : 'bg-slate-900/95 border-slate-700/85 shadow-slate-950/70 text-slate-100'
    ]"
  >
    <div class="flex flex-wrap sm:flex-nowrap items-center gap-3 sm:gap-4">
      <!-- Kompakt Dairesel Sayaç -->
      <div class="relative w-20 h-20 sm:w-24 sm:h-24 shrink-0 flex items-center justify-center">
        <svg class="w-full h-full -rotate-90" viewBox="0 0 92 92">
          <circle
            cx="46"
            cy="46"
            :r="radius"
            fill="none"
            :stroke="ringColors.track"
            stroke-width="8"
          />
          <circle
            cx="46"
            cy="46"
            :r="radius"
            fill="none"
            :stroke="ringColors.stroke"
            stroke-width="8"
            stroke-linecap="round"
            :stroke-dasharray="circumference"
            :stroke-dashoffset="dashOffset"
            class="transition-all duration-700 ease-out"
          />
        </svg>
        <div class="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span
            class="tabular-nums font-extrabold tracking-tight leading-none"
            :class="countdownText.length > 5 ? 'text-xs sm:text-sm' : 'text-base sm:text-lg'"
          >
            {{ countdownText }}
          </span>
          <span class="text-[9px] uppercase tracking-wider opacity-60 mt-0.5 tabular-nums">
            {{ currentTimeLabel.slice(0, 5) }}
          </span>
        </div>
      </div>

      <!-- Ortadaki Net Görev Açıklaması -->
      <div class="min-w-0 flex-1 space-y-0.5">
        <div class="flex flex-wrap items-center gap-1.5">
          <span
            class="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide"
            :class="[
              isQuiet
                ? 'bg-indigo-500/25 text-indigo-200'
                : theme === 'pastel'
                  ? 'bg-pink-100 text-pink-700'
                  : 'bg-sky-500/20 text-sky-300'
            ]"
          >
            <Icons :name="isQuiet ? 'moon' : 'clock'" :size="11" />
            <span>{{ statusLabel }}</span>
          </span>
          <span
            v-if="blockInfo.active"
            class="text-[11px] font-bold tabular-nums opacity-70"
          >
            {{ blockInfo.active.start }} – {{ blockInfo.active.end }}
          </span>
          <span
            v-else-if="blockInfo.next"
            class="text-[11px] font-bold tabular-nums opacity-70"
          >
            Başlangıç: {{ blockInfo.next.start }}
          </span>
        </div>

        <h2 class="text-sm sm:text-base font-extrabold leading-snug line-clamp-2">
          {{
            blockInfo.active
              ? blockInfo.active.title
              : blockInfo.next
                ? `Hazırlan: ${blockInfo.next.title}`
                : 'Tebrikler! Bugünün programı tamamlandı.'
          }}
        </h2>

        <p
          v-if="blockInfo.active?.detail"
          class="text-xs opacity-80 leading-snug line-clamp-2"
        >
          {{ blockInfo.active.detail }}
        </p>
        <p
          v-else-if="blockInfo.next"
          class="text-[11px] opacity-70 truncate"
        >
          Sonraki: <strong>{{ blockInfo.next.title }}</strong> ({{ blockInfo.next.start }}–{{ blockInfo.next.end }})
        </p>
      </div>

      <!-- O Saate Ait Onay Butonu (yalnızca son 5 dk'da açılır; yatma ebeveyne ait) -->
      <div v-if="blockInfo.active" class="w-full sm:w-auto shrink-0 flex flex-col items-stretch sm:items-end gap-1">
        <button
          type="button"
          :disabled="!canApproveNow"
          @click="canApproveNow && emit('toggle-complete', blockInfo.active)"
          class="rounded-2xl px-4 py-2.5 text-xs font-extrabold transition flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
          :class="[
            isCompleted || isParentApproved
              ? 'bg-emerald-500 text-white shadow-sm'
              : canApproveNow
                ? theme === 'pastel' && !isQuiet
                  ? 'bg-pink-500 hover:bg-pink-600 text-white shadow-md shadow-pink-200'
                  : 'bg-sky-400 hover:bg-sky-300 text-slate-950 shadow-md'
                : isQuiet
                  ? 'bg-indigo-900/70 text-indigo-300 border border-indigo-400/25 opacity-80'
                  : theme === 'pastel'
                    ? 'bg-pink-50 text-pink-400 border border-pink-200 opacity-90'
                    : 'bg-slate-800 text-slate-400 border border-slate-700 opacity-90'
          ]"
        >
          <Icons :name="isCompleted || isParentApproved || canApproveNow ? 'check' : 'clock'" :size="14" />
          <span>{{ approveButtonLabel }}</span>
        </button>
        <span
          v-if="blockInfo.next && !isCompleted && !canApproveNow"
          class="text-[10px] opacity-65 text-center sm:text-right truncate max-w-[200px]"
        >
          Sonra: {{ blockInfo.next.start }} {{ blockInfo.next.title }}
        </span>
      </div>
    </div>
  </div>
</template>
