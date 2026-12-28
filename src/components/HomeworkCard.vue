<script setup>
import { computed } from 'vue'
import Icons from './Icons.vue'

const props = defineProps({
  items: { type: Array, default: () => [] },
  todayKey: { type: String, required: true },
  theme: { type: String, default: 'dark' },
  isQuiet: { type: Boolean, default: false },
})

const emit = defineEmits(['toggle'])

const isPastel = computed(() => props.theme === 'pastel')

function dueBadge(teslimTarihi) {
  if (!teslimTarihi) return { text: '', cls: '' }
  if (teslimTarihi < props.todayKey) return { text: 'Gecikti!', cls: 'bg-rose-500/20 text-rose-400 border-rose-400/40' }
  if (teslimTarihi === props.todayKey) return { text: 'Bugün!', cls: 'bg-amber-500/20 text-amber-400 border-amber-400/40' }
  const diffDays = Math.round((new Date(teslimTarihi) - new Date(props.todayKey)) / 86_400_000)
  if (!Number.isFinite(diffDays)) return { text: '', cls: '' }
  if (diffDays === 1) return { text: 'Yarın', cls: 'bg-sky-500/20 text-sky-400 border-sky-400/40' }
  return { text: `${diffDays} gün kaldı`, cls: 'bg-slate-500/20 text-slate-300 border-slate-500/30' }
}

const pendingCount = computed(() => props.items.filter((x) => !x.tamamlandi).length)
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
          :class="isPastel && !isQuiet ? 'text-pink-600' : 'text-amber-400'"
        >
          📚 Öğretmen Ödevleri
        </span>
        <h3 class="text-sm font-extrabold">Gelen Ödevlerim</h3>
      </div>
      <span
        v-if="pendingCount > 0"
        class="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
        :class="isPastel && !isQuiet ? 'bg-pink-100 text-pink-800' : 'bg-amber-500/20 text-amber-300'"
      >
        {{ pendingCount }} bekliyor
      </span>
    </div>

    <div v-if="items.length > 0" class="space-y-2">
      <div
        v-for="hw in items"
        :key="hw.id"
        class="rounded-2xl p-3 border flex items-start gap-3 transition"
        :class="[
          hw.tamamlandi
            ? 'opacity-65 bg-emerald-500/10 border-emerald-400/30'
            : isPastel && !isQuiet
              ? 'bg-pink-50/45 border-pink-200'
              : 'bg-slate-800/65 border-slate-700/70'
        ]"
      >
        <button
          type="button"
          @click="emit('toggle', hw)"
          class="w-6 h-6 mt-0.5 rounded-full border-2 shrink-0 flex items-center justify-center cursor-pointer transition"
          :class="
            hw.tamamlandi
              ? 'bg-emerald-500 border-emerald-500 text-white'
              : isPastel && !isQuiet
                ? 'border-pink-400 text-transparent hover:bg-pink-100'
                : 'border-sky-400 text-transparent hover:bg-sky-500/20'
          "
        >
          <Icons name="check" :size="12" />
        </button>

        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs font-extrabold" :class="hw.tamamlandi ? 'line-through' : ''">
              {{ hw.ders }}
            </span>
            <span
              v-if="!hw.tamamlandi"
              class="rounded-lg px-2 py-0.5 text-[10px] font-bold border"
              :class="dueBadge(hw.teslim_tarihi).cls"
            >
              {{ dueBadge(hw.teslim_tarihi).text }} ({{ hw.teslim_tarihi }})
            </span>
            <span v-else class="text-[10px] font-bold text-emerald-500">Yapıldı ✓</span>
          </div>
          <p class="text-xs opacity-80 mt-0.5 leading-relaxed" :class="hw.tamamlandi ? 'line-through' : ''">
            {{ hw.icerik }}
          </p>
        </div>
      </div>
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
      Şu an ebeveyn tarafından girilmiş ödev yok. 🎉
    </p>
  </section>
</template>
