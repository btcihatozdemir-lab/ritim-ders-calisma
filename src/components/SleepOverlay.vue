<script setup>
import { ref, onUnmounted } from 'vue'

defineProps({
  active: { type: Boolean, default: false },
  clockLabel: { type: String, default: '00:00' },
  bedtime: { type: String, default: '22:30' },
  wakeTime: { type: String, default: '08:00' },
})

const tempRevealed = ref(false)
let revealTimer = null

function revealTemporarily() {
  tempRevealed.value = true
  if (revealTimer) clearTimeout(revealTimer)
  revealTimer = setTimeout(() => {
    tempRevealed.value = false
  }, 10_000) // 10 saniye sonra tekrar simsiyah ekrana döner
}

onUnmounted(() => {
  if (revealTimer) clearTimeout(revealTimer)
})
</script>

<template>
  <button
    v-if="active && !tempRevealed"
    type="button"
    @click="revealTemporarily"
    class="fixed inset-0 z-50 bg-black flex flex-col items-center justify-center select-none cursor-pointer border-0"
    aria-label="Uyku modu ekranı — 10 saniye açmak için dokun"
  >
    <span class="text-6xl sm:text-7xl font-light tracking-widest text-neutral-700 tabular-nums">
      {{ clockLabel }}
    </span>
    <span class="mt-4 text-xs text-neutral-800 tracking-wide">
      Uyku saati ({{ bedtime }}–{{ wakeTime }}) • Açmak için dokun (10 sn)
    </span>
  </button>
</template>
