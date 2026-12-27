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
  // Kart içi sağ tarafa yaslı dikey hızlı aksiyon durumları
  helpRequested: { type: Boolean, default: false },
  rotaSubmitted: { type: Boolean, default: false },
  rotaSynced: { type: Boolean, default: false },
  bufferEnabled: { type: Boolean, default: false },
  soundEnabled: { type: Boolean, default: true },
})

const emit = defineEmits([
  'toggle-complete',
  'help',
  'toggle-rota-form',
  'toggle-buffer',
  'toggle-sound',
])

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
  if (props.activeAccess?.canComplete) return 'Bu Saati Onayla'
  return 'Onay Kilitli'
})
</script>

<template>
  <div
    class="rounded-3xl p-3.5 sm:p-4 transition-all duration-500 border backdrop-blur-md shadow-xl"
    :class="[
      isQuiet
        ? 'bg-indigo-950/92 border-indigo-400/35 text-indigo-100'
        : theme === 'pastel'
          ? 'bg-white/95 border-pink-200 shadow-pink-100/80 text-rose-950'
          : 'bg-slate-900/95 border-slate-700/85 shadow-slate-950/70 text-slate-100'
    ]"
  >
    <div class="flex items-stretch gap-3 sm:gap-4">
      <!-- Sol + Orta Alan: Sayaç + Net Görev Açıklaması + Onay Butonu -->
      <div class="min-w-0 flex-1 flex flex-col justify-between gap-3">
        <div class="flex items-center gap-3 sm:gap-4">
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
        </div>

        <!-- O Saate Ait Onay Butonu -->
        <button
          v-if="blockInfo.active"
          type="button"
          :disabled="!canApproveNow"
          @click="canApproveNow && emit('toggle-complete', blockInfo.active)"
          class="w-full rounded-2xl px-4 py-2.5 text-xs sm:text-sm font-extrabold transition flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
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
          <Icons :name="isCompleted || isParentApproved || canApproveNow ? 'check' : 'clock'" :size="15" />
          <span>{{ approveButtonLabel }}</span>
        </button>
      </div>

      <!-- Kart İçi Sağ Tarafa Yaslı Dikey Aksiyon Butonları (yüzen değil!) -->
      <div
        class="shrink-0 w-[68px] sm:w-[76px] pl-2.5 sm:pl-3 border-l flex flex-col justify-between gap-1.5"
        :class="
          isQuiet
            ? 'border-indigo-400/20'
            : theme === 'pastel'
              ? 'border-pink-200/80'
              : 'border-slate-700/70'
        "
      >
        <!-- Takıldım / Sessiz Yardım -->
        <button
          type="button"
          @click="emit('help')"
          class="relative w-full py-2 rounded-xl flex flex-col items-center justify-center gap-0.5 border transition active:scale-95 cursor-pointer"
          :class="[
            helpRequested
              ? 'bg-amber-400/25 border-amber-400/70 text-amber-300'
              : isQuiet
                ? 'bg-indigo-500/20 border-indigo-400/35 hover:bg-indigo-500/30 text-indigo-100'
                : theme === 'pastel'
                  ? 'bg-pink-500 border-pink-500 hover:bg-pink-600 text-white shadow-sm'
                  : 'bg-sky-500/20 border-sky-400/45 hover:bg-sky-500/30 text-sky-200'
          ]"
          :title="helpRequested ? 'Ebeveyne sessiz bildirim gönderildi' : 'Takıldım / Kontrol Bekliyorum (Sessiz)'"
        >
          <span v-if="helpRequested" class="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />
          <span v-if="helpRequested" class="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400" />
          <span class="text-sm leading-none">🙋</span>
          <span class="text-[9px] font-extrabold leading-none">
            {{ helpRequested ? 'Bekliyor' : 'Takıldım' }}
          </span>
        </button>

        <!-- ROTA Gün Sonu Formu -->
        <button
          type="button"
          @click="emit('toggle-rota-form')"
          class="relative w-full py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 border transition active:scale-95 cursor-pointer"
          :class="[
            theme === 'pastel' && !isQuiet
              ? 'bg-pink-50/70 hover:bg-pink-100 border-pink-200/80 text-rose-900'
              : 'bg-slate-800/75 hover:bg-slate-800 border-slate-700/70 text-slate-200'
          ]"
          title="Gün Sonu / ROTA Formu"
        >
          <span
            v-if="rotaSubmitted"
            class="absolute top-1 right-1 w-2 h-2 rounded-full"
            :class="rotaSynced ? 'bg-emerald-400' : 'bg-rose-500'"
          />
          <span class="text-xs leading-none">📝</span>
          <span class="text-[9px] font-bold leading-none">ROTA</span>
        </button>

        <!-- Alt mini ikili: +20 dk & Ses -->
        <div class="grid grid-cols-2 gap-1">
          <button
            type="button"
            @click="emit('toggle-buffer')"
            class="py-1.5 rounded-lg border text-[9px] font-extrabold leading-none transition active:scale-95 cursor-pointer"
            :class="[
              bufferEnabled
                ? theme === 'pastel' && !isQuiet
                  ? 'bg-violet-500 border-violet-500 text-white'
                  : 'bg-amber-400 border-amber-400 text-slate-950'
                : theme === 'pastel' && !isQuiet
                  ? 'bg-white border-pink-200 text-rose-900'
                  : 'bg-slate-800/75 border-slate-700/70 text-slate-300'
            ]"
            title="+20 dk tampon"
          >
            +20
          </button>

          <button
            type="button"
            @click="emit('toggle-sound')"
            class="py-1.5 rounded-lg border flex items-center justify-center transition active:scale-95 cursor-pointer"
            :class="[
              theme === 'pastel' && !isQuiet
                ? 'bg-white border-pink-200 text-rose-900'
                : 'bg-slate-800/75 border-slate-700/70 text-slate-300'
            ]"
            :title="soundEnabled ? 'Ses açık' : 'Ses kapalı'"
          >
            <Icons :name="soundEnabled && !isQuiet ? 'volume' : 'volume-off'" :size="12" />
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
