<script setup>
import { ref, onUnmounted } from 'vue'

defineProps({
  active: { type: Boolean, default: false },
  clockLabel: { type: String, default: '00:00' },
  dateLabel: { type: String, default: '' },
  dayLabel: { type: String, default: '' },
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
  }, 10_000) // 10 saniye sonra tekrar gece lambası ekranına döner
}

onUnmounted(() => {
  if (revealTimer) clearTimeout(revealTimer)
})

// Sabit yıldız konumları (saat merkezini kapatmayacak şekilde çevreye dağılmış)
const stars = [
  { x: 6, y: 10, s: 2, d: '0s', t: '3.2s' },
  { x: 14, y: 24, s: 3, d: '1.1s', t: '4.1s' },
  { x: 22, y: 8, s: 2, d: '0.5s', t: '2.9s' },
  { x: 31, y: 16, s: 1.5, d: '2.0s', t: '3.8s' },
  { x: 44, y: 7, s: 2, d: '0.8s', t: '4.5s' },
  { x: 58, y: 11, s: 2.5, d: '1.7s', t: '3.4s' },
  { x: 71, y: 9, s: 1.5, d: '0.3s', t: '4.2s' },
  { x: 82, y: 18, s: 3, d: '2.4s', t: '3.6s' },
  { x: 92, y: 12, s: 2, d: '1.2s', t: '4.0s' },
  { x: 9, y: 68, s: 2, d: '0.9s', t: '3.5s' },
  { x: 18, y: 84, s: 2.5, d: '1.8s', t: '4.4s' },
  { x: 29, y: 90, s: 1.5, d: '0.2s', t: '3.1s' },
  { x: 46, y: 88, s: 2, d: '2.1s', t: '3.9s' },
  { x: 63, y: 85, s: 2.5, d: '0.6s', t: '4.3s' },
  { x: 77, y: 79, s: 2, d: '1.4s', t: '3.3s' },
  { x: 88, y: 72, s: 3, d: '2.7s', t: '4.6s' },
  { x: 94, y: 54, s: 1.5, d: '0.4s', t: '3.7s' },
  { x: 5, y: 44, s: 2, d: '1.5s', t: '4.1s' },
]
</script>

<template>
  <button
    v-if="active && !tempRevealed"
    type="button"
    @click="revealTemporarily"
    class="night-sky-overlay fixed inset-0 z-50 flex flex-col items-center justify-center select-none cursor-pointer border-0 overflow-hidden"
    aria-label="Uyku modu gece lambası — 10 saniye açmak için dokun"
  >
    <!-- Parıldayan yıldızlar -->
    <span
      v-for="(star, i) in stars"
      :key="i"
      class="night-star pointer-events-none"
      :style="{
        left: `${star.x}%`,
        top: `${star.y}%`,
        width: `${star.s}px`,
        height: `${star.s}px`,
        animationDelay: star.d,
        animationDuration: star.t,
      }"
    />

    <!-- Kayan yıldızlar (merkezi kesmeden üst ve alt koridorda) -->
    <span class="shooting-star shooting-star-1 pointer-events-none" />
    <span class="shooting-star shooting-star-2 pointer-events-none" />
    <span class="shooting-star shooting-star-3 pointer-events-none" />

    <!-- Kenarlarda yavaşça gezinen gezegenler (saat bölümünü kapatmaz!) -->
    <div class="planet-orbit-left pointer-events-none">
      <div class="planet-saturn">
        <span class="saturn-ring" />
      </div>
    </div>

    <div class="planet-orbit-right pointer-events-none">
      <div class="planet-blue" />
    </div>

    <div class="planet-orbit-bottom pointer-events-none">
      <div class="planet-moon" />
    </div>

    <!-- Yeşil Işıklı Gece Lambası: Saat, Tarih ve Gün -->
    <div class="relative z-10 flex flex-col items-center justify-center px-6 py-8 rounded-full night-lamp-halo">
      <span class="text-xs sm:text-sm font-semibold tracking-[0.22em] uppercase text-emerald-300/80 mb-2 night-green-glow-soft">
        {{ dayLabel || 'İyi Geceler' }}
      </span>

      <span class="text-6xl sm:text-8xl font-light tracking-widest text-emerald-400 tabular-nums night-green-glow">
        {{ clockLabel }}
      </span>

      <span v-if="dateLabel" class="mt-3 text-sm sm:text-base font-medium tracking-wide text-emerald-300/85 night-green-glow-soft">
        {{ dateLabel }}
      </span>

      <span class="mt-5 text-[11px] text-emerald-500/70 tracking-wide">
        Uyku saati ({{ bedtime }}–{{ wakeTime }}) • Açmak için dokun (10 sn)
      </span>
    </div>
  </button>
