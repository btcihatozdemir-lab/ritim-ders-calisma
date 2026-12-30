<script setup>
import { computed, ref, watch } from 'vue'
import { useAppState } from '../composables/useAppState.js'
import { useWakeLock } from '../composables/useWakeLock.js'
import { useAudioAlerts } from '../composables/useAudioAlerts.js'
import { DAY_NAMES, COMMON_RULES } from '../data/seedSchedule.js'
import { applyLittleOneBuffer, resolveActiveBlock, shiftTimeStringByBuffer } from '../utils/timeEngine.js'
import { findReferenceBlockIndex, evaluateBlockAccess, isParentOnlyApprovalBlock, PENALTY_RULES } from '../utils/disciplineEngine.js'
import { getEndOfDayWindowState, END_OF_DAY_TIMES } from '../utils/endOfDayLogic.js'
import { buildEndOfDayEntryFromDraft } from '../utils/dailyRotaDraft.js'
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
import BlockReadyModal from '../components/BlockReadyModal.vue'
import TomorrowScheduleCard from '../components/TomorrowScheduleCard.vue'
import HomeworkCard from '../components/HomeworkCard.vue'
import UpcomingAlarmsCard from '../components/UpcomingAlarmsCard.vue'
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
  homeworks,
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
  getDailyRotaDraft,
  saveDailySlotQuestions,
  saveDailyReadingAndWords,
  toggleHomework,
  saveEndOfDayEntry,
  getYesterdayBedtimeNotice,
  applyGentleMissedPenalties,
  applyMissedRotaPenalty,
  toggleBlockComplete,
  markAtDesk,
  recordMicroCheck,
  sendQuietHelpRequest,
  getBadgeStats,
  addQuestions,
  incrementMetric,
  toggleRota,
  addReward,
  getWeeklyRewardPoints,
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
const activeBufferMinutes = computed(() =>
  state.bufferEnabled ? Math.max(1, Number(state.bufferMinutes) || 20) : 0
)
const bedtimeStr = computed(() => state.bedtimes?.[props.profileId] || (props.profileId === 'grade3' ? '21:15' : '22:30'))
const effectiveBedtimeStr = computed(() => shiftTimeStringByBuffer(bedtimeStr.value, activeBufferMinutes.value))
const effectiveRotaStartStr = computed(() =>
  shiftTimeStringByBuffer(END_OF_DAY_TIMES[props.profileId] || END_OF_DAY_TIMES.grade7, activeBufferMinutes.value)
)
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
    bedtime: effectiveBedtimeStr.value,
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
  applyLittleOneBuffer(daySchedule.value.blocks, activeBufferMinutes.value)
)
const activeInfo = computed(() => resolveActiveBlock(adjustedBlocks.value, nowMinutes.value, nowSeconds.value))
const dayLog = computed(() => getDayLog(props.profileId))
const weeklySolved = computed(() => getWeeklySolvedQuestions(props.profileId))
const weeklyXp7 = computed(() => getWeeklyRewardPoints('grade7'))
const weeklyStars3 = computed(() => getWeeklyRewardPoints('grade3'))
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
// Gün içi parçalı ROTA taslağı & ROTA saati özeti
const dailyDraft = computed(() => getDailyRotaDraft(props.profileId, todayKey.value))
const currentEndOfDayEntry = computed(() => getEndOfDayEntry(props.profileId, todayKey.value))
const endOfDayInitialEntry = computed(() => {
  const base = currentEndOfDayEntry.value || buildEndOfDayEntryFromDraft(dailyDraft.value, props.profileId, todayKey.value)
  if (!dayLog.value.bedtimeChecklist) return base
  return {
    ...base,
    yatma_onaylari: {
      ...(base.yatma_onaylari || {}),
      ...dayLog.value.bedtimeChecklist,
    },
  }
})
const profileHomeworks = computed(() => homeworks[props.profileId] || [])

// Tam ekran "Ben Hazırım!" karşılama modalı (süre arka planda akar; ders/soru/okuma/deneme bloğu başladığında açılır)
const READY_MODAL_CATEGORIES = new Set(['questions', 'reading', 'exam', 'homework'])
const readyModalDismissedIds = ref([])
const shouldShowBlockReadyModal = computed(() => {
  const b = activeInfo.value.active
  if (!b || sleepScreenActive.value || morningAlarmRinging.value || isEndOfDayForced.value || showEndOfDay.value) return false
  if (!READY_MODAL_CATEGORIES.has(b.category)) return false
  if (dayLog.value.completedBlockIds.includes(b.id)) return false
  if ((dayLog.value.startedBlockIds || []).includes(b.id)) return false
  if (readyModalDismissedIds.value.includes(b.id)) return false
  return true
})

