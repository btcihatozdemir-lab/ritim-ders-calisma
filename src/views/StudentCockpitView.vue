<script setup>
import { computed, ref, watch } from 'vue'
import { useAppState } from '../composables/useAppState.js'
import { useWakeLock } from '../composables/useWakeLock.js'
import { useAudioAlerts } from '../composables/useAudioAlerts.js'
import { DAY_NAMES, COMMON_RULES } from '../data/seedSchedule.js'
import { applyLittleOneBuffer, resolveActiveBlock } from '../utils/timeEngine.js'
import { findReferenceBlockIndex, evaluateBlockAccess } from '../utils/disciplineEngine.js'
import { getEndOfDayWindowState, END_OF_DAY_TIMES } from '../utils/endOfDayLogic.js'
import { getFiveMinTransitionWarning } from '../utils/flexibilityEngine.js'
import { jsDayToGunNo } from '../utils/scheduleMapper.js'
import {
  getDayAlarmSetting,
  isMorningAlarmDue,
  isMorningPrepWindow,
  isPitchBlackSleepTime,
} from '../utils/morningSleepEngine.js'
import CircularTimer from '../components/CircularTimer.vue'
import FocusPomodoro from '../components/FocusPomodoro.vue'
import QuietOverlayBanner from '../components/QuietOverlayBanner.vue'
import DailyGoalsBar from '../components/DailyGoalsBar.vue'
import ScheduleTimeline from '../components/ScheduleTimeline.vue'
import EndOfDayForm from '../components/EndOfDayForm.vue'
import FamilyGoalBar from '../components/FamilyGoalBar.vue'
import SleepOverlay from '../components/SleepOverlay.vue'
import MorningAlarmModal from '../components/MorningAlarmModal.vue'
import BottomNav from '../components/BottomNav.vue'
import Icons from '../components/Icons.vue'

const props = defineProps({
  profileId: { type: String, required: true },
})

const {
  state,
  endOfDaySyncStatus,
  effectiveNow,
  dayIndex,
  nowMinutes,
  nowSeconds,
  formattedClock,
  formattedHHMM,
  todayKey,
  quietModeActive,
  quietWarningActive,
  syncStatus,
  isOnline,
  pendingQueueCount,
  toggleSound,
  toggleBuffer,
  getDayLog,
  getDayScheduleMeta,
  getEndOfDayEntry,
  saveEndOfDayEntry,
  toggleBlockComplete,
  markAtDesk,
  recordMicroCheck,
  sendQuietHelpRequest,
  getBadgeStats,
  addQuestions,
  incrementMetric,
  toggleRota,
  addReward,
  getWeeklySolvedQuestions,
  getProfile,
} = useAppState()

const wakeLock = useWakeLock()
const audio = useAudioAlerts()

const profile = computed(() => getProfile(props.profileId))
const effectiveTheme = computed(() => (state.forceDarkTheme ? 'dark' : profile.value.theme))
const isPastel = computed(() => effectiveTheme.value === 'pastel')
const isNoScreenDay = computed(() => COMMON_RULES.noScreenDays.includes(dayIndex.value))

// Faz 2.8: Sabah alarmı, 45 dk hazırlık kartı & Simsiyah Uyku Ekranı
const alarmConfig = computed(() => state.morningAlarms?.[props.profileId] || { gunler: {} })
const todayGunNo = computed(() => jsDayToGunNo(dayIndex.value))
const todayAlarm = computed(() => getDayAlarmSetting(alarmConfig.value, todayGunNo.value))
const bedtimeStr = computed(() => state.bedtimes?.[props.profileId] || (props.profileId === 'grade3' ? '21:15' : '22:30'))
const wakeTimeStr = computed(() => (todayAlarm.value?.aktif ? todayAlarm.value.saat : '09:00'))
const isTatilMode = computed(() => state.donemModu === 'tatil')

const snoozeUntilMin = ref(null)
const snoozeUsedToday = ref(false)
const dismissedAlarmKey = ref('')
const prepDismissed = ref(false)

