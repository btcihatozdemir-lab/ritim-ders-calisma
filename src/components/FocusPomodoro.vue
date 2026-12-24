<script setup>
import { ref, computed, watch, onUnmounted } from 'vue'
import { formatCountdown } from '../utils/timeEngine.js'
import Icons from './Icons.vue'

const props = defineProps({
  profile: { type: Object, required: true },
  isQuiet: { type: Boolean, default: false },
  wakeLockActive: { type: Boolean, default: false },
  wakeLockSupported: { type: Boolean, default: false },
  startSignal: { type: Number, default: 0 },
})

const emit = defineEmits(['running-change', 'session-complete', 'phase-announce'])

watch(
  () => props.startSignal,
  (val) => {
    if (val > 0) {
      phase.value = 'focus'
      remainingSec.value = props.profile.pomodoro.focusMinutes * 60
      startTimer()
    }
  }
)

const phase = ref('focus') // 'focus' | 'break'
const breakChoice = ref(props.profile.pomodoro.breakMinutes)
const remainingSec = ref(props.profile.pomodoro.focusMinutes * 60)
const isRunning = ref(false)
let intervalId = null

// Profil değişirse sayacı sıfırla
watch(
  () => props.profile.id,
  () => {
    stopTimer()
    phase.value = 'focus'
    breakChoice.value = props.profile.pomodoro.breakMinutes
    remainingSec.value = props.profile.pomodoro.focusMinutes * 60
  }
)

const isPastel = computed(() => props.profile.theme === 'pastel')

const totalPhaseSec = computed(() =>
  phase.value === 'focus'
    ? props.profile.pomodoro.focusMinutes * 60
    : breakChoice.value * 60
)

const progressPct = computed(() => {
  const total = Math.max(1, totalPhaseSec.value)
  return Math.min(100, Math.max(0, ((total - remainingSec.value) / total) * 100))
})

function startTimer() {
  if (isRunning.value) return
  isRunning.value = true
  emit('running-change', true)
  intervalId = setInterval(() => {
    if (remainingSec.value > 1) {
      remainingSec.value -= 1
    } else {
      remainingSec.value = 0
      handlePhaseFinish()
    }
  }, 1000)
}

function stopTimer() {
  if (intervalId) {
    clearInterval(intervalId)
    intervalId = null
  }
  if (isRunning.value) {
    isRunning.value = false
    emit('running-change', false)
  }
}

function toggleTimer() {
  if (isRunning.value) stopTimer()
  else startTimer()
}

function resetTimer() {
  stopTimer()
  remainingSec.value = totalPhaseSec.value
}

function switchPhase(targetPhase, customBreakMin = null) {
  stopTimer()
  phase.value = targetPhase
  if (customBreakMin !== null) {
    breakChoice.value = customBreakMin
  }
  remainingSec.value = totalPhaseSec.value
}

function handlePhaseFinish() {
  stopTimer()
  if (phase.value === 'focus') {
    const reward = props.profile.id === 'grade7' ? 25 : 2
    emit('session-complete', reward)
    emit(
      'phase-announce',
      props.profile.id === 'grade7'
        ? 'Harika! 40 dakikalık odak bloğu tamamlandı. Şimdi 10 dakika mola zamanı.'
        : 'Aferin! Odak süren bitti. Şimdi hareketli mola zamanı!',
      'complete'
    )
    phase.value = 'break'
    remainingSec.value = breakChoice.value * 60
  } else {
    emit(
      'phase-announce',
      props.profile.id === 'grade7'
        ? 'Mola bitti, yeni odak bloğuna hazırsın.'
        : 'Mola bitti! Yeni yıldızlar için odaklanalım.',
      'transition'
    )
    phase.value = 'focus'
    remainingSec.value = props.profile.pomodoro.focusMinutes * 60
  }
}

onUnmounted(() => {
  if (intervalId) clearInterval(intervalId)
})
</script>

