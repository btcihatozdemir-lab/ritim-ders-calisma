<script setup>
import { computed } from 'vue'
import Icons from './Icons.vue'

const props = defineProps({
  profile: { type: Object, required: true },
  dayLog: { type: Object, required: true },
  dayMinQuestions: { type: Number, required: true },
  weeklySolved: { type: Number, default: 0 },
  isQuiet: { type: Boolean, default: false },
})

const emit = defineEmits(['add-questions', 'increment', 'toggle-rota'])

const isPastel = computed(() => props.profile.theme === 'pastel')

const qPct = computed(() => {
  if (!props.dayMinQuestions) return 100
  return Math.min(100, Math.round(((props.dayLog.questionsSolved || 0) / props.dayMinQuestions) * 100))
})

const weeklyPct = computed(() => {
  const t = props.profile.weeklyQuestionTarget || 1
  return Math.min(100, Math.round((props.weeklySolved / t) * 100))
})

const targets = computed(() => props.profile.dailyTargets)
</script>

<template>
  <div
    class="rounded-3xl p-5 border transition-all duration-500 space-y-4"
    :class="[
      isQuiet
        ? 'bg-indigo-950/45 border-indigo-400/20 text-indigo-100'
        : isPastel
          ? 'bg-white/85 border-emerald-200/80 shadow-md shadow-emerald-100/50 text-slate-700'
          : 'bg-slate-900/80 border-slate-700/70 shadow-lg text-slate-100'
    ]"
  >
    <!-- Günlük Soru Hedefi -->
    <div>
      <div class="flex items-center justify-between gap-2 mb-1.5">
        <span class="text-sm font-bold">Günlük Soru Alt Sınırı</span>
        <span class="text-sm font-bold tabular-nums">
          {{ dayLog.questionsSolved || 0 }} / {{ dayMinQuestions }} soru
        </span>
      </div>
      <div
        class="h-2.5 w-full rounded-full overflow-hidden"
        :class="isPastel ? 'bg-slate-200/80' : 'bg-slate-800'"
      >
        <div
          class="h-full rounded-full transition-all duration-500"
          :class="qPct >= 100 ? 'bg-emerald-400' : isPastel ? 'bg-amber-400' : 'bg-sky-400'"
          :style="{ width: `${qPct}%` }"
        />
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 mt-2.5">
        <div class="flex items-center gap-1.5">
          <button
            v-for="step in (profile.id === 'grade7' ? [10, 20, -10] : [5, 10, -5])"
            :key="step"
            type="button"
            @click="emit('add-questions', step)"
            class="px-2.5 py-1 rounded-xl text-xs font-bold tabular-nums transition cursor-pointer"
            :class="[
              step > 0
                ? isPastel
                  ? 'bg-amber-100 hover:bg-amber-200 text-amber-800'
                  : 'bg-sky-500/20 hover:bg-sky-500/30 text-sky-300'
                : isPastel
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
            ]"
          >
            {{ step > 0 ? `+${step}` : step }}
          </button>
        </div>

        <span class="text-[11px] opacity-70 tabular-nums">
          Haftalık: {{ weeklySolved }} / {{ profile.weeklyQuestionTarget }} ({{ weeklyPct }}%)
        </span>
      </div>
    </div>

    <!-- Alt Hedef Çipleri -->
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
      <button
        type="button"
        @click="emit('increment', 'readingPages', 5)"
        class="rounded-2xl p-3 text-left border transition cursor-pointer"
        :class="[
          (dayLog.readingPages || 0) >= targets.readingPages
            ? isPastel
              ? 'bg-emerald-50 border-emerald-300'
              : 'bg-emerald-500/15 border-emerald-400/40'
            : isPastel
              ? 'bg-slate-50 border-slate-200 hover:bg-slate-100'
              : 'bg-slate-800/60 border-slate-700/60 hover:bg-slate-800'
        ]"
      >
        <div class="flex items-center justify-between text-xs opacity-75">
          <span>Kitap</span>
          <Icons name="book" :size="14" />
        </div>
        <div class="text-base font-bold tabular-nums mt-1">
          {{ dayLog.readingPages || 0 }}/{{ targets.readingPages }} syf
        </div>
        <div class="text-[10px] opacity-65 mt-0.5">+5 syf ekle • {{ targets.readingHint }}</div>
      </button>

      <button
        type="button"
        @click="emit('increment', 'engWords', 1)"
        class="rounded-2xl p-3 text-left border transition cursor-pointer"
        :class="[
          (dayLog.engWords || 0) >= targets.engWords && (dayLog.trWords || 0) >= targets.trWords
            ? isPastel
              ? 'bg-emerald-50 border-emerald-300'
              : 'bg-emerald-500/15 border-emerald-400/40'
            : isPastel
              ? 'bg-slate-50 border-slate-200 hover:bg-slate-100'
              : 'bg-slate-800/60 border-slate-700/60 hover:bg-slate-800'
        ]"
      >
        <div class="text-xs opacity-75">İng Kelime</div>
        <div class="text-base font-bold tabular-nums mt-1">
          {{ dayLog.engWords || 0 }}/{{ targets.engWords }}
        </div>
        <div class="text-[10px] opacity-65 mt-0.5">+1 İng ekle</div>
      </button>

      <button
        type="button"
        @click="emit('increment', 'trWords', 1)"
        class="rounded-2xl p-3 text-left border transition cursor-pointer"
        :class="[
          (dayLog.trWords || 0) >= targets.trWords
            ? isPastel
              ? 'bg-emerald-50 border-emerald-300'
              : 'bg-emerald-500/15 border-emerald-400/40'
            : isPastel
              ? 'bg-slate-50 border-slate-200 hover:bg-slate-100'
              : 'bg-slate-800/60 border-slate-700/60 hover:bg-slate-800'
        ]"
      >
        <div class="text-xs opacity-75">Tr Kelime</div>
        <div class="text-base font-bold tabular-nums mt-1">
          {{ dayLog.trWords || 0 }}/{{ targets.trWords }}
        </div>
        <div class="text-[10px] opacity-65 mt-0.5">+1 Tr ekle</div>
      </button>

      <button
        type="button"
        @click="emit('toggle-rota')"
        class="rounded-2xl p-3 text-left border transition cursor-pointer"
        :class="[
          dayLog.rotaDone
            ? isPastel
              ? 'bg-emerald-100 border-emerald-400 text-emerald-900'
              : 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
            : isPastel
              ? 'bg-slate-50 border-slate-200 hover:bg-slate-100'
              : 'bg-slate-800/60 border-slate-700/60 hover:bg-slate-800'
        ]"
      >
        <div class="flex items-center justify-between text-xs opacity-80">
          <span>ROTA</span>
          <span>{{ targets.rotaTime }}</span>
        </div>
        <div class="text-base font-bold mt-1">
          {{ dayLog.rotaDone ? 'Tamam ✓' : 'Bekliyor' }}
        </div>
        <div class="text-[10px] opacity-65 mt-0.5">Uyku: {{ targets.sleepTime }}</div>
      </button>
    </div>

    <!-- Atasözü / Deyim -->
    <div class="flex flex-wrap items-center gap-2 pt-1">
      <button
        type="button"
        @click="emit('increment', 'proverbs', 1)"
        class="px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer"
        :class="[
          (dayLog.proverbs || 0) >= 1
            ? isPastel
              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
              : 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
            : isPastel
              ? 'bg-white border-slate-200 text-slate-700'
              : 'bg-slate-800/70 border-slate-700 text-slate-200'
        ]"
      >
        {{ profile.id === 'grade7' ? 'Atasözü' : 'Atasözü/Deyim' }}: {{ dayLog.proverbs || 0 }}/1
      </button>

      <button
        v-if="profile.id === 'grade7'"
        type="button"
        @click="emit('increment', 'idioms', 1)"
        class="px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer"
        :class="[
          (dayLog.idioms || 0) >= 1
            ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
            : 'bg-slate-800/70 border-slate-700 text-slate-200'
        ]"
      >
        Deyim: {{ dayLog.idioms || 0 }}/1
      </button>
    </div>
  </div>
</template>