</template>

<style scoped>
.night-sky-overlay {
  background: radial-gradient(circle at 50% 45%, #061812 0%, #030914 48%, #010308 100%);
}

.night-lamp-halo {
  box-shadow: 0 0 110px 28px rgba(16, 185, 129, 0.14);
}

.night-green-glow {
  text-shadow:
    0 0 14px rgba(52, 211, 153, 0.72),
    0 0 36px rgba(16, 185, 129, 0.42),
    0 0 72px rgba(5, 150, 105, 0.25);
}

.night-green-glow-soft {
  text-shadow:
    0 0 10px rgba(52, 211, 153, 0.48),
    0 0 24px rgba(16, 185, 129, 0.28);
}

.night-star {
  position: absolute;
  border-radius: 9999px;
  background: #d1fae5;
  box-shadow: 0 0 6px rgba(167, 243, 208, 0.8);
  animation-name: twinkle;
  animation-iteration-count: infinite;
  animation-timing-function: ease-in-out;
}

@keyframes twinkle {
  0%, 100% { opacity: 0.25; transform: scale(0.85); }
  50% { opacity: 0.95; transform: scale(1.3); }
}

.shooting-star {
  position: absolute;
  width: 110px;
  height: 2px;
  background: linear-gradient(90deg, rgba(167, 243, 208, 0), rgba(167, 243, 208, 0.9), rgba(255, 255, 255, 1));
  border-radius: 9999px;
  opacity: 0;
  transform: rotate(-22deg);
}

.shooting-star-1 {
  top: 14%;
  left: -140px;
  animation: shoot 7.5s linear 1s infinite;
}

.shooting-star-2 {
  top: 24%;
  left: -140px;
  animation: shoot 11s linear 4.5s infinite;
}

.shooting-star-3 {
  top: 84%;
  left: -140px;
  animation: shoot 9.5s linear 2.5s infinite;
}

@keyframes shoot {
  0% { transform: translateX(0) translateY(0) rotate(-18deg); opacity: 0; }
  4% { opacity: 0.9; }
  18% { transform: translateX(125vw) translateY(18vh) rotate(-18deg); opacity: 0; }
  100% { transform: translateX(125vw) translateY(18vh) rotate(-18deg); opacity: 0; }
}

/* Gezegenler — ekran kenarlarında süzülür, saat alanına girmez */
.planet-orbit-left {
  position: absolute;
  left: 7%;
  top: 22%;
  animation: driftLeft 18s ease-in-out infinite;
}

.planet-saturn {
  position: relative;
  width: 34px;
  height: 34px;
  border-radius: 9999px;
  background: radial-gradient(circle at 30% 30%, #fcd34d, #b45309 75%);
  box-shadow: 0 0 18px rgba(251, 191, 36, 0.25);
  opacity: 0.72;
}

.saturn-ring {
  position: absolute;
  left: -12px;
  top: 11px;
  width: 58px;
  height: 12px;
  border: 2px solid rgba(253, 230, 138, 0.55);
  border-radius: 9999px;
  transform: rotate(-16deg);
}

.planet-orbit-right {
  position: absolute;
  right: 8%;
  top: 26%;
  animation: driftRight 22s ease-in-out infinite;
}

.planet-blue {
  width: 24px;
  height: 24px;
  border-radius: 9999px;
  background: radial-gradient(circle at 32% 32%, #7dd3fc, #1d4ed8 78%);
  box-shadow: 0 0 16px rgba(56, 189, 248, 0.3);
  opacity: 0.7;
}

.planet-orbit-bottom {
  position: absolute;
  right: 16%;
  bottom: 14%;
  animation: driftBottom 16s ease-in-out infinite;
}

.planet-moon {
  width: 20px;
  height: 20px;
  border-radius: 9999px;
  background: radial-gradient(circle at 35% 30%, #f1f5f9, #64748b 82%);
  box-shadow: 0 0 12px rgba(226, 232, 240, 0.25);
  opacity: 0.6;
}

@keyframes driftLeft {
  0%, 100% { transform: translate(0, 0); }
  50% { transform: translate(18px, 32px); }
}

@keyframes driftRight {
  0%, 100% { transform: translate(0, 0); }
  50% { transform: translate(-14px, 40px); }
}

@keyframes driftBottom {
  0%, 100% { transform: translate(0, 0); }
  50% { transform: translate(-28px, -16px); }
}
</style>
