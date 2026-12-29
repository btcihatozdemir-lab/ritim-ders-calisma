<script setup>
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useAppState } from '../composables/useAppState.js'
import { useAudioAlerts } from '../composables/useAudioAlerts.js'
import { verifyParentPin } from '../services/syncService.js'
import { DAY_ORDER, DAY_SHORT_NAMES, DAY_NAMES, getWeeklyMinQuestions, PROFILES } from '../data/seedSchedule.js'
import { applyLittleOneBuffer } from '../utils/timeEngine.js'
import { findReferenceBlockIndex, evaluateBlockAccess, isParentOnlyApprovalBlock, PENALTY_RULES } from '../utils/disciplineEngine.js'
import ProgramEditor from '../components/ProgramEditor.vue'
import AiScheduleModal from '../components/AiScheduleModal.vue'
import FamilyGoalBar from '../components/FamilyGoalBar.vue'
import BottomNav from '../components/BottomNav.vue'
import Icons from '../components/Icons.vue'

const router = useRouter()
const audio = useAudioAlerts()
const {
  state,
  homeworks,
  endOfDaySyncStatus,
  dayIndex,
  nowMinutes,
  formattedClock,
  todayKey,
  quietModeActive,
  syncStatus,
  parentVerified,
  isSupabaseConfigured,
  setRole,
  setParentVerified,
  toggleBuffer,
  setSimulation,
  getDayLog,
  getDayBlocks,
  getDayScheduleMeta,
  getWeeklyRewardPoints,
  getWeeklySolvedQuestions,
  getTrafficLightHistory,
  getDailyException,
  toggleCourseCancelled,
  toggleLightDay,
  getSundaySummary,
  applyExcuseShield,
  acknowledgeHelpRequest,
  approvePastBlockAsParent,
  revokeParentBlockApproval,
  markLateBedtime,
  markFailedBedtime,
  getBedtimeChecklist,
  toggleBedtimeChecklistItem,
  updateFamilyGoalReward,
  setDonemModu,
  updateMorningAlarmDay,
  toggleCancelTomorrowAlarm,
  updateMorningNote,
  updateBedtime,
  loadSeedTemplate,
  addScheduleBlock,
  editScheduleBlock,
  removeScheduleBlock,
  importAiScheduleBlocks,
  connectRotaBridge,
  disconnectRotaBridge,
  retrySyncTodayToRota,
  addHomework,
  toggleHomework,
  removeHomework,
} = useAppState()

// Gelen Ödevler (Ebeveyn -> Öğrenci Kokpiti)
const hwProfile = ref('grade7')
const hwDers = ref('Matematik')
const hwIcerik = ref('')
const hwTeslim = ref(todayKey.value)
const hwBusy = ref(false)
const hwMsg = ref('')
const hwMsgType = ref('') // 'success' | 'error' | ''

async function handleAddHomework() {
  hwMsg.value = ''
  hwMsgType.value = ''
  if (!hwIcerik.value.trim() || !hwTeslim.value) {
    hwMsgType.value = 'error'
    hwMsg.value = 'Ödev içeriği ve teslim tarihi zorunludur.'
    return
  }
  hwBusy.value = true
  try {
    const res = await addHomework(hwProfile.value, {
      ders: hwDers.value.trim() || 'Genel',
      icerik: hwIcerik.value.trim(),
      teslimTarihi: hwTeslim.value,
    })
    if (res?.ok) {
      hwIcerik.value = ''
      hwMsgType.value = 'success'
      hwMsg.value = 'Ödev kaydedildi ve çocuğun ekranına gönderildi ✓'
      setTimeout(() => {
        if (hwMsgType.value === 'success') {
          hwMsg.value = ''
          hwMsgType.value = ''
        }
      }, 4000)
    } else {
      hwMsgType.value = 'error'
      const rawErr = res?.error || 'Ödev kaydedilemedi.'
      hwMsg.value = rawErr.toLowerCase().includes('permission denied')
        ? `Veritabanı yetki hatası (${rawErr}). Supabase SQL Editor’de public.odevler tablosuna GRANT yetkisi verilmesi gerekiyor.`
        : rawErr
    }
  } finally {
    hwBusy.value = false
  }
}

async function handleToggleHomework(pKey, hw) {
  const res = await toggleHomework(pKey, hw)
  if (res && res.ok === false) {
    hwMsgType.value = 'error'
    hwMsg.value = res.error || 'Ödev durumu güncellenemedi.'
  }
}

async function handleRemoveHomework(pKey, odevId) {
  const res = await removeHomework(pKey, odevId)
  if (res && res.ok === false) {
    hwMsgType.value = 'error'
    hwMsg.value = res.error || 'Ödev silinemedi.'
  }
}

// Opsiyonel ROTA 6 haneli kod eşleştirme (mail eşleştirmesi YOK)
const rotaCodes = ref({ grade7: '', grade3: '' })
const rotaFeedback = ref({ grade7: '', grade3: '' })
const rotaResultStatus = ref({ grade7: '', grade3: '' }) // 'success' | 'error' | ''
const rotaBusy = ref({ grade7: false, grade3: false })

async function handlePairRota(profileId) {
  rotaBusy.value[profileId] = true
  rotaFeedback.value[profileId] = ''
  rotaResultStatus.value[profileId] = ''
  try {
    const res = await connectRotaBridge(profileId, rotaCodes.value[profileId])
    if (res.ok) {
      rotaCodes.value[profileId] = ''
      rotaResultStatus.value[profileId] = 'success'
      rotaFeedback.value[profileId] = res.message || 'ROTA bağlandı.'
    } else {
      rotaResultStatus.value[profileId] = 'error'
      rotaFeedback.value[profileId] = res.error || 'Kod doğrulanamadı.'
    }
  } finally {
    rotaBusy.value[profileId] = false
  }
}

async function handleDisconnectRota(profileId) {
  await disconnectRotaBridge(profileId)
  rotaResultStatus.value[profileId] = ''
  rotaFeedback.value[profileId] = 'Bağlantı iptal edildi; profil artık bağımsız çalışıyor.'
}

