<script setup>
import { computed } from 'vue'
import { parseTimeToMinutes } from '../utils/timeEngine.js'
import { END_OF_DAY_TIMES } from '../utils/endOfDayLogic.js'

const props = defineProps({
  profileId: { type: String, required: true },
  wakeTime: { type: String, default: '08:00' },
  bedtime: { type: String, default: '22:30' },
  rotaTime: { type: String, default: '' },
  blocks: { type: Array, default: () => [] },
  nowMinutes: { type: Number, default: 0 },
  soundEnabled: { type: Boolean, default: true },
  theme: { type: String, default: 'dark' },
  isQuiet: { type: Boolean, default: false },
})

const isPastel = computed(() => props.theme === 'pastel')

const alarms = computed(() => {
  const list = [
    { time: props.wakeTime, icon: '⏰', title: 'Sabah Uyanma Alarmı', silent: false },
  ]

  for (const b of props.blocks || []) {
    if (b.isQuiet || b.category === 'sleep') continue
    list.push({
      time: b.start,
      icon: b.category === 'reading' ? '📖' : b.category === 'questions' ? '📝' : b.category === 'rota' ? '📊' : '🔔',
      title: `${b.title} başlangıcı`,
      silent: false,
    })
  }

  list.push(
    { time: '19:58', icon: '🤫', title: 'Sessizlik Uyarısı (2 dk kala)', silent: false },
    { time: '20:00', icon: '🌙', title: 'Tam Sessizlik Başlar (Alarmlar Susar)', silent: true },
    { time: props.rotaTime || END_OF_DAY_TIMES[props.profileId] || '22:05', icon: '📊', title: 'ROTA Gün Sonu Özeti', silent: false },
    { time: props.bedtime, icon: '🛌', title: 'Uyku Modu / Gece Lambası', silent: true },
  )

  return list
    .sort((a, b) => parseTimeToMinutes(a.time) - parseTimeToMinutes(b.time))
    .filter((item, idx, arr) => idx === 0 || item.time !== arr[idx - 1].time || item.title !== arr[idx - 1].title)
})
</script>

<template>
  <section
    class="rounded-3xl p-4 sm:p-5 border transition-all duration-500 space-y-3"
    :class="[
      isQuiet
        ? 'bg-indigo-950/50 border-indigo-400/20 text-indigo-100'
        : isPastel
          ? 'bg-white/95 border-pink-200 shadow-md shadow-pink-100/60 text-rose-950'
          : 'bg-slate-900/85 border-slate-700/75 shadow-lg text-slate-100'
    ]"
  >
    <div class="flex items-center justify-between gap-2">
      <div>
        <span
          class="text-[10px] font-bold uppercase tracking-wider"
          :class="isPastel && !isQuiet ? 'text-pink-600' : 'text-sky-400'"
        >
          🔔 Sistem Alarmları
        </span>
        <h3 class="text-sm font-extrabold">Bugün Çalacak Alarmlar</h3>
      </div>
      <span
        class="rounded-full px-2.5 py-0.5 text-[10px] font-bold"
        :class="
          soundEnabled && !isQuiet
            ? 'bg-emerald-500/20 text-emerald-500'
            : 'bg-slate-500/20 text-slate-400'
        "
      >
        {{ isQuiet ? 'Sessiz Saat' : soundEnabled ? 'Ses Açık' : 'Ses Kapalı' }}
      </span>
    </div>

    <div class="flex flex-wrap gap-1.5">
      <div
        v-for="(alarm, idx) in alarms"
        :key="`${alarm.time}-${idx}`"
        class="rounded-xl px-2.5 py-1.5 border text-[11px] flex items-center gap-1.5 tabular-nums transition"
        :class="[
          parseTimeToMinutes(alarm.time) < nowMinutes
            ? 'opacity-45 border-slate-500/25'
            : isPastel && !isQuiet
              ? 'bg-pink-50/70 border-pink-200 text-rose-900 font-semibold'
              : 'bg-slate-800/70 border-slate-700/80 text-slate-100 font-semibold'
        ]"
        :title="alarm.title"
      >
        <span>{{ alarm.icon }}</span>
        <span class="font-extrabold">{{ alarm.time }}</span>
        <span class="hidden sm:inline opacity-80 truncate max-w-[140px]">{{ alarm.title }}</span>
      </div>
    </div>
  </section>
</template>
