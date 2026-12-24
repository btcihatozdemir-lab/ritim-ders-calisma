<script setup>
import Icons from './Icons.vue'

defineProps({
  isQuiet: { type: Boolean, default: false },
  isWarning: { type: Boolean, default: false },
})
</script>

<template>
  <div
    v-if="isQuiet"
    class="rounded-2xl px-4 py-3.5 bg-indigo-950/90 border border-indigo-400/35 text-indigo-100 flex items-center gap-3 shadow-lg"
  >
    <div class="w-10 h-10 rounded-xl bg-indigo-500/25 flex items-center justify-center text-indigo-300 shrink-0">
      <Icons name="moon" :size="20" />
    </div>
    <div class="min-w-0">
      <p class="text-sm font-bold">20:00–20:30 Otomatik Tam Sessizlik Aktif</p>
      <p class="text-xs text-indigo-200/80">
        Küçük kardeş uyku saati: Ekran ay ışığı moduna geçti ve tüm sesli alarmlar susturuldu.
      </p>
    </div>
  </div>

  <div
    v-else-if="isWarning"
    class="rounded-2xl px-4 py-3.5 bg-amber-500/20 border border-amber-400/40 text-amber-200 flex items-center gap-3 shadow-lg"
  >
    <div class="w-10 h-10 rounded-xl bg-amber-500/25 flex items-center justify-center text-amber-300 shrink-0">
      <Icons name="bell" :size="20" />
    </div>
    <div class="min-w-0">
      <p class="text-sm font-bold">19:58 — Sessiz Saat Yaklaşıyor (2 dk)</p>
      <p class="text-xs opacity-90">
        20:00'de Tam Sessizlik başlayacak. Materyallerini hazırla, sesleri kapatmaya hazırlan.
      </p>
    </div>
  </div>
</template>