const morningAlarmRinging = computed(() => {
  const key = `${todayKey.value}-${formattedHHMM.value}`
  if (dismissedAlarmKey.value === key) return false
  return isMorningAlarmDue({
    config: alarmConfig.value,
    gunNo: todayGunNo.value,
    dateKey: todayKey.value,
    nowHHMM: formattedHHMM.value,
    nowMinutes: nowMinutes.value,
    tatilModu: isTatilMode.value,
    snoozeUntilMin: snoozeUntilMin.value,
  })
})

watch(morningAlarmRinging, (ring) => {
  if (ring && state.soundEnabled && !quietModeActive.value) {
    audio.playSoftChime('morning')
  }
})

const showMorningPrepCard = computed(() =>
  !prepDismissed.value &&
  !morningAlarmRinging.value &&
  isMorningPrepWindow({
    config: alarmConfig.value,
    gunNo: todayGunNo.value,
    nowMinutes: nowMinutes.value,
    tatilModu: isTatilMode.value,
  })
)

const sleepScreenActive = computed(() =>
  !morningAlarmRinging.value &&
  isPitchBlackSleepTime({
    nowMinutes: nowMinutes.value,
    bedtime: bedtimeStr.value,
    wakeTime: wakeTimeStr.value,
  })
)

function handleWakeUp() {
  dismissedAlarmKey.value = `${todayKey.value}-${formattedHHMM.value}`
  snoozeUntilMin.value = null
  addReward(props.profileId, props.profileId === 'grade7' ? 5 : 1)
  audio.unlockAudioContext()
}

function handleSnooze() {
  dismissedAlarmKey.value = `${todayKey.value}-${formattedHHMM.value}`
  snoozeUsedToday.value = true
  snoozeUntilMin.value = (nowMinutes.value + 5) % 1440
}

const daySchedule = computed(() => getDayScheduleMeta(props.profileId, dayIndex.value))
const adjustedBlocks = computed(() =>
  applyLittleOneBuffer(daySchedule.value.blocks, state.bufferEnabled ? state.bufferMinutes : 0)
)
const activeInfo = computed(() => resolveActiveBlock(adjustedBlocks.value, nowMinutes.value, nowSeconds.value))
const dayLog = computed(() => getDayLog(props.profileId))
const weeklySolved = computed(() => getWeeklySolvedQuestions(props.profileId))
const activeBlockIndex = computed(() =>
  activeInfo.value.active
    ? adjustedBlocks.value.findIndex((b) => b.id === activeInfo.value.active.id)
    : -1
)
const activeBlockAccess = computed(() => {
  const block = activeInfo.value.active
  if (!block || activeBlockIndex.value < 0) return null
  const refIdx = findReferenceBlockIndex(adjustedBlocks.value, nowMinutes.value)
  return evaluateBlockAccess({
    block,
    blockIndex: activeBlockIndex.value,
    refIndex: refIdx,
    nowMinutes: nowMinutes.value,
    isCompleted: dayLog.value.completedBlockIds.includes(block.id),
    isParentApproved: (dayLog.value.parentApprovedBlockIds || []).includes(block.id),
    pomodoroFinished: pomodoroFinishedToday.value,
    role: 'student',
  })
})
const nightDateLabel = computed(() =>
  effectiveNow.value.toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
)
const nightDayLabel = computed(() => DAY_NAMES[dayIndex.value] || '')

const rewardValue = computed(() =>
  props.profileId === 'grade7' ? state.rewards.grade7.xp : state.rewards.grade3.stars
)

// Gün Sonu Formu (3. Sınıf: 20:30, 7. Sınıf: 22:05) — ROTA saati gelince zorunlu modal açılır!
const showEndOfDay = ref(false)
const currentEndOfDayEntry = computed(() => getEndOfDayEntry(props.profileId, todayKey.value))
const isEndOfDaySubmitted = computed(() => Boolean(currentEndOfDayEntry.value))
const endOfDayWindowState = computed(() =>
  getEndOfDayWindowState({
    nowMinutes: nowMinutes.value,
    profileId: props.profileId,
    bedtime: bedtimeStr.value,
    isSubmitted: isEndOfDaySubmitted.value,
  })
)
const isEndOfDayForced = computed(() => endOfDayWindowState.value === 'forced')
const isEndOfDayExpired = computed(() => endOfDayWindowState.value === 'expired')
const isRotaConnected = computed(() => Boolean(state.rotaBridge?.[props.profileId]?.rotaBagli))

