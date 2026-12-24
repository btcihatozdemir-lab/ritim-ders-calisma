<script setup>
import { computed } from 'vue'
import {
  computeFamilyGoalProgress,
  computeGrade7Level,
  computeGrade3Badges,
} from '../utils/disciplineEngine.js'

const props = defineProps({
  familyGoal: { type: Object, required: true },
  xp7: { type: Number, default: 0 },
  stars3: { type: Number, default: 0 },
  streak: { type: Number, default: 1 },
  badgeStats: { type: Object, default: () => ({ readingDays: 0, deskChecks: 0 }) },
  profileId: { type: String, default: 'grade7' },
  theme: { type: String, default: 'dark' },
  isQuiet: { type: Boolean, default: false },
})

const isPastel = computed(() => props.theme === 'pastel' && !props.isQuiet)

const progress = computed(() =>
  computeFamilyGoalProgress({
    xp7: props.xp7,
    stars3: props.stars3,
    xpTarget: props.familyGoal.xpTarget,
    starsTarget: props.familyGoal.starsTarget,
    thresholdPct: props.familyGoal.thresholdPct || 80,
  })
)

const g7Level = computed(() => computeGrade7Level(props.xp7))
const g3Badges = computed(() =>
  computeGrade3Badges({
    stars: props.stars3,
    readingDays: props.badgeStats.readingDays,
    deskChecks: props.badgeStats.deskChecks,
    streak: props.streak,
  })
)
</script>

<template>
  <div
    class="rounded-3xl p-4 sm:p-5 border space-y-3 transition-all"
    :class="[
      isQuiet
        ? 'bg-indigo-950/50 border-indigo-400/20 text-indigo-100'
        : isPastel
          ? 'bg-white/90 border-violet-200/80 text-slate-800 shadow-md shadow-violet-100/50'
          : 'bg-slate-900/80 border-slate-700/70 text-slate-100 shadow-lg'
    ]"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <span class="text-[11px] font-bold uppercase tracking-wider opacity-70">
          Hafta Sonu Ortak Aile Barı (Yarış Yok, Takım Var!)
        </span>
        <h3 class="text-sm sm:text-base font-extrabold flex items-center gap-2">
          <span>{{ progress.unlocked ? '🎉' : '🤝' }}</span>
          <span>{{ familyGoal.rewardTitle }}</span>
        </h3>
      </div>

      <span
        class="rounded-full px-3 py-1 text-xs font-extrabold tabular-nums"
        :class="[
          progress.unlocked
            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-400/40'
            : isPastel
              ? 'bg-violet-100 text-violet-800'
              : 'bg-sky-500/15 text-sky-300'
        ]"
      >
        %{{ progress.combinedPct }} / %{{ progress.thresholdPct }}
      </span>
    </div>

    <!-- Ortak Bar + %80 Eşik Çizgisi -->
    <div class="relative h-3.5 w-full rounded-full overflow-hidden" :class="isPastel ? 'bg-slate-200/90' : 'bg-slate-800'">
      <div
        class="h-full rounded-full transition-all duration-700"
        :class="progress.unlocked ? 'bg-emerald-400' : 'bg-gradient-to-r from-sky-400 via-violet-400 to-amber-400'"
        :style="{ width: `${progress.combinedPct}%` }"
      />
      <div
        class="absolute top-0 bottom-0 w-0.5 bg-white/90"
        :style="{ left: `${progress.thresholdPct}%` }"
        title="Ödül açılış eşiği: %80"
      />
    </div>

    <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-75 tabular-nums">
      <span>7. Sınıf katkısı: %{{ progress.g7Pct }} ({{ xp7 }}/{{ familyGoal.xpTarget }} XP)</span>
      <span>3. Sınıf katkısı: %{{ progress.g3Pct }} ({{ stars3 }}/{{ familyGoal.starsTarget }} ⭐)</span>
    </div>

    <!-- Yaşa Özel Motivasyon -->
    <div v-if="profileId === 'grade7'" class="pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-xs" :class="isQuiet ? 'border-indigo-400/20' : 'border-slate-700/60'">
      <span class="font-bold">Seviye {{ g7Level.level }} • Seri: {{ streak }} gün</span>
      <span class="opacity-75 tabular-nums">Sonraki seviye: {{ g7Level.currentInLevel }}/{{ g7Level.nextLevelAt }} XP</span>
    </div>

    <div v-else-if="profileId === 'grade3'" class="pt-2 border-t grid grid-cols-2 sm:grid-cols-4 gap-2" :class="isQuiet ? 'border-indigo-400/20' : 'border-violet-100'">
      <div
        v-for="badge in g3Badges"
        :key="badge.id"
        class="rounded-2xl p-2 text-center border text-[11px]"
        :class="[
          badge.unlocked
            ? isPastel
              ? 'bg-amber-50 border-amber-300 text-amber-900 font-bold'
              : 'bg-amber-500/15 border-amber-400/40 text-amber-200 font-bold'
            : isPastel
              ? 'bg-slate-50 border-slate-200 opacity-65'
              : 'bg-slate-800/50 border-slate-700 opacity-65'
        ]"
      >
        <div class="text-base">{{ badge.emoji }}</div>
        <div class="leading-tight mt-0.5">{{ badge.title }}</div>
        <div class="text-[10px] opacity-75 mt-0.5 tabular-nums">{{ badge.progress }}</div>
      </div>
    </div>
  </div>
</template>