<template>
  <div
    class="rounded-3xl p-5 border transition-all duration-500"
    :class="[
      isQuiet
        ? 'bg-indigo-950/45 border-indigo-400/20 text-indigo-100'
        : isPastel
          ? 'bg-white/85 border-violet-200/80 shadow-md shadow-violet-100/60 text-slate-700'
          : 'bg-slate-900/80 border-slate-700/70 shadow-lg text-slate-100'
    ]"
  >
    <div class="flex items-start justify-between gap-3 mb-3">
      <div>
        <h3 class="text-sm font-bold flex items-center gap-2">
          <Icons :name="phase === 'focus' ? 'zap' : 'sun'" :size="16" />
          Odak Kronometresi
        </h3>
        <p class="text-xs opacity-70 mt-0.5">{{ profile.pomodoro.label }}</p>
      </div>
      <div
        v-if="wakeLockSupported"
        class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold"
        :class="[
          wakeLockActive
            ? isPastel
              ? 'bg-emerald-100 text-emerald-700'
              : 'bg-emerald-500/20 text-emerald-300'
            : isPastel
              ? 'bg-slate-100 text-slate-500'
              : 'bg-slate-800 text-slate-400'
        ]"
        :title="wakeLockActive ? 'Ekran açık tutuluyor (Wake Lock aktif)' : 'Sayaç çalışırken ekran açık kalır'"
      >
        <Icons name="screen" :size="12" />
        <span>{{ wakeLockActive ? 'Ekran Açık' : 'Wake Lock Hazır' }}</span>
      </div>
    </div>

    <!-- Faz sekmeleri -->
    <div class="flex flex-wrap gap-2 mb-4">
      <button
        type="button"
        @click="switchPhase('focus')"
        class="px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer"
        :class="[
          phase === 'focus'
            ? isPastel
              ? 'bg-amber-400 text-slate-900 shadow-sm'
              : 'bg-sky-500 text-slate-950 shadow-sm'
            : isPastel
              ? 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
        ]"
      >
        {{ profile.pomodoro.focusMinutes }} dk Odak
      </button>

      <button
        type="button"
        @click="switchPhase('break', profile.pomodoro.breakMinutes)"
        class="px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer"
        :class="[
          phase === 'break' && breakChoice === profile.pomodoro.breakMinutes
            ? isPastel
              ? 'bg-emerald-400 text-slate-900 shadow-sm'
              : 'bg-emerald-500 text-slate-950 shadow-sm'
            : isPastel
              ? 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
        ]"
      >
        {{ profile.pomodoro.breakMinutes }} dk {{ isPastel ? 'Hareketli Mola' : 'Mola' }}
      </button>

      <button
        v-if="profile.id === 'grade3'"
        type="button"
        @click="switchPhase('break', 10)"
        class="px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer"
        :class="[
          phase === 'break' && breakChoice === 10
            ? 'bg-violet-400 text-white shadow-sm'
            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
        ]"
      >
        10 dk Mola
      </button>
    </div>

    <!-- Zaman ve ilerleme çubuğu -->
    <div class="flex items-center justify-between gap-4">
      <div>
        <div class="text-4xl font-bold tabular-nums tracking-tight">
          {{ formatCountdown(remainingSec) }}
        </div>
        <p class="text-xs opacity-70 mt-1">
          {{ phase === 'focus' ? 'Odak zamanı — derin nefes al ve başla.' : 'Kısa mola — su iç, esne ve gözlerini dinlendir.' }}
        </p>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <button
          type="button"
          @click="toggleTimer"
          class="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-sm font-bold transition cursor-pointer"
          :class="[
            isRunning
              ? 'bg-rose-500 hover:bg-rose-600 text-white'
              : isPastel
                ? 'bg-amber-400 hover:bg-amber-500 text-slate-900'
                : 'bg-sky-400 hover:bg-sky-300 text-slate-950'
          ]"
        >
          <Icons :name="isRunning ? 'pause' : 'play'" :size="16" />
          <span>{{ isRunning ? 'Duraklat' : 'Başlat' }}</span>
        </button>

        <button
          type="button"
          @click="resetTimer"
          class="p-2.5 rounded-2xl transition cursor-pointer"
          :class="[
            isPastel
              ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
          ]"
          aria-label="Sıfırla"
          title="Sıfırla"
        >
          <Icons name="reset" :size="16" />
        </button>
      </div>
    </div>

    <div
      class="mt-4 h-2 w-full rounded-full overflow-hidden"
      :class="isPastel ? 'bg-slate-200/80' : 'bg-slate-800'"
    >
      <div
        class="h-full rounded-full transition-all duration-700"
        :class="[
          phase === 'break'
            ? 'bg-emerald-400'
            : isPastel
              ? 'bg-amber-400'
              : 'bg-sky-400'
        ]"
        :style="{ width: `${progressPct}%` }"
      />
    </div>
  </div>
</template>