async function handleSaveEndOfDay({ profileId, entry, summary, onDone }) {
  const res = await saveEndOfDayEntry(profileId, entry, summary)
  onDone?.(res)
}

// 5 Dakika Önce Yumuşak Geçiş Uyarısı (20:00–20:30 sessiz penceresinde yalnızca görsel!)
const transitionWarning = computed(() =>
  getFiveMinTransitionWarning(
    activeInfo.value.active,
    activeInfo.value.next,
    activeInfo.value.remainingSeconds
  )
)

const lastAnnouncedTransitionId = ref(null)
watch(transitionWarning, (warn) => {
  if (!warn || warn.blockId === lastAnnouncedTransitionId.value) return
  lastAnnouncedTransitionId.value = warn.blockId
  if (!quietModeActive.value) {
    audio.announce(warn.message, {
      soundEnabled: state.soundEnabled,
      isQuietNow: false,
      chimeType: 'warning',
    })
  }
})

// Faz 2.5: Masadayım sinyali -> odak kronometresini otomatik başlatır + Sessiz yardım
const pomodoroStartSignal = ref(0)
const pomodoroFinishedToday = ref(false)
const helpSentNotice = ref(false)
const helpAcknowledgedNotice = ref(false)
const badgeStats = computed(() => getBadgeStats(props.profileId))

// Ebeveyn "Görüldü / Geliyorum" dediğinde çocuk ekranında onay bildirimi göster
watch(
  () => state.liveStatus?.[props.profileId]?.helpRequested,
  (isReq, wasReq) => {
    if (wasReq && !isReq) {
      helpAcknowledgedNotice.value = true
      setTimeout(() => { helpAcknowledgedNotice.value = false }, 12_000)
    }
  }
)

function handleAtDesk(block) {
  markAtDesk(props.profileId, block)
  pomodoroStartSignal.value += 1
}

function handleHelpClick() {
  sendQuietHelpRequest(
    props.profileId,
    activeInfo.value.active ? `${activeInfo.value.active.title} bloğunda takıldım.` : 'Kontrol / yardım bekliyorum.'
  )
  helpSentNotice.value = true
  setTimeout(() => { helpSentNotice.value = false }, 4000)
}

// Wake Lock: sayaç çalışırken veya aktif bir ders/odak bloğundayken ekran kapanmasın
const pomodoroRunning = ref(false)
watch(
  [pomodoroRunning, () => activeInfo.value.mode],
  ([running, mode]) => {
    wakeLock.setKeepAwake(running || mode === 'active')
  },
  { immediate: true }
)

// 19:58 uyarısı ve 20:00 tam sessizlik / blok geçiş anonsları
const lastAnnouncedWarningDay = ref(null)
const lastAnnouncedBlockId = ref(activeInfo.value.active?.id || null)

watch(quietWarningActive, (active) => {
  if (active && lastAnnouncedWarningDay.value !== `${dayIndex.value}-${formattedHHMM.value}`) {
    lastAnnouncedWarningDay.value = `${dayIndex.value}-${formattedHHMM.value}`
    audio.announce(
      'Dikkat, saat 19:58. İki dakika sonra tam sessizlik başlayacak. Hazırlanabilirsin.',
      { soundEnabled: state.soundEnabled, isQuietNow: false, chimeType: 'warning' }
    )
  }
})

watch(quietModeActive, (active) => {
  if (active) {
    audio.stopAllSpeech()
  }
})

watch(
  () => activeInfo.value.active?.id,
  (newId) => {
    if (!newId || newId === lastAnnouncedBlockId.value) return
    lastAnnouncedBlockId.value = newId
    if (quietModeActive.value) return
    const block = activeInfo.value.active
    if (!block || block.isQuiet) return
    audio.announce(
      `Yeni blok başlıyor: ${block.title}. ${block.detail}`,
      { soundEnabled: state.soundEnabled, isQuietNow: quietModeActive.value, chimeType: 'transition' }
    )
  }
)

