<script setup>
import { computed } from 'vue'
import { getTomorrowSchoolDay } from '../data/schoolTimetable.js'

const props = defineProps({
  profileId: { type: String, required: true },
  dayIndex: { type: Number, required: true },
  theme: { type: String, default: 'dark' },
  isQuiet: { type: Boolean, default: false },
})

const isPastel = computed(() => props.theme === 'pastel')
const tomorrow = computed(() => getTomorrowSchoolDay(props.profileId, props.dayIndex))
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
          🎒 Çanta Hazırlığı
        </span>
        <h3 class="text-sm font-extrabold">Yarının Okul Dersleri — {{ tomorrow.label }}</h3>
      </div>
    </div>

    <div v-if="tomorrow.lessons.length > 0" class="flex flex-wrap gap-2">
      <span
        v-for="(lesson, idx) in tomorrow.lessons"
        :key="idx"
        class="rounded-xl px-3 py-1.5 text-xs font-bold border"
        :class="
          isPastel && !isQuiet
            ? 'bg-pink-50 border-pink-200 text-rose-900'
            : 'bg-slate-800/80 border-slate-700 text-slate-100'
        "
      >
        <span class="opacity-60 mr-1">{{ idx + 1 }}.</span>{{ lesson }}
      </span>
    </div>

    <p
      v-else
      class="rounded-2xl px-3.5 py-2.5 text-xs border opacity-80"
      :class="
        isPastel && !isQuiet
          ? 'bg-pink-50/60 border-pink-200 text-pink-900'
          : 'bg-slate-800/60 border-slate-700/70 text-slate-300'
      "
    >
      Ders programı henüz eklenmedi. Ebeveyn programı paylaştığında çantanı hazırlarken yarının tüm dersleri burada listelenecek.
    </p>
  </section>
</template>