function handleBlockReady(block) {
  if (!block) return
  if (!readyModalDismissedIds.value.includes(block.id)) {
    readyModalDismissedIds.value.push(block.id)
  }
  handleAtDesk(block)
}

const yesterdayBedtimeNotice = computed(() => getYesterdayBedtimeNotice(props.profileId))
const penaltyRule = computed(() => PENALTY_RULES[props.profileId] || PENALTY_RULES.grade7)

// Kaçırılan geçmiş bloklar için hafif, acımasız olmayan tek seferlik eksi puan kontrolü
watch(
  [() => adjustedBlocks.value, () => nowMinutes.value],
  ([blocks, mins]) => {
    if (Array.isArray(blocks) && blocks.length > 0) {
      applyGentleMissedPenalties(props.profileId, blocks, mins)
    }
  },
  { immediate: true }
)

const isEndOfDaySubmitted = computed(() =>
  Boolean(currentEndOfDayEntry.value || endOfDaySyncStatus[props.profileId]?.submitted)
)
const endOfDayWindowState = computed(() =>
  getEndOfDayWindowState({
    nowMinutes: nowMinutes.value,
    profileId: props.profileId,
    bedtime: bedtimeStr.value,
    isSubmitted: isEndOfDaySubmitted.value,
    bufferMinutes: activeBufferMinutes.value,
  })
)
const isEndOfDayForced = computed(() => endOfDayWindowState.value === 'forced')
const isEndOfDayExpired = computed(() => endOfDayWindowState.value === 'expired')
const isRotaConnected = computed(() => Boolean(state.rotaBridge?.[props.profileId]?.rotaBagli))

// Gün Sonu ROTA penceresi veri girilmeden sona ererse tek seferlik ceza uygula
watch(
  [isEndOfDayExpired, () => props.profileId],
  ([expired]) => {
    if (expired) {
      applyMissedRotaPenalty(props.profileId)
    }
  },
  { immediate: true }
)