function formatSyncTime(iso) {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

async function handleRetrySyncRota(profileId) {
  rotaBusy.value[profileId] = true
  rotaFeedback.value[profileId] = ''
  rotaResultStatus.value[profileId] = ''
  try {
    const res = await retrySyncTodayToRota(profileId)
    if (res?.ok && res?.rotaResult?.ok) {
      rotaResultStatus.value[profileId] = 'success'
      rotaFeedback.value[profileId] = res.rotaResult.message || 'Bugünkü kayıt ROTA’ya gönderildi!'
    } else {
      rotaResultStatus.value[profileId] = 'error'
      rotaFeedback.value[profileId] = res?.rotaResult?.error || res?.error || 'ROTA aktarımı başarısız.'
    }
  } finally {
    rotaBusy.value[profileId] = false
  }
}

// Faz 2.5: Trafik ışığı, mazeret kalkanı, geçmiş kilitli blok onayı ve ortak ödül
const g7Traffic = computed(() => getTrafficLightHistory('grade7', 7))
const g3Traffic = computed(() => getTrafficLightHistory('grade3', 7))

// Çift taraflı canlı uyarı: Çocuk "Takıldım"a bastığında nazik zil çalar (20:00–20:30 sessiz!)
watch(
  () => [state.liveStatus?.grade7?.helpRequested, state.liveStatus?.grade3?.helpRequested],
  ([g7Help, g3Help], [prevG7, prevG3]) => {
    if ((g7Help && !prevG7) || (g3Help && !prevG3)) {
      audio.announce(
        g7Help && !prevG7
          ? 'Oğlum yardım bekliyor.'
          : 'Kızım yardım bekliyor.',
        { soundEnabled: state.soundEnabled, isQuietNow: quietModeActive.value, chimeType: 'warning' }
      )
    }
  }
)
const g7Sunday = computed(() => getSundaySummary('grade7'))
const g3Sunday = computed(() => getSundaySummary('grade3'))
const shieldMsg = ref('')

function handleExcuseShield(profileId) {
  const res = applyExcuseShield(profileId)
  const unit = PENALTY_RULES[profileId]?.unit || 'XP'
  shieldMsg.value = res.ok
    ? `${profileId === 'grade7' ? '7. Sınıf' : '3. Sınıf'} için Mazeret Kalkanı uygulandı (seri korundu${res.refunded > 0 ? `, +${res.refunded} ${unit} iade edildi` : ''}).`
    : res.error
  setTimeout(() => { shieldMsg.value = '' }, 4000)
}

function getTodayAdjustedBlocks(profileId) {
  const meta = getDayScheduleMeta(profileId, dayIndex.value)
  return applyLittleOneBuffer(meta.blocks, state.bufferEnabled ? state.bufferMinutes : 0)
}

function getBedtimeBlockInfo(profileId) {
  const blocks = getTodayAdjustedBlocks(profileId)
  const block = blocks.find((b) => isParentOnlyApprovalBlock(b)) || null
  const log = getDayLog(profileId)
  const isApproved = Boolean(block && log.completedBlockIds.includes(block.id))
  const lateVal = state.lateBedtimes?.[`${profileId}:${todayKey.value}`]
  const outcome = log.bedtimeOutcome || (lateVal === 'failed' ? 'failed' : lateVal ? 'late' : isApproved ? 'on_time' : null)
  const checklist = getBedtimeChecklist(profileId)
  return {
    block,
    isApproved,
    outcome,
    isLate: outcome === 'late',
    isFailed: outcome === 'failed',
    checklist,
  }
}

function getLockedPastBlocks(profileId) {
  const blocks = getTodayAdjustedBlocks(profileId)
  const log = getDayLog(profileId)
  const refIdx = findReferenceBlockIndex(blocks, nowMinutes.value)
  return blocks
    .map((block, idx) => ({
      block,
      access: evaluateBlockAccess({
        block,
        blockIndex: idx,
        refIndex: refIdx,
        nowMinutes: nowMinutes.value,
        isCompleted: log.completedBlockIds.includes(block.id),
        isParentApproved: (log.parentApprovedBlockIds || []).includes(block.id),
        role: 'student',
      }),
    }))
    .filter((item) => item.access.status === 'locked_past' && !isParentOnlyApprovalBlock(item.block))
}

const rewardDraft = ref(state.familyGoal?.rewardTitle || 'Film Gecesi + Patlamış Mısır')
function saveRewardTitle() {
  if (!rewardDraft.value.trim()) return
  updateFamilyGoalReward({ rewardTitle: rewardDraft.value.trim() })
}

const g7WeeklyMin = getWeeklyMinQuestions('grade7')
const g3WeeklyMin = getWeeklyMinQuestions('grade3')
const g7WeeklyReward = computed(() => getWeeklyRewardPoints('grade7'))
const g3WeeklyReward = computed(() => getWeeklyRewardPoints('grade3'))
const g7WeeklySolved = computed(() => getWeeklySolvedQuestions('grade7'))
const g3WeeklySolved = computed(() => getWeeklySolvedQuestions('grade3'))
const g7TodayLog = computed(() => getDayLog('grade7'))
const g3TodayLog = computed(() => getDayLog('grade3'))
const g7TodayTotal = computed(() => getDayScheduleMeta('grade7', dayIndex.value).blocks.length)
const g3TodayTotal = computed(() => getDayScheduleMeta('grade3', dayIndex.value).blocks.length)

// PIN Doğrulama Durumu (verify-pin Edge Function)
const pinInput = ref('')
const pinBusy = ref(false)
const pinError = ref('')
const pinLocked = ref(false)
const pinSetupMode = ref(false)

// Program Editörü & YZ Modal
const editorProfile = ref('grade7')
const aiModalOpen = ref(false)

const editorUnlocked = computed(() => parentVerified.value)

async function submitPin() {
  if (!pinInput.value.trim()) return
  pinBusy.value = true
  pinError.value = ''
  try {
    const res = await verifyParentPin(
      pinInput.value.trim(),
      undefined,
      pinSetupMode.value ? 'set-pin' : 'verify'
    )
    if (res?.ok && res.token) {
      setParentVerified(true, res.token)
      pinInput.value = ''
      pinLocked.value = false
      pinSetupMode.value = false
    } else {
      if (res?.locked) pinLocked.value = true
      if (res?.needsSetup) pinSetupMode.value = true
      pinError.value = res?.error || 'PIN doğrulanamadı.'
    }
  } finally {
    pinBusy.value = false
  }
}

function unlockOfflinePreview() {
  setParentVerified(true, null)
}

function lockEditor() {
  setParentVerified(false, null)
}

function openProfile(role) {
  // Ebeveyn cihazında önizleme yaparken device role 'parent' olarak kalsın
  router.push(`/kokpit/${role}`)
}

const pwaBaseUrl = computed(() => {
  if (typeof window === 'undefined') return ''
  return `${window.location.origin}${window.location.pathname}`
})

function quickSim(time, simDay = dayIndex.value) {
  setSimulation({ enabled: true, dayIndex: simDay, time })
}
</script>

<template>
  <div class="min-h-screen theme-parent pb-24">
    <div class="max-w-5xl mx-auto px-4 pt-5 sm:pt-7 space-y-5">
      <header class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-xs font-bold uppercase tracking-wider text-indigo-600">Ebeveyn Önizleme & Yönetim</span>
            <span
              class="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
              :class="[
                syncStatus === 'live'
                  ? 'bg-emerald-100 text-emerald-800'
                  : syncStatus === 'connecting'
                    ? 'bg-sky-100 text-sky-800'
                    : syncStatus === 'error'
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-slate-200 text-slate-700'
              ]"
            >
              {{
                syncStatus === 'live'
                  ? '● Supabase Canlı'
                  : syncStatus === 'connecting'
                    ? 'Bağlanıyor...'
                    : syncStatus === 'error'
                      ? 'Senkron Hatası'
                      : 'Çevrimdışı Mod'
              }}
            </span>
          </div>
          <h1 class="text-2xl font-extrabold text-slate-900 mt-0.5">Aile Ritim Özeti</h1>
          <p class="text-sm text-slate-600">
            {{ DAY_NAMES[dayIndex] }} • Saat: <span class="font-bold tabular-nums">{{ formattedClock }}</span>
            <span v-if="quietModeActive" class="ml-2 rounded-full bg-indigo-100 text-indigo-700 px-2.5 py-0.5 text-xs font-bold">Tam Sessizlik</span>
          </p>
        </div>

        <button
          type="button"
          @click="router.push('/rol-sec')"
          class="rounded-2xl px-4 py-2 text-xs font-bold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          Rol Seçim Ekranı
        </button>
      </header>

      <!-- Sessiz "Takıldım / Kontrol Bekliyorum" Bildirimleri -->
      <div
        v-for="pKey in ['grade7', 'grade3']"
        :key="`help-${pKey}`"
        v-show="state.liveStatus?.[pKey]?.helpRequested"
        class="rounded-2xl px-4 py-3.5 bg-amber-50 border border-amber-300 text-amber-950 flex flex-wrap items-center justify-between gap-3 shadow-sm"
      >
        <div>
          <p class="text-sm font-bold">
            🙋 {{ pKey === 'grade7' ? '7. Sınıf (Oğlum)' : '3. Sınıf (Kızım)' }} sessiz yardım istiyor
          </p>
          <p class="text-xs opacity-85">{{ state.liveStatus?.[pKey]?.helpNote || 'Kontrol bekliyorum.' }}</p>
        </div>
        <button
          type="button"
          @click="acknowledgeHelpRequest(pKey)"
          class="rounded-xl px-4 py-1.5 text-xs font-extrabold bg-amber-400 hover:bg-amber-500 text-slate-900 cursor-pointer"
        >
          Görüldü / Geliyorum
        </button>
      </div>

      <!-- Hafta Sonu Ortak Aile Barı -->
      <FamilyGoalBar
        :family-goal="state.familyGoal"
        :xp7="state.rewards.grade7.xp"
        :stars3="state.rewards.grade3.stars"
        :weekly-xp7="g7WeeklyReward"
        :weekly-stars3="g3WeeklyReward"
        profile-id="parent"
        theme="pastel"
      />

      <!-- Canlı İki Çocuk Durumu -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div class="rounded-3xl p-5 bg-slate-900 text-slate-100 shadow-lg flex flex-col">
          <div class="flex items-start justify-between gap-3">
            <div>
              <span class="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                Oğlum • Koyu Tema
                <span v-if="state.liveStatus?.grade7?.working" class="ml-1 text-emerald-400">• Çalışıyor</span>
              </span>
              <h2 class="text-lg font-bold mt-0.5">7. Sınıf LGS Kokpiti</h2>
            </div>
            <span class="rounded-xl px-3 py-1 text-xs font-bold bg-sky-500/20 text-sky-300 tabular-nums">
              ⚡ {{ state.rewards.grade7.xp }} XP
            </span>
          </div>
          <p class="text-xs text-slate-300 mt-2">
            Bugün: <strong>{{ g7TodayLog.completedBlockIds.length }}/{{ g7TodayTotal }} blok</strong> • Çözülen soru: <strong>{{ g7TodayLog.questionsSolved || 0 }}</strong> • Haftalık: {{ g7WeeklySolved }}/{{ g7WeeklyMin }}
          </p>
          <!-- Kalıcı ROTA Aktarım Durumu (Oğlum) -->
          <div
            v-if="endOfDaySyncStatus.grade7?.submitted"
            class="mt-2.5 rounded-xl px-3 py-1.5 text-[11px] font-bold flex items-center justify-between gap-2 border"
            :class="
              endOfDaySyncStatus.grade7.rotaAktarildi
                ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                : 'bg-rose-500/20 border-rose-400/45 text-rose-200'
            "
          >
            <span>
              {{
                endOfDaySyncStatus.grade7.rotaAktarildi
                  ? `ROTA: SUCCESS ✓ (${formatSyncTime(endOfDaySyncStatus.grade7.rotaAktarimAt)})`
                  : `ROTA: GİTMEDİ ✕ (${endOfDaySyncStatus.grade7.toplamCozulen} soru bekliyor)`
              }}
            </span>
            <button
              v-if="!endOfDaySyncStatus.grade7.rotaAktarildi"
              type="button"
              :disabled="rotaBusy.grade7"
              @click="handleRetrySyncRota('grade7')"
              class="underline cursor-pointer shrink-0"
            >
              Gönder
            </button>
          </div>
          <div
            v-else
            class="mt-2.5 rounded-xl px-3 py-1.5 text-[11px] font-semibold bg-slate-800/80 border border-slate-700 text-slate-400"
          >
            ROTA: Bugün henüz gün sonu girilmedi
          </div>
          <div class="mt-4 flex flex-wrap gap-1.5">
            <span
              v-for="d in DAY_ORDER"
              :key="d"
              class="rounded-lg px-2 py-1 text-[11px] font-semibold tabular-nums"
              :class="d === dayIndex ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300'"
            >
              {{ DAY_SHORT_NAMES[d] }}: {{ PROFILES.grade7.schedule[d].minQuestions }}
            </span>
          </div>
          <button
            type="button"
            @click="openProfile('grade7')"
            class="mt-5 rounded-2xl py-2.5 text-sm font-bold bg-sky-400 hover:bg-sky-300 text-slate-950 transition cursor-pointer"
          >
            7. Sınıf Kokpitini Önizle →
          </button>
        </div>

        <div class="rounded-3xl p-5 bg-gradient-to-br from-white via-pink-50 to-rose-50 border border-pink-200 text-rose-950 shadow-lg flex flex-col">
          <div class="flex items-start justify-between gap-3">
            <div>
              <span class="text-[11px] font-bold uppercase tracking-wider text-pink-700">
                Kızım • Beyaz & Pembe Tema
                <span v-if="state.liveStatus?.grade3?.working" class="ml-1 text-emerald-700">• Çalışıyor</span>
              </span>
              <h2 class="text-lg font-bold mt-0.5">3. Sınıf Yıldız & Odak Ekranı</h2>
            </div>
            <span class="rounded-xl px-3 py-1 text-xs font-bold bg-pink-200/80 text-pink-900 tabular-nums">
              ⭐ {{ state.rewards.grade3.stars }} Yıldız
            </span>
          </div>
          <p class="text-xs text-rose-900/75 mt-2">
            Bugün: <strong>{{ g3TodayLog.completedBlockIds.length }}/{{ g3TodayTotal }} blok</strong> • Çözülen soru: <strong>{{ g3TodayLog.questionsSolved || 0 }}</strong> • Haftalık: {{ g3WeeklySolved }}/{{ g3WeeklyMin }}
          </p>
          <!-- Kalıcı ROTA Aktarım Durumu (Kızım) -->
          <div
            v-if="endOfDaySyncStatus.grade3?.submitted"
            class="mt-2.5 rounded-xl px-3 py-1.5 text-[11px] font-bold flex items-center justify-between gap-2 border"
            :class="
              endOfDaySyncStatus.grade3.rotaAktarildi
                ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                : 'bg-rose-100 border-rose-300 text-rose-900'
            "
          >
            <span>
              {{
                endOfDaySyncStatus.grade3.rotaAktarildi
                  ? `ROTA: SUCCESS ✓ (${formatSyncTime(endOfDaySyncStatus.grade3.rotaAktarimAt)})`
                  : `ROTA: GİTMEDİ ✕ (${endOfDaySyncStatus.grade3.toplamCozulen} soru bekliyor)`
              }}
            </span>
            <button
              v-if="!endOfDaySyncStatus.grade3.rotaAktarildi"
              type="button"
              :disabled="rotaBusy.grade3"
              @click="handleRetrySyncRota('grade3')"
              class="underline cursor-pointer shrink-0"
            >
              Gönder
            </button>
          </div>
          <div
            v-else
            class="mt-2.5 rounded-xl px-3 py-1.5 text-[11px] font-semibold bg-white border border-pink-200 text-pink-700/80"
          >
            ROTA: Bugün henüz gün sonu girilmedi
          </div>
          <div class="mt-4 flex flex-wrap gap-1.5">
            <span
              v-for="d in DAY_ORDER"
              :key="d"
              class="rounded-lg px-2 py-1 text-[11px] font-semibold tabular-nums"
              :class="d === dayIndex ? 'bg-pink-500 text-white' : 'bg-white text-pink-800 border border-pink-200'"
            >
              {{ DAY_SHORT_NAMES[d] }}: {{ PROFILES.grade3.schedule[d].minQuestions }}
            </span>
          </div>
          <button
            type="button"
            @click="openProfile('grade3')"
            class="mt-5 rounded-2xl py-2.5 text-sm font-bold bg-pink-500 hover:bg-pink-600 text-white transition cursor-pointer"
          >
            3. Sınıf Ekranını Önizle →
          </button>
        </div>
      </div>

      <!-- Yatma Görevi Onayı (Son Görev — Sadece Ebeveyn Onaylar) -->
      <section class="rounded-3xl p-5 bg-white border border-indigo-200 shadow-sm space-y-4">
        <div>
          <span class="text-[11px] font-bold uppercase tracking-wider text-indigo-600">Son Görev • Sadece Ebeveyn Onayı</span>
          <h3 class="text-base font-bold text-slate-900">🌙 Yatma Görevi & Oda Kontrolü</h3>
          <p class="text-xs text-slate-500 mt-0.5">
            Yatma görevi çocuk ekranında kilitlidir; yalnızca buradan onaylanabilir. Onaylamadan önce <strong>oda temizliği ve odanın toplu olup olmadığını</strong> kontrol edin.
          </p>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div
            v-for="pKey in ['grade7', 'grade3']"
            :key="`bedtime-${pKey}`"
            class="rounded-2xl p-4 border space-y-3"
            :class="
              getBedtimeBlockInfo(pKey).isFailed
                ? 'bg-rose-50/70 border-rose-200'
                : getBedtimeBlockInfo(pKey).isApproved
                  ? 'bg-emerald-50/70 border-emerald-200'
                  : 'bg-slate-50 border-slate-200'
            "
          >
            <div class="flex items-start justify-between gap-2">
              <div>
                <div class="text-sm font-bold text-slate-900">
                  {{ pKey === 'grade7' ? '7. Sınıf (Oğlum)' : '3. Sınıf (Kızım)' }}
                </div>
                <div v-if="getBedtimeBlockInfo(pKey).block" class="text-xs font-semibold text-slate-600 mt-0.5">
                  <span class="tabular-nums">{{ getBedtimeBlockInfo(pKey).block.start }}–{{ getBedtimeBlockInfo(pKey).block.end }}</span>
                  • {{ getBedtimeBlockInfo(pKey).block.title }}
                </div>
              </div>
              <span
                class="rounded-full px-2.5 py-0.5 text-[11px] font-bold shrink-0"
                :class="
                  getBedtimeBlockInfo(pKey).isApproved
                    ? getBedtimeBlockInfo(pKey).isFailed
                      ? 'bg-rose-200 text-rose-900'
                      : getBedtimeBlockInfo(pKey).isLate
                        ? 'bg-indigo-100 text-indigo-800'
                        : 'bg-emerald-200 text-emerald-900'
                    : 'bg-amber-100 text-amber-900'
                "
              >
                {{
                  getBedtimeBlockInfo(pKey).isApproved
                    ? getBedtimeBlockInfo(pKey).isFailed
                      ? `❌ Uymadı (-${PENALTY_RULES[pKey].failedBedtime} ${PENALTY_RULES[pKey].unit})`
                      : getBedtimeBlockInfo(pKey).isLate
                        ? '🌙 Geç Yattı (0 Puan)'
                        : '✅ Onaylandı'
                    : '⏳ Onay Bekliyor'
                }}
              </span>
            </div>

            <p v-if="getBedtimeBlockInfo(pKey).block?.detail" class="text-[11px] text-slate-600 leading-relaxed">
              {{ getBedtimeBlockInfo(pKey).block.detail }}
            </p>

            <!-- Ebeveyn Kontrol Maddeleri -->
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="chk in [
                  { key: 'el_yuz', label: '💧 El-yüz' },
                  { key: 'dis', label: '🪥 Diş fırçalama' },
                  { key: 'canta_oda', label: '🧹 Oda temizliği & odası toplu mu' },
                ]"
                :key="chk.key"
                type="button"
                @click="toggleBedtimeChecklistItem(pKey, chk.key)"
                class="rounded-xl px-2.5 py-1 text-[11px] font-bold border transition cursor-pointer"
                :class="
                  getBedtimeBlockInfo(pKey).checklist[chk.key]
                    ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                "
              >
                {{ getBedtimeBlockInfo(pKey).checklist[chk.key] ? '✓' : '○' }} {{ chk.label }}
              </button>
            </div>

            <!-- Ebeveyn Onay Butonları (3 Sade Seçenek) -->
            <div v-if="getBedtimeBlockInfo(pKey).block" class="flex flex-wrap items-center gap-2 pt-1">
              <template v-if="!getBedtimeBlockInfo(pKey).isApproved">
                <button
                  type="button"
                  @click="approvePastBlockAsParent(pKey, getBedtimeBlockInfo(pKey).block)"
                  class="flex-1 min-w-[160px] rounded-xl px-3 py-2 text-xs font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                >
                  Zamanında & Oda Toplu ✓
                </button>
                <button
                  type="button"
                  @click="markLateBedtime(pKey, getBedtimeBlockInfo(pKey).block)"
                  class="rounded-xl px-3 py-2 text-xs font-bold bg-indigo-100 hover:bg-indigo-200 text-indigo-900 border border-indigo-200 cursor-pointer"
                >
                  🌙 Geç Yattı (0)
                </button>
                <button
                  type="button"
                  @click="markFailedBedtime(pKey, getBedtimeBlockInfo(pKey).block)"
                  class="rounded-xl px-3 py-2 text-xs font-bold bg-rose-100 hover:bg-rose-200 text-rose-900 border border-rose-200 cursor-pointer"
                >
                  ❌ Uymadı (-{{ PENALTY_RULES[pKey].failedBedtime }} {{ PENALTY_RULES[pKey].unit }})
                </button>
              </template>
              <button
                v-else
                type="button"
                @click="revokeParentBlockApproval(pKey, getBedtimeBlockInfo(pKey).block)"
                class="rounded-xl px-3 py-1.5 text-[11px] font-bold bg-white border border-slate-300 text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Onayı Geri Al
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- Tek Bakışta Trafik Işığı Özeti (Son 7 Gün) + Mazeret Kalkanı -->
      <section class="rounded-3xl p-5 bg-white border border-slate-200 shadow-sm space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="text-base font-bold text-slate-900">Tek Bakışta Trafik Işığı Özeti (Son 7 Gün)</h3>
            <p class="text-xs text-slate-500">🟢 Zamanında • 🟡 Tampon/Geç Onay • 🔴 Eksik • 🛡️ Mazeret Kalkanı</p>
          </div>
          <div class="flex items-center gap-2">
            <input
              v-model="rewardDraft"
              type="text"
              placeholder="Ortak hafta sonu ödülü"
              class="rounded-xl border border-slate-300 px-3 py-1.5 text-xs bg-white w-48"
            />
            <button
              type="button"
              @click="saveRewardTitle"
              class="rounded-xl px-3 py-1.5 text-xs font-bold bg-indigo-600 text-white cursor-pointer"
            >
              Ödülü Kaydet
            </button>
          </div>
        </div>

        <p v-if="shieldMsg" class="text-xs font-semibold text-blue-800 bg-blue-50 border border-blue-200 rounded-xl px-3 py-2">
          {{ shieldMsg }}
        </p>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div
            v-for="item in [{ key: 'grade7', label: '7. Sınıf (Oğlum)', list: g7Traffic }, { key: 'grade3', label: '3. Sınıf (Kızım)', list: g3Traffic }]"
            :key="item.key"
            class="rounded-2xl p-3.5 bg-slate-50 border border-slate-200 space-y-2.5"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="text-sm font-bold text-slate-900">{{ item.label }}</span>
              <button
                type="button"
                :disabled="state.excuseShields?.[item.key]?.usedThisWeek"
                @click="handleExcuseShield(item.key)"
                class="rounded-xl px-2.5 py-1 text-[11px] font-bold border transition cursor-pointer disabled:opacity-50"
                :class="state.excuseShields?.[item.key]?.usedThisWeek ? 'bg-blue-100 border-blue-300 text-blue-800' : 'bg-white border-slate-300 text-slate-700 hover:bg-blue-50'"
              >
                {{ state.excuseShields?.[item.key]?.usedThisWeek ? '🛡️ Kalkan Kullanıldı' : '🛡️ Mazeret Kalkanı Ver (1/hf)' }}
              </button>
            </div>
            <div class="grid grid-cols-7 gap-1.5">
              <div
                v-for="d in item.list"
                :key="d.dateKey"
                class="rounded-xl py-1.5 text-center border text-[10px] font-bold"
                :class="{
                  'bg-emerald-100 border-emerald-300 text-emerald-900': d.status === 'green',
                  'bg-amber-100 border-amber-300 text-amber-900': d.status === 'yellow',
                  'bg-rose-100 border-rose-300 text-rose-900': d.status === 'red',
                  'bg-blue-100 border-blue-300 text-blue-900': d.status === 'blue',
                }"
                :title="`${d.dateKey}: ${d.label} (${d.completedCount}/${d.totalCount})`"
              >
                <div>{{ d.emoji }}</div>
                <div class="mt-0.5">{{ DAY_SHORT_NAMES[d.dayIndex] }}</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Pazar Akşamı 3 Satırlık Özet -->
      <section class="rounded-3xl p-5 bg-white border border-slate-200 shadow-sm space-y-3">
        <div>
          <span class="text-[11px] font-bold uppercase tracking-wider text-indigo-600">Haftalık Sade Özet</span>
          <h3 class="text-base font-bold text-slate-900">Pazar Akşamı 3 Satırlık Özet</h3>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div
            v-for="item in [{ key: 'grade7', label: '7. Sınıf (Oğlum)', sum: g7Sunday }, { key: 'grade3', label: '3. Sınıf (Kızım)', sum: g3Sunday }]"
            :key="`sun-${item.key}`"
            class="md:col-span-1 rounded-2xl p-4 bg-slate-50 border border-slate-200 space-y-2"
          >
            <div class="text-sm font-bold text-slate-900">{{ item.label }}</div>
            <div class="text-slate-700">
              <span class="font-semibold">1. Soru:</span> {{ item.sum.line1.text }}
            </div>
            <div class="text-slate-700">
              <span class="font-semibold">2. Zamanında:</span> {{ item.sum.line2.text }}
            </div>
            <div class="text-slate-700">
              <span class="font-semibold">3. Odak Ders:</span> {{ item.sum.line3.text }}
            </div>
          </div>
        </div>
      </section>

      <!-- Hızlı Canlı Kontrol (+20 dk Tampon & Zaman Testi) -->
      <div class="rounded-3xl p-5 bg-white border border-slate-200 shadow-sm space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 class="text-base font-bold text-slate-900 flex items-center gap-2">
              <Icons name="clock" :size="18" />
              Canlı Kontrol & Hızlı Test
            </h3>
            <p class="text-xs text-slate-500">
              +20 dk tamponu {{ syncStatus === 'live' ? 'Supabase Realtime ile iki çocuğun ekranına anında yansır' : 'yerel olarak uygulanır' }} (20:00–20:30 sabit kalır).
            </p>
          </div>
          <button
            type="button"
            @click="toggleBuffer"
            class="rounded-2xl px-4 py-2 text-xs font-bold transition cursor-pointer"
            :class="state.bufferEnabled ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'"
          >
            +20 dk Tampon: {{ state.bufferEnabled ? 'AÇIK' : 'KAPALI' }}
          </button>
        </div>

        <div class="flex flex-wrap gap-2">
          <button type="button" @click="quickSim('17:15', 1)" class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer">Pzt 17:15 (Ders)</button>
          <button type="button" @click="quickSim('19:58', 1)" class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-100 hover:bg-amber-200 text-amber-900 cursor-pointer">Pzt 19:58 (Uyarı)</button>
          <button type="button" @click="quickSim('20:05', 1)" class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-100 hover:bg-indigo-200 text-indigo-900 cursor-pointer">Pzt 20:05 (Tam Sessizlik)</button>
          <button type="button" @click="quickSim('19:15', 2)" class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-sky-100 hover:bg-sky-200 text-sky-900 cursor-pointer">Salı 19:15 (Yemek)</button>
          <button type="button" @click="quickSim('10:45', 0)" class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-100 hover:bg-emerald-200 text-emerald-900 cursor-pointer">Pazar 10:45 (Deneme)</button>
          <button
            v-if="state.simulation.enabled"
            type="button"
            @click="setSimulation({ enabled: false })"
            class="px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-100 hover:bg-rose-200 text-rose-800 cursor-pointer"
          >
            Gerçek Saate Dön
          </button>
        </div>
      </div>

      <!-- Ebeveyn PIN Kapısı (Program Editörü için) -->
      <section v-if="!editorUnlocked" class="rounded-3xl p-5 bg-white border border-indigo-200 shadow-sm space-y-3">
        <div>
          <span class="text-[11px] font-bold uppercase tracking-wider text-indigo-600">Program Editörü Kilidi</span>
          <h3 class="text-base font-bold text-slate-900">Ebeveyn PIN Doğrulaması</h3>
          <p class="text-xs text-slate-500 mt-0.5">
            <template v-if="isSupabaseConfigured">
              PIN sunucu tarafında <code>verify-pin</code> Edge Function ile doğrulanır (5 yanlışta 15 dk kilit).
            </template>
            <template v-else>
              Supabase henüz bağlı değil (<code>.env</code> eksik). Program Editörü ve YZ önerisi modülünü yerel önizleme modunda açabilirsiniz.
            </template>
          </p>
        </div>

        <form v-if="isSupabaseConfigured" @submit.prevent="submitPin" class="flex flex-wrap items-center gap-2.5">
          <input
            v-model="pinInput"
            type="password"
            inputmode="numeric"
            pattern="\d{4,8}"
            maxlength="8"
            :disabled="pinLocked || pinBusy"
            :placeholder="pinSetupMode ? 'Yeni 4–8 haneli PIN belirle' : '4–8 haneli PIN'"
            class="rounded-xl border border-slate-300 px-3.5 py-2 text-sm tabular-nums w-52"
          />
          <button
            type="submit"
            :disabled="pinLocked || pinBusy"
            class="rounded-xl px-4 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer disabled:opacity-50"
          >
            {{ pinBusy ? 'Kontrol ediliyor...' : (pinSetupMode ? 'PIN Oluştur & Aç' : 'Kilidi Aç') }}
          </button>
        </form>

        <div v-else>
          <button
            type="button"
            @click="unlockOfflinePreview"
            class="rounded-xl px-4 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
          >
            Program Editörünü Yerel Modda Aç
          </button>
        </div>

        <p v-if="pinError" class="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
          {{ pinError }}
        </p>
      </section>

      <!-- Program Editörü (PIN doğrulandıktan sonra görünür) -->
      <template v-else>
        <div class="flex justify-end">
          <button
            type="button"
            @click="lockEditor"
            class="text-xs font-semibold text-slate-500 hover:text-slate-800 underline cursor-pointer"
          >
            Editörü Kilitle
          </button>
        </div>

        <!-- Günlük İstisna Anahtarları (PIN Korumalı — Yalnızca Bugüne Özel) -->
        <section class="rounded-3xl p-5 bg-white border border-slate-200 shadow-sm space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="text-sm font-bold text-slate-900">Bugüne Özel Esneklik & Dönem Modu</h3>
              <p class="text-xs text-slate-500">Tatil / Bayram Modu açıldığında sabah alarmları otomatik sessize alınır.</p>
            </div>
            <div class="flex items-center gap-1.5">
              <button
                v-for="m in [{ id: 'okul', label: 'Okul' }, { id: 'sinav', label: 'Sınav' }, { id: 'tatil', label: 'Tatil / Bayram' }]"
                :key="m.id"
                type="button"
                @click="setDonemModu(m.id)"
                class="rounded-xl px-3 py-1.5 text-[11px] font-bold border transition cursor-pointer"
                :class="state.donemModu === m.id ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-700 border-slate-300'"
              >
                {{ m.label }}
              </button>
            </div>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div
              v-for="pKey in ['grade7', 'grade3']"
              :key="`ex-${pKey}`"
              class="rounded-2xl p-3.5 bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2"
            >
              <span class="text-xs font-bold text-slate-800">{{ pKey === 'grade7' ? '7. Sınıf (Oğlum)' : '3. Sınıf (Kızım)' }}</span>
              <div class="flex flex-wrap gap-2">
                <button
                  type="button"
                  @click="toggleCourseCancelled(pKey)"
                  class="rounded-xl px-3 py-1.5 text-[11px] font-bold border transition cursor-pointer"
                  :class="getDailyException(pKey).kursIptal ? 'bg-teal-600 text-white border-teal-600' : 'bg-white text-slate-700 border-slate-300'"
                >
                  {{ getDailyException(pKey).kursIptal ? 'Evde Gün AÇIK ✓' : 'Kurs / Judo İptal' }}
                </button>
                <button
                  type="button"
                  @click="toggleLightDay(pKey)"
                  class="rounded-xl px-3 py-1.5 text-[11px] font-bold border transition cursor-pointer"
                  :class="getDailyException(pKey).hafifGun ? 'bg-amber-400 text-slate-900 border-amber-400' : 'bg-white text-slate-700 border-slate-300'"
                >
                  {{ getDailyException(pKey).hafifGun ? 'Hafif Gün (-%25) AÇIK ✓' : 'Hafif Gün (-%25)' }}
                </button>
              </div>
            </div>
          </div>
        </section>

        <!-- Esnek 7 Günlük Sabah Alarmları & Uyku Saati (PIN Korumalı) -->
        <section class="rounded-3xl p-5 bg-white border border-slate-200 shadow-sm space-y-4">
          <div>
            <h3 class="text-sm font-bold text-slate-900">Esnek Sabah Alarmları (7 Gün) & Uyku Ekranı</h3>
            <p class="text-xs text-slate-500">Varsayılan: Pzt–Cum 08:00 (Açık), Cumartesi 09:00 (Açık), Pazar Kapalı.</p>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div
              v-for="pKey in ['grade7', 'grade3']"
              :key="`alarm-${pKey}`"
              class="rounded-2xl p-4 bg-slate-50 border border-slate-200 space-y-3"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-sm font-bold text-slate-900">{{ pKey === 'grade7' ? '7. Sınıf (Oğlum)' : '3. Sınıf (Kızım)' }}</span>
                <button
                  type="button"
                  @click="toggleCancelTomorrowAlarm(pKey)"
                  class="rounded-xl px-2.5 py-1 text-[11px] font-bold border transition cursor-pointer"
                  :class="state.morningAlarms?.[pKey]?.yarin_iptal_tarih ? 'bg-rose-100 border-rose-300 text-rose-800' : 'bg-white border-slate-300 text-slate-700'"
                >
                  {{ state.morningAlarms?.[pKey]?.yarin_iptal_tarih ? 'Yarınki Alarm İPTAL ✓' : 'Yarın Sabah Alarmı İptal' }}
                </button>
              </div>

              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div
                  v-for="g in [1,2,3,4,5,6,7]"
                  :key="`${pKey}-g${g}`"
                  class="rounded-xl p-2 bg-white border border-slate-200 space-y-1 text-[11px]"
                >
                  <label class="flex items-center justify-between font-bold cursor-pointer">
                    <span>{{ ['','Pzt','Sal','Çar','Per','Cum','Cmt','Paz'][g] }}</span>
                    <input
                      type="checkbox"
                      :checked="state.morningAlarms?.[pKey]?.gunler?.[g]?.aktif"
                      @change="updateMorningAlarmDay(pKey, g, { aktif: $event.target.checked })"
                      class="accent-emerald-600"
                    />
                  </label>
                  <input
                    type="time"
                    :value="state.morningAlarms?.[pKey]?.gunler?.[g]?.saat"
                    @input="updateMorningAlarmDay(pKey, g, { saat: $event.target.value })"
                    class="w-full rounded-lg border border-slate-200 px-1 py-0.5 text-[11px] tabular-nums"
                  />
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <label class="block">
                  <span class="text-[10px] font-semibold text-slate-600">Simsiyah Uyku</span>
                  <input
                    type="time"
                    :value="state.bedtimes?.[pKey]"
                    @input="updateBedtime(pKey, $event.target.value)"
                    class="mt-0.5 w-full rounded-xl border border-slate-300 px-2 py-1 text-xs bg-white tabular-nums"
                  />
                </label>
                <label class="sm:col-span-2 block">
                  <span class="text-[10px] font-semibold text-slate-600">Sabah Notu</span>
                  <input
                    type="text"
                    :value="state.morningAlarms?.[pKey]?.sabah_notu"
                    @input="updateMorningNote(pKey, $event.target.value)"
                    placeholder="Ör: Günaydın, harika bir gün olsun!"
                    class="mt-0.5 w-full rounded-xl border border-slate-300 px-2.5 py-1 text-xs bg-white"
                  />
                </label>
              </div>
            </div>
          </div>
        </section>

        <!-- Geçmiş / Kilitli Blok Onayı (Ebeveyn PIN'li) -->
        <section
          v-if="getLockedPastBlocks('grade7').length || getLockedPastBlocks('grade3').length"
          class="rounded-3xl p-5 bg-amber-50 border border-amber-200 space-y-3"
        >
          <h3 class="text-sm font-bold text-amber-950">Geçti • Ebeveyn Onayı Bekleyen Bloklar</h3>
          <div class="space-y-2">
            <template v-for="pKey in ['grade7', 'grade3']" :key="`lock-${pKey}`">
              <div
                v-for="item in getLockedPastBlocks(pKey)"
                :key="`${pKey}-${item.block.id}`"
                class="rounded-2xl p-3 bg-white border border-amber-200 flex flex-wrap items-center justify-between gap-2"
              >
                <div class="text-xs">
                  <strong class="text-slate-900">{{ pKey === 'grade7' ? '7. Sınıf' : '3. Sınıf' }}</strong>
                  <span class="mx-1.5 text-slate-500 tabular-nums">{{ item.block.start }}–{{ item.block.end }}</span>
                  <span>{{ item.block.title }}</span>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    @click="approvePastBlockAsParent(pKey, item.block)"
                    class="rounded-xl px-3 py-1.5 text-xs font-bold bg-amber-400 hover:bg-amber-500 text-slate-900 cursor-pointer"
                  >
                    Onayla & Kilidi Aç ✓
                  </button>
                </div>
              </div>
            </template>
          </div>
        </section>

        <ProgramEditor
          v-model:selected-profile="editorProfile"
          :get-day-blocks="getDayBlocks"
          :is-supabase-configured="isSupabaseConfigured"
          @load-seed="loadSeedTemplate"
          @add-block="addScheduleBlock"
          @edit-block="editScheduleBlock"
          @delete-block="removeScheduleBlock"
          @open-ai="aiModalOpen = true"
        />
      </template>

      <!-- Gelen Ödevler (Ebeveyn Girişi -> Çocuk Ekranında Teslim Tarihiyle Görünür) -->
      <section class="rounded-3xl p-5 bg-white border border-slate-200 shadow-sm space-y-4">
        <div>
          <span class="text-[11px] font-bold uppercase tracking-wider text-indigo-600">Ödev Takibi</span>
          <h3 class="text-base font-bold text-slate-900">Gelen Ödevler (Öğretmenden Alınanlar)</h3>
          <p class="text-xs text-slate-500 mt-0.5">
            Buraya eklediğin ödevler teslim tarihiyle birlikte çocuğun ekranındaki <strong>Gelen Ödevlerim</strong> kartında anında görünür.
          </p>
        </div>

        <form @submit.prevent="handleAddHomework" class="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
          <div class="sm:col-span-2">
            <label class="block text-[11px] font-bold text-slate-600 mb-1">Öğrenci</label>
            <select v-model="hwProfile" class="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white">
              <option value="grade7">7. Sınıf</option>
              <option value="grade3">3. Sınıf</option>
            </select>
          </div>
          <div class="sm:col-span-2">
            <label class="block text-[11px] font-bold text-slate-600 mb-1">Ders</label>
            <input v-model="hwDers" type="text" placeholder="Matematik" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white" />
          </div>
          <div class="sm:col-span-4">
            <label class="block text-[11px] font-bold text-slate-600 mb-1">Ödev İçeriği</label>
            <input v-model="hwIcerik" type="text" placeholder="Sayfa 42–45 arası sorular" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white" />
          </div>
          <div class="sm:col-span-2">
            <label class="block text-[11px] font-bold text-slate-600 mb-1">Teslim Tarihi</label>
            <input v-model="hwTeslim" type="date" class="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white" />
          </div>
          <button
            type="submit"
            :disabled="hwBusy"
            class="sm:col-span-2 rounded-xl px-4 py-2 text-xs font-extrabold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer disabled:opacity-50"
          >
            {{ hwBusy ? 'Ekleniyor...' : 'Ödev Ekle' }}
          </button>
        </form>

        <div
          v-if="hwMsg"
          class="rounded-xl px-3.5 py-2.5 text-xs font-bold border"
          :class="
            hwMsgType === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          "
        >
          {{ hwMsg }}
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div
            v-for="pKey in ['grade7', 'grade3']"
            :key="`hw-list-${pKey}`"
            class="rounded-2xl p-3.5 bg-slate-50 border border-slate-200 space-y-2"
          >
            <div class="text-xs font-bold text-slate-800">{{ pKey === 'grade7' ? '7. Sınıf (Oğlum)' : '3. Sınıf (Kızım)' }}</div>
            <div v-if="(homeworks[pKey] || []).length === 0" class="text-[11px] text-slate-500">Kayıtlı ödev yok.</div>
            <div
              v-for="hw in homeworks[pKey] || []"
              :key="hw.id"
              class="rounded-xl p-2.5 bg-white border border-slate-200 flex items-center justify-between gap-2 text-xs"
            >
              <div class="min-w-0">
                <div class="font-bold text-slate-900" :class="hw.tamamlandi ? 'line-through opacity-60' : ''">
                  {{ hw.ders }} <span class="font-normal text-slate-500">• Teslim: {{ hw.teslim_tarihi }}</span>
                </div>
                <div class="text-[11px] text-slate-600 truncate" :class="hw.tamamlandi ? 'line-through opacity-60' : ''">
                  {{ hw.icerik }}
                </div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  @click="handleToggleHomework(pKey, hw)"
                  class="rounded-lg px-2 py-1 text-[10px] font-bold cursor-pointer"
                  :class="hw.tamamlandi ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'"
                >
                  {{ hw.tamamlandi ? 'Yapıldı ✓' : 'Bekliyor' }}
                </button>
                <button
                  type="button"
                  @click="handleRemoveHomework(pKey, hw.id)"
                  class="rounded-lg px-2 py-1 text-[10px] font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  Sil
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Opsiyonel ROTA Köprüsü (6 Haneli Kod — Mail Eşleştirme YOK) -->
      <section class="rounded-3xl p-5 bg-white border border-slate-200 shadow-sm space-y-4">
        <div>
          <span class="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Opsiyonel ROTA Köprüsü</span>
          <h3 class="text-base font-bold text-slate-900">ROTA’ya Bağla (6 Haneli Tek Seferlik Kod)</h3>
          <p class="text-xs text-slate-500 mt-0.5">
            Kayıtlı olmayan çocuklarda Ritim tamamen bağımsız çalışır. Kayıtlı öğrenci için mail eşleştirmesi yerine yalnızca 6 haneli tek seferlik kod kullanılır.
          </p>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div
            v-for="pKey in ['grade7', 'grade3']"
            :key="pKey"
            class="rounded-2xl p-4 border space-y-2.5"
            :class="state.rotaBridge?.[pKey]?.rotaBagli ? 'bg-emerald-50/70 border-emerald-200' : 'bg-slate-50 border-slate-200'"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="text-sm font-bold text-slate-900">
                {{ pKey === 'grade7' ? '7. Sınıf (Oğlum)' : '3. Sınıf (Kızım)' }}
              </span>
              <span
                class="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                :class="
                  state.rotaBridge?.[pKey]?.rotaBagli && state.rotaBridge?.[pKey]?.tokenReady !== false
                    ? 'bg-emerald-200 text-emerald-900'
                    : state.rotaBridge?.[pKey]?.rotaBagli
                      ? 'bg-amber-200 text-amber-900'
                      : 'bg-slate-200 text-slate-700'
                "
              >
                {{
                  state.rotaBridge?.[pKey]?.rotaBagli && state.rotaBridge?.[pKey]?.tokenReady !== false
                    ? 'ROTA Bağlı'
                    : state.rotaBridge?.[pKey]?.rotaBagli
                      ? 'Yeniden Kod Gerekli'
                      : 'Bağımsız'
                }}
              </span>
            </div>

            <div v-if="state.rotaBridge?.[pKey]?.rotaBagli && state.rotaBridge?.[pKey]?.tokenReady !== false" class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-[11px] text-emerald-800">
                Sunucu köprüsü hazır (oku-birleştir-yaz aktif).
              </span>
              <div class="flex items-center gap-1.5">
                <button
                  type="button"
                  :disabled="rotaBusy[pKey]"
                  @click="handleRetrySyncRota(pKey)"
                  class="rounded-xl px-3 py-1.5 text-[11px] font-bold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
                >
                  Bugünü ROTA’ya Gönder
                </button>
                <button
                  type="button"
                  @click="handleDisconnectRota(pKey)"
                  class="rounded-xl px-3 py-1.5 text-[11px] font-bold bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 cursor-pointer"
                >
                  İptal
                </button>
              </div>
            </div>

            <div v-else class="space-y-2">
              <p v-if="state.rotaBridge?.[pKey]?.rotaBagli" class="text-[11px] font-semibold text-amber-800">
                ROTA oturum süresi doldu veya token eksik. ROTA’dan yeni 6 haneli kod alıp bağlayın — bekleyen bugünkü kayıt otomatik gönderilir.
              </p>
              <form @submit.prevent="handlePairRota(pKey)" class="flex items-center gap-2">
                <input
                  v-model="rotaCodes[pKey]"
                  type="text"
                  inputmode="numeric"
                  maxlength="6"
                  pattern="\d{6}"
                  placeholder="6 haneli kod"
                  class="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs tabular-nums bg-white"
                />
                <button
                  type="submit"
                  :disabled="rotaBusy[pKey]"
                  class="rounded-xl px-3.5 py-1.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-50"
                >
                  Bağla
                </button>
              </form>
            </div>

            <!-- Bugünün Kalıcı ROTA Aktarım Durumu (her yenilemede DB'den gelir!) -->
            <div
              v-if="endOfDaySyncStatus[pKey]?.submitted"
              class="rounded-xl px-3 py-2 text-[11px] font-bold border flex items-center justify-between gap-2"
              :class="
                endOfDaySyncStatus[pKey].rotaAktarildi
                  ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                  : 'bg-rose-100 border-rose-300 text-rose-900'
              "
            >
              <span>
                {{
                  endOfDaySyncStatus[pKey].rotaAktarildi
                    ? `Bugün (${endOfDaySyncStatus[pKey].toplamCozulen} soru, ${endOfDaySyncStatus[pKey].kitapSayfa} sf) → ROTA: SUCCESS ✓ ${formatSyncTime(endOfDaySyncStatus[pKey].rotaAktarimAt)}`
                    : `Bugün (${endOfDaySyncStatus[pKey].toplamCozulen} soru, ${endOfDaySyncStatus[pKey].kitapSayfa} sf) → ROTA: GİTMEDİ ✕`
                }}
              </span>
            </div>
            <div
              v-else
              class="rounded-xl px-3 py-1.5 text-[11px] font-semibold bg-white border border-slate-200 text-slate-500"
            >
              Bugün henüz gün sonu kaydı girilmedi.
            </div>

            <div
              v-if="rotaFeedback[pKey]"
              class="rounded-xl px-3 py-2 text-[11px] font-bold border"
              :class="
                rotaResultStatus[pKey] === 'success'
                  ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                  : rotaResultStatus[pKey] === 'error'
                    ? 'bg-rose-100 border-rose-300 text-rose-900'
                    : 'bg-slate-100 border-slate-200 text-slate-700'
              "
            >
              <span v-if="rotaResultStatus[pKey] === 'success'">SUCCESS ✓ — </span>
              <span v-else-if="rotaResultStatus[pKey] === 'error'">ERROR ✕ — </span>
              {{ rotaFeedback[pKey] }}
            </div>
          </div>
        </div>
      </section>

      <!-- Ayrı PWA Kurulum Linkleri (Her Cihaz Kendi Uygulamasını Kurar) -->
      <section class="rounded-3xl p-5 bg-white border border-slate-200 shadow-sm space-y-3">
        <div>
          <span class="text-[11px] font-bold uppercase tracking-wider text-indigo-600">Ayrı PWA Kurulumu</span>
          <h3 class="text-base font-bold text-slate-900">Her Cihaza Kendi Ekranını Kur</h3>
          <p class="text-xs text-slate-500">Öğrenci cihazlarında <strong>Ebeveyn</strong> sekmesi gizlidir ve <code>/ebeveyn</code> erişimi kilitlidir.</p>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div class="rounded-2xl p-3 bg-indigo-50 border border-indigo-200">
            <div class="font-bold text-indigo-900">Ebeveyn Telefonu</div>
            <div class="text-[11px] text-indigo-700 break-all mt-0.5">{{ pwaBaseUrl }}#/ebeveyn</div>
          </div>
          <div class="rounded-2xl p-3 bg-slate-900 text-slate-100 border border-slate-800">
            <div class="font-bold text-sky-300">7. Sınıf Tableti</div>
            <div class="text-[11px] text-slate-300 break-all mt-0.5">{{ pwaBaseUrl }}#/kokpit/grade7</div>
          </div>
          <div class="rounded-2xl p-3 bg-amber-50 border border-amber-200">
            <div class="font-bold text-amber-900">3. Sınıf Tableti</div>
            <div class="text-[11px] text-amber-800 break-all mt-0.5">{{ pwaBaseUrl }}#/kokpit/grade3</div>
          </div>
        </div>
      </section>

      <!-- Ortak Aile Kuralları -->
      <div class="rounded-3xl p-5 bg-white border border-slate-200 shadow-sm">
        <h3 class="text-sm font-bold text-slate-900 mb-2">Ortak Aile Kuralları</h3>
        <ul class="text-xs text-slate-600 space-y-1.5 list-disc list-inside">
          <li><strong>Akşam Yemeği:</strong> 18:30 (Salı günleri 19:00).</li>
          <li><strong>20:00–20:30 Tam Sessizlik:</strong> Küçük kardeş uyku saati; ekran otomatik loş moda geçer, alarmlar susar.</li>
          <li><strong>Hafta İçi Ekran:</strong> Pazartesi–Perşembe sıfır eğlence ekranı.</li>
          <li><strong>+20 dk Ufaklık Tamponu:</strong> 18:30 sonrası blokları kaydırırken 20:00–20:30 sessiz penceresi sabit kalır.</li>
        </ul>
      </div>
    </div>

    <AiScheduleModal
      :open="aiModalOpen"
      :profile-id="editorProfile"
      @close="aiModalOpen = false"
      @import-blocks="importAiScheduleBlocks"
    />

    <BottomNav :role="state.role" theme="parent" :is-quiet="false" />
  </div>
</template>