function handleToggleComplete(block) {
  const res = toggleBlockComplete(props.profileId, block)
  if (res.completed && !quietModeActive.value) {
    audio.announce(
      props.profileId === 'grade7'
        ? `${block.title} tamamlandı. Artı ${res.rewardDelta} XP kazandın!`
        : `Harikasın! ${block.title} bitti. Artı ${res.rewardDelta} yıldız kazandın!`,
      { soundEnabled: state.soundEnabled, isQuietNow: quietModeActive.value, chimeType: 'complete' }
    )
  }
}

function handlePhaseAnnounce(msg, chimeType) {
  audio.announce(msg, {
    soundEnabled: state.soundEnabled,
    isQuietNow: quietModeActive.value,
    chimeType,
  })
}

function testChime() {
  audio.announce(
    props.profileId === 'grade7'
      ? 'Ritim sesli asistanı hazır. Odaklanmaya devam!'
      : 'Merhaba! Ritim yıldız asistanı hazır!',
    { soundEnabled: true, isQuietNow: quietModeActive.value, chimeType: 'transition' }
  )
}
</script>

<template>
  <div
    class="min-h-screen pb-24 transition-colors duration-700"
    :class="[
      quietModeActive
        ? 'theme-quiet'
        : isPastel
          ? 'theme-pastel'
          : 'theme-dark'
    ]"
  >
    <!-- 20:00–20:30 Loş Mod Perdesi -->
    <div v-if="quietModeActive" class="quiet-dim-overlay" />

    <!-- Yıldızlı Yeşil Gece Lambası Uyku Ekranı (dokununca 10 sn açılır) -->
    <SleepOverlay
      :active="sleepScreenActive"
      :clock-label="formattedHHMM"
      :date-label="nightDateLabel"
      :day-label="nightDayLabel"
      :bedtime="bedtimeStr"
      :wake-time="wakeTimeStr"
    />

    <!-- Her Zaman Üstte Kalan Sabit Header Kartı (uyku ekranı z-50 ile üstünü örter) -->
    <div
      v-if="!sleepScreenActive"
      class="fixed top-0 left-0 right-0 z-30 px-2 sm:px-4 pt-2 pb-1 pointer-events-none"
      style="padding-top: max(0.5rem, env(safe-area-inset-top));"
    >
      <div class="max-w-5xl mx-auto pointer-events-auto">
        <CircularTimer
          :block-info="activeInfo"
          :theme="effectiveTheme"
          :is-quiet="quietModeActive"
          :current-time-label="formattedClock"
          :active-access="activeBlockAccess"
          :is-completed="Boolean(activeInfo.active && dayLog.completedBlockIds.includes(activeInfo.active.id))"
          :is-parent-approved="Boolean(activeInfo.active && (dayLog.parentApprovedBlockIds || []).includes(activeInfo.active.id))"
          @toggle-complete="handleToggleComplete"
        />
      </div>
    </div>

    <div
      class="relative z-10 max-w-5xl mx-auto px-4 space-y-4 sm:space-y-5"
      :class="!sleepScreenActive ? 'pt-[176px] sm:pt-[148px]' : 'pt-4 sm:pt-6'"
    >
      <!-- iOS 15.8 / Mobil Tek Dokunuş Ses Kilidi Açıcı -->
      <div
        v-if="!audio.audioUnlocked.value && !quietModeActive"
        class="rounded-2xl px-4 py-2.5 border flex items-center justify-between gap-3"
        :class="isPastel ? 'bg-amber-50 border-amber-300 text-amber-950' : 'bg-sky-950/60 border-sky-400/30 text-sky-100'"
      >
        <span class="text-xs font-semibold">iPad / Telefon ses uyarılarını etkinleştirmek için tek dokunuş:</span>
        <button
          type="button"
          @click="audio.unlockAudioContext()"
          class="rounded-xl px-3.5 py-1.5 text-xs font-extrabold cursor-pointer shrink-0"
          :class="isPastel ? 'bg-amber-400 text-slate-900' : 'bg-sky-400 text-slate-950'"
        >
          Günü Başlat / Sesi Aç 🔊
        </button>
      </div>

      <!-- Sabah Alarmı Modalı & 45 dk Hazırlık Kartı -->
      <MorningAlarmModal
        :ringing="morningAlarmRinging"
        :show-prep-card="showMorningPrepCard"
        :profile-id="props.profileId"
        :morning-note="alarmConfig.sabah_notu || ''"
        :morning-items="alarmConfig.sabah_maddeleri"
        :snooze-used="snoozeUsedToday"
        :theme="effectiveTheme"
        @wake-up="handleWakeUp"
        @snooze="handleSnooze"
        @close-prep="prepDismissed = true"
      />
      <!-- Üst Başlık Çubuğu -->
      <header class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div class="flex flex-wrap items-center gap-2">
            <h1 class="text-xl sm:text-2xl font-extrabold tracking-tight">
              {{ profile.name }}
            </h1>
            <span
              v-if="state.simulation.enabled"
              class="rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-400/30"
            >
              Test Saati Aktif
            </span>
            <span
              v-if="syncStatus === 'live'"
              class="rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30"
            >
              ● Canlı Senkron
            </span>
            <span
              v-if="!isOnline || pendingQueueCount > 0"
              class="rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-400/30"
            >
              {{ !isOnline ? 'Çevrimdışı' : 'Senkron Bekliyor' }}<template v-if="pendingQueueCount > 0"> ({{ pendingQueueCount }})</template>
            </span>
            <span
              v-if="daySchedule.kursIptal"
              class="rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-teal-500/20 text-teal-300 border border-teal-400/30"
            >
              Evde Gün
            </span>
            <span
              v-if="daySchedule.hafifGun"
              class="rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-400/30"
            >
              Hafif Gün (-%25)
            </span>
          </div>
          <p class="text-xs sm:text-sm opacity-75 mt-0.5">
            {{ DAY_NAMES[dayIndex] }} • {{ daySchedule.note }}
            <span v-if="isNoScreenDay" class="ml-1 font-semibold">(Pzt–Per sıfır eğlence ekranı)</span>
          </p>
        </div>

        <div class="flex items-center gap-2">
          <!-- Ödül Rozeti (XP / Yıldız) -->
          <div
            class="inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-2 text-sm font-extrabold border tabular-nums"
            :class="[
              quietModeActive
                ? 'bg-indigo-950/60 border-indigo-400/30 text-indigo-200'
                : isPastel
                  ? 'bg-pink-100 border-pink-300 text-pink-900'
                  : 'bg-sky-500/15 border-sky-400/30 text-sky-300'
            ]"
          >
            <span>{{ profile.rewardEmoji }}</span>
            <span>{{ rewardValue }} {{ profile.rewardUnit }}</span>
          </div>

          <!-- +20 dk Ufaklık Tamponu -->
          <button
            type="button"
            @click="toggleBuffer"
            class="rounded-2xl px-3 py-2 text-xs font-bold border transition cursor-pointer"
            :class="[
              state.bufferEnabled
                ? isPastel
                  ? 'bg-violet-500 text-white border-violet-500'
                  : 'bg-amber-400 text-slate-950 border-amber-400'
                : isPastel
                  ? 'bg-white/80 text-slate-700 border-slate-200 hover:bg-white'
                  : 'bg-slate-900/70 text-slate-200 border-slate-700 hover:bg-slate-800'
            ]"
            title="18:30 sonrası blokları +20 dk kaydırır (20:00–20:30 sabit kalır)"
          >
            +20 dk Tampon
          </button>

          <!-- Ses Aç/Kapa -->
          <button
            type="button"
            @click="toggleSound"
            class="p-2.5 rounded-2xl border transition cursor-pointer"
            :class="[
              isPastel && !quietModeActive
                ? 'bg-white/80 border-slate-200 text-slate-700 hover:bg-white'
                : 'bg-slate-900/70 border-slate-700 text-slate-200 hover:bg-slate-800'
            ]"
            :aria-label="state.soundEnabled ? 'Sesi kapat' : 'Sesi aç'"
            :title="state.soundEnabled ? 'Sesli alarmlar açık' : 'Sesli alarmlar kapalı'"
          >
            <Icons :name="state.soundEnabled && !quietModeActive ? 'volume' : 'volume-off'" :size="18" />
          </button>
        </div>
      </header>

      <!-- Sessizlik / 19:58 Uyarı Bandı -->
      <QuietOverlayBanner
        :is-quiet="quietModeActive"
        :is-warning="quietWarningActive"
      />

      <!-- 5 Dakika Önce Yumuşak Geçiş Uyarısı -->
      <div
        v-if="transitionWarning"
        class="rounded-2xl px-4 py-3 border flex items-center gap-3 transition"
        :class="[
          quietModeActive
            ? 'bg-indigo-950/70 border-indigo-400/30 text-indigo-200'
            : isPastel
              ? 'bg-amber-50 border-amber-300 text-amber-900'
              : 'bg-sky-500/15 border-sky-400/35 text-sky-200'
        ]"
      >
        <Icons name="bell" :size="18" />
        <p class="text-xs sm:text-sm font-bold">
          {{ transitionWarning.message }}
          <span v-if="quietModeActive" class="font-normal opacity-75"> (sessiz görsel uyarı)</span>
        </p>
      </div>

      <!-- Süre Dolmuş — Veri Girilmedi Uyarısı -->
      <div
        v-if="isEndOfDayExpired"
        class="rounded-2xl px-4 py-3.5 border bg-rose-500/20 border-rose-400/45 text-rose-200 flex flex-wrap items-center justify-between gap-3"
      >
        <div>
          <p class="text-sm font-bold">⏰ Süre dolmuş — veri girilmedi</p>
          <p class="text-xs opacity-90">
            Gün sonu ROTA penceresi ({{ END_OF_DAY_TIMES[profileId] }}–{{ bedtimeStr }}) sona erdi ve bugünün verisi kaydedilmedi.
          </p>
        </div>
      </div>

      <!-- Gün Sonu Gönderildi Rozeti (ROTA SUCCESS / GİTMEDİ ayrımıyla) -->
      <div
        v-else-if="(isEndOfDaySubmitted || endOfDaySyncStatus[profileId]?.submitted) && !showEndOfDay"
        class="rounded-2xl px-4 py-2.5 border flex flex-wrap items-center justify-between gap-2 text-xs font-bold"
        :class="
          (currentEndOfDayEntry?.rota_aktarildi || endOfDaySyncStatus[profileId]?.rotaAktarildi)
            ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-700 dark:text-emerald-300'
            : 'bg-rose-500/15 border-rose-400/45 text-rose-700 dark:text-rose-200'
        "
      >
        <span>
          {{
            (currentEndOfDayEntry?.rota_aktarildi || endOfDaySyncStatus[profileId]?.rotaAktarildi)
              ? '✓ Gün sonu kaydedildi • ROTA: SUCCESS'
              : '⚠️ Gün sonu kaydedildi ama ROTA: GİTMEDİ (Ebeveyne haber ver)'
          }}
        </span>
        <button type="button" @click="showEndOfDay = true" class="underline cursor-pointer">Görüntüle / Güncelle</button>
      </div>

      <!-- Gün Sonu Kayıt Formu (ROTA saati gelince zorunlu modal — veri gönderilmeden kapanmaz!) -->
      <EndOfDayForm
        v-if="isEndOfDayForced || showEndOfDay"
        :profile-id="props.profileId"
        :date-key="todayKey"
        :initial-entry="currentEndOfDayEntry"
        :rota-bagli="isRotaConnected"
        :theme="effectiveTheme"
        :is-quiet="quietModeActive"
        :forced="isEndOfDayForced"
        :deadline-label="bedtimeStr"
        @save="handleSaveEndOfDay"
        @close="!isEndOfDayForced && (showEndOfDay = false)"
      />

      <!-- Ana 2 Sütunlu Grid (Sabit üst sayaç kartının altından kaydırılır) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        <!-- Sol Sütun: Odak Kronometresi + Sessiz Yardım -->
        <div class="lg:col-span-5 space-y-4">
          <FocusPomodoro
            :profile="profile"
            :is-quiet="quietModeActive"
            :wake-lock-active="wakeLock.isActive.value"
            :wake-lock-supported="wakeLock.isSupported.value"
            :start-signal="pomodoroStartSignal"
            @running-change="pomodoroRunning = $event"
            @session-complete="(amount) => { addReward(props.profileId, amount); pomodoroFinishedToday = true }"
            @phase-announce="handlePhaseAnnounce"
          />

          <!-- Sessiz "Takıldım / Kontrol Bekliyorum" Düğmesi -->
          <div
            v-if="helpAcknowledgedNotice"
            class="rounded-2xl py-2.5 px-4 text-xs font-bold bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-center"
          >
            ✓ Ebeveynin gördü, birazdan yanında!
          </div>
          <button
            type="button"
            @click="handleHelpClick"
            class="w-full rounded-2xl py-2.5 px-4 text-xs font-bold border transition cursor-pointer flex items-center justify-center gap-2"
            :class="[
              state.liveStatus?.[props.profileId]?.helpRequested || helpSentNotice
                ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                : isPastel && !quietModeActive
                  ? 'bg-white/80 border-violet-200 text-violet-800 hover:bg-white'
                  : 'bg-slate-900/70 border-slate-700 text-slate-200 hover:bg-slate-800'
            ]"
          >
            <span>{{ state.liveStatus?.[props.profileId]?.helpRequested ? '🙋 Ebeveyne sessiz bildirim gönderildi' : '🙋 Takıldım / Kontrol Bekliyorum (Sessiz)' }}</span>
          </button>

          <!-- Küçük ses test + gün sonu düğmesi -->
          <div class="flex flex-wrap items-center justify-between gap-2 px-1">
            <button
              type="button"
              @click="showEndOfDay = !showEndOfDay"
              class="text-[11px] font-bold underline underline-offset-2 opacity-90 hover:opacity-100 cursor-pointer"
            >
              {{ showEndOfDay ? 'Gün Sonu Formunu Gizle' : `Gün Sonu Formu (${END_OF_DAY_TIMES[profileId]})` }}
            </button>
            <button
              type="button"
              @click="testChime"
              :disabled="quietModeActive"
              class="text-[11px] font-bold underline underline-offset-2 opacity-80 hover:opacity-100 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            >
              Sesi Test Et
            </button>
          </div>
        </div>

        <!-- Sağ Sütun: Hafta Sonu Ortak Bar + Günlük Hedefler + Program Akışı -->
        <div class="lg:col-span-7 space-y-4">
          <FamilyGoalBar
            :family-goal="state.familyGoal"
            :xp7="state.rewards.grade7.xp"
            :stars3="state.rewards.grade3.stars"
            :streak="state.rewards[props.profileId]?.streak || 1"
            :badge-stats="badgeStats"
            :profile-id="props.profileId"
            :theme="profile.theme"
            :is-quiet="quietModeActive"
          />

          <DailyGoalsBar
            :profile="profile"
            :day-log="dayLog"
            :day-min-questions="daySchedule.minQuestions"
            :weekly-solved="weeklySolved"
            :is-quiet="quietModeActive"
            @add-questions="(delta) => addQuestions(props.profileId, delta)"
            @increment="(metric, delta) => incrementMetric(props.profileId, metric, delta)"
            @toggle-rota="() => toggleRota(props.profileId)"
          />

          <ScheduleTimeline
            :blocks="adjustedBlocks"
            :profile-id="props.profileId"
            :active-block-id="activeInfo.active?.id || null"
            :completed-ids="dayLog.completedBlockIds"
            :started-ids="dayLog.startedBlockIds || []"
            :parent-approved-ids="dayLog.parentApprovedBlockIds || []"
            :desk-check-done-ids="dayLog.deskCheckDoneIds || []"
            :scratchpad-check-done-ids="dayLog.scratchpadCheckDoneIds || []"
            :now-minutes="nowMinutes"
            :pomodoro-finished="pomodoroFinishedToday"
            :theme="profile.theme"
            :is-quiet="quietModeActive"
            :buffer-enabled="state.bufferEnabled"
            @toggle-complete="handleToggleComplete"
            @at-desk="handleAtDesk"
            @micro-check="(blockId, type) => recordMicroCheck(props.profileId, blockId, type)"
          />
        </div>
      </div>
    </div>

    <BottomNav :role="state.role || props.profileId" :theme="effectiveTheme" :is-quiet="quietModeActive" />
  </div>
</template>