async function handleSaveEndOfDay({ profileId, entry, summary, onDone }) {
  try {
    const res = await saveEndOfDayEntry(profileId, entry, summary)
    onDone?.(res)
  } catch (err) {
    onDone?.({
      saved: entry,
      rotaResult: { ok: false, error: err?.message || 'Gün sonu kaydı kaydedilemedi.' },
    })
  }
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

async function handleToggleComplete(block) {
  // Son görev (yatma görevi) onayı yalnızca ebeveyne aittir!
  if (isParentOnlyApprovalBlock(block)) return
  const res = await toggleBlockComplete(props.profileId, block, { role: 'student' })
  if (res?.completed && !quietModeActive.value) {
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
      :bedtime="effectiveBedtimeStr"
      :wake-time="wakeTimeStr"
    />

    <!-- Sessiz Yardım Görüldü Onay Bildirimi (Yüzen Toast) -->
    <transition
      enter-active-class="transition duration-300 ease-out"
      enter-from-class="opacity-0 translate-y-2"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="transition duration-200 ease-in"
      leave-from-class="opacity-100 translate-y-0"
      leave-to-class="opacity-0 translate-y-2"
    >
      <div
        v-if="helpAcknowledgedNotice"
        class="fixed bottom-24 left-1/2 -translate-x-1/2 z-40 rounded-2xl px-5 py-3 text-xs sm:text-sm font-extrabold bg-emerald-500 text-white shadow-xl shadow-emerald-950/40"
      >
        ✓ Ebeveynin gördü, birazdan yanında!
      </div>
    </transition>

    <div
      class="relative z-10 max-w-5xl mx-auto px-3 sm:px-4 pt-3 sm:pt-4 space-y-4 sm:space-y-5"
      style="padding-top: max(0.75rem, env(safe-area-inset-top));"
    >
      <!-- 1. Header: Bilgi Penceresi (FIXED DEĞİL — sadece sayfa en yukarıdayken görünür; Ses Aç içinde!) -->
      <header
        class="rounded-3xl px-4 sm:px-5 py-3.5 border backdrop-blur-md space-y-3"
        :class="[
          quietModeActive
            ? 'bg-indigo-950/45 border-indigo-400/20'
            : isPastel
              ? 'bg-white/85 border-pink-200/80 shadow-sm shadow-pink-100/70'
              : 'bg-slate-900/65 border-slate-700/60 shadow-sm'
        ]"
      >
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="text-lg sm:text-xl font-extrabold tracking-tight">
                {{ profile.name }}
              </h1>
              <span
                v-if="state.simulation.enabled"
                class="rounded-full px-2.5 py-0.5 text-[10px] font-bold bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-400/30"
              >
                Test Saati
              </span>
              <span
                v-if="syncStatus === 'live'"
                class="rounded-full px-2.5 py-0.5 text-[10px] font-bold border"
                :class="isPastel && !quietModeActive ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'"
              >
                ● Canlı
              </span>
              <span
                v-if="!isOnline || pendingQueueCount > 0"
                class="rounded-full px-2.5 py-0.5 text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-400/30"
              >
                {{ !isOnline ? 'Çevrimdışı' : 'Bekliyor' }}<template v-if="pendingQueueCount > 0"> ({{ pendingQueueCount }})</template>
              </span>
              <span
                v-if="daySchedule.kursIptal"
                class="rounded-full px-2.5 py-0.5 text-[10px] font-bold bg-teal-500/20 text-teal-300 border border-teal-400/30"
              >
                Evde Gün
              </span>
              <span
                v-if="daySchedule.hafifGun"
                class="rounded-full px-2.5 py-0.5 text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-400/30"
              >
                Hafif Gün (-%25)
              </span>
            </div>
            <p class="text-xs opacity-75 mt-0.5">
              {{ DAY_NAMES[dayIndex] }} • {{ daySchedule.note }}
              <span v-if="isNoScreenDay" class="ml-1 font-semibold">(Pzt–Per sıfır eğlence ekranı)</span>
            </p>
          </div>

          <!-- Ödül Rozeti (XP / Yıldız) -->
          <div
            class="inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 text-sm font-extrabold border tabular-nums shrink-0"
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
        </div>

        <!-- Ses uyarı kilidi açıcı: Bilgi penceresinin içinde, sadece sayfa en yukarıdayken görünür -->
        <div
          v-if="!audio.audioUnlocked.value && !quietModeActive"
          class="rounded-2xl px-3.5 py-2 border flex items-center justify-between gap-3"
          :class="isPastel ? 'bg-pink-50 border-pink-200 text-rose-950' : 'bg-sky-950/60 border-sky-400/30 text-sky-100'"
        >
          <span class="text-[11px] sm:text-xs font-semibold">Ses uyarılarını etkinleştirmek için tek dokunuş:</span>
          <button
            type="button"
            @click="audio.unlockAudioContext()"
            class="rounded-xl px-3.5 py-1.5 text-xs font-extrabold cursor-pointer shrink-0 transition active:scale-95"
            :class="isPastel ? 'bg-pink-500 hover:bg-pink-600 text-white' : 'bg-sky-400 hover:bg-sky-300 text-slate-950'"
          >
            Sesi Aç 🔊
          </button>
        </div>
      </header>

      <!-- 2. Header: Şu Anki Blok Kartı (sayfa aşağı kaydırılınca en üste yapışır; uyku ekranında gizlenir) -->
      <div
        v-if="!sleepScreenActive"
        class="sticky top-2 z-30"
      >
        <CircularTimer
          :block-info="activeInfo"
          :profile-id="props.profileId"
          :theme="effectiveTheme"
          :is-quiet="quietModeActive"
          :current-time-label="formattedClock"
          :active-access="activeBlockAccess"
          :is-completed="Boolean(activeInfo.active && dayLog.completedBlockIds.includes(activeInfo.active.id))"
          :is-parent-approved="Boolean(activeInfo.active && (dayLog.parentApprovedBlockIds || []).includes(activeInfo.active.id))"
          :draft="dailyDraft"
          :help-requested="Boolean(state.liveStatus?.[props.profileId]?.helpRequested || helpSentNotice)"
          :rota-submitted="Boolean(isEndOfDaySubmitted || endOfDaySyncStatus[profileId]?.submitted)"
          :rota-synced="Boolean(currentEndOfDayEntry?.rota_aktarildi || endOfDaySyncStatus[profileId]?.rotaAktarildi)"
          :buffer-enabled="state.bufferEnabled"
          :sound-enabled="state.soundEnabled"
          @toggle-complete="handleToggleComplete"
          @save-slot-questions="({ slotKey, block, rows }) => saveDailySlotQuestions(props.profileId, slotKey, rows, block)"
          @save-reading-words="({ block, data }) => saveDailyReadingAndWords(props.profileId, data, block)"
          @help="handleHelpClick"
          @toggle-rota-form="showEndOfDay = !showEndOfDay"
          @toggle-buffer="toggleBuffer"
          @toggle-sound="toggleSound"
        />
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

      <!-- Dün Gece Yatma / Oda Hatırlatması -->
      <div
        v-if="yesterdayBedtimeNotice"
        class="rounded-2xl px-4 py-3 border text-xs font-bold flex items-center gap-2.5"
        :class="
          yesterdayBedtimeNotice === 'failed'
            ? isPastel && !quietModeActive
              ? 'text-rose-900 bg-rose-50 border-rose-200'
              : 'bg-rose-500/15 border-rose-400/35 text-rose-200'
            : isPastel && !quietModeActive
              ? 'text-indigo-900 bg-indigo-50 border-indigo-200'
              : 'bg-indigo-500/15 border-indigo-400/35 text-indigo-200'
        "
      >
        <span class="text-base">🌙</span>
        <span v-if="yesterdayBedtimeNotice === 'failed'">
          Dün gece yatma/oda kuralına uyulmadı (-{{ penaltyRule.failedBedtime }} {{ penaltyRule.unit }}). Bu gece odanı toplayıp vaktinde yatalım!
        </span>
        <span v-else>
          Dün gece biraz geç yatıldı (0 puan). Bu gece odanı toplayıp vaktinde yatalım!
        </span>
      </div>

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
          <p class="text-sm font-bold">⏰ Süre dolmuş — veri girilmedi (-{{ penaltyRule.missedRota }} {{ penaltyRule.unit }})</p>
          <p class="text-xs opacity-90">
            Gün sonu ROTA penceresi ({{ effectiveRotaStartStr }}–{{ effectiveBedtimeStr }}) sona erdi ve bugünün verisi kaydedilmedi.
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

      <!-- Tam Ekran "Ben Hazırım!" Blok Başlangıç Modalı (süre arka planda akar) -->
      <BlockReadyModal
        :open="shouldShowBlockReadyModal"
        :block="activeInfo.active"
        :remaining-seconds="activeInfo.remainingSeconds"
        :theme="effectiveTheme"
        :reward-label="profile.theme === 'pastel' ? '+1 ⭐' : '+5 XP'"
        @ready="handleBlockReady"
      />

      <!-- Gün Sonu Kayıt Formu (ROTA saati gelince toplanmış özet açılır — sadece onaylayıp gönderir!) -->
      <EndOfDayForm
        v-if="isEndOfDayForced || showEndOfDay"
        :profile-id="props.profileId"
        :date-key="todayKey"
        :initial-entry="endOfDayInitialEntry"
        :rota-bagli="isRotaConnected"
        :theme="effectiveTheme"
        :is-quiet="quietModeActive"
        :forced="isEndOfDayForced"
        :start-label="effectiveRotaStartStr"
        :deadline-label="effectiveBedtimeStr"
        @save="handleSaveEndOfDay"
        @close="!isEndOfDayForced && (showEndOfDay = false)"
      />

      <!-- Ana 2 Sütunlu Grid (Sabit üst sayaç kartının altından kaydırılır) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        <!-- Sol Sütun: Odak Kronometresi -->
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
        </div>

        <!-- Sağ Sütun: Hafta Sonu Ortak Bar + Günlük Hedefler + Program Akışı -->
        <div class="lg:col-span-7 space-y-4">
          <FamilyGoalBar
            :family-goal="state.familyGoal"
            :xp7="state.rewards.grade7.xp"
            :stars3="state.rewards.grade3.stars"
            :weekly-xp7="weeklyXp7"
            :weekly-stars3="weeklyStars3"
            :streak="state.rewards[props.profileId]?.streak || 1"
            :badge-stats="badgeStats"
            :profile-id="props.profileId"
            :theme="profile.theme"
            :is-quiet="quietModeActive"
          />

          <HomeworkCard
            :items="profileHomeworks"
            :today-key="todayKey"
            :theme="effectiveTheme"
            :is-quiet="quietModeActive"
            @toggle="(hw) => toggleHomework(props.profileId, hw)"
          />

          <TomorrowScheduleCard
            :profile-id="props.profileId"
            :day-index="dayIndex"
            :theme="effectiveTheme"
            :is-quiet="quietModeActive"
          />

          <UpcomingAlarmsCard
            :profile-id="props.profileId"
            :wake-time="wakeTimeStr"
            :bedtime="effectiveBedtimeStr"
            :rota-time="effectiveRotaStartStr"
            :blocks="adjustedBlocks"
            :now-minutes="nowMinutes"
            :sound-enabled="state.soundEnabled"
            :theme="effectiveTheme"
            :is-quiet="quietModeActive"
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
            :theme="effectiveTheme"
            :is-quiet="quietModeActive"
            :buffer-enabled="state.bufferEnabled"
            :read-only-manual="true"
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
