import { reactive, computed, ref, watch } from 'vue'
import { loadState, saveState, clearState, createDefaultState, createDefaultProgressForDay } from '../utils/storage.js'
import { getDateKey, getWeekStartKey, getEffectiveNow, isQuietWindow, isQuietWarningWindow } from '../utils/timeEngine.js'
import { PROFILES, buildBedtimeDetail } from '../data/seedSchedule.js'
import {
  isSupabaseConfigured,
  configuredFamilyId,
  getParentSessionToken,
  setParentSessionToken,
} from '../services/supabaseClient.js'
import {
  fetchFamilySnapshot,
  pushBufferState,
  pushTaskCompletion,
  pushRewardTotal,
  seedDefaultScheduleToDb,
  insertProgramBlock,
  updateProgramBlock,
  deleteProgramBlock,
  replaceScheduleFromAi,
  subscribeFamilyRealtime,
  pushEndOfDayEntry,
  pairRotaOnServer,
  disconnectRotaOnServer,
  syncPendingRotaOnServer,
  addHomeworkOnServer,
  toggleHomeworkOnServer,
  deleteHomeworkOnServer,
  pushRotaBagliStatus,
  pushLiveStatus,
  pushDailyException,
} from '../services/syncService.js'
import { pairWithRotaCode, revokeRotaBridge, syncEndOfDayToRota } from '../services/rotaBridgeService.js'
import { dbRowToUiBlock, jsDayToGunNo, gunNoToJsDay } from '../utils/scheduleMapper.js'
import { computeTrafficLightDay, findReferenceBlockIndex, isParentOnlyApprovalBlock, PENALTY_RULES } from '../utils/disciplineEngine.js'
import {
  applyCourseCancelledDay,
  applyLightDayScaling,
  computeSundayThreeLineSummary,
} from '../utils/flexibilityEngine.js'
import {
  loadOfflineQueue,
  enqueueOfflineAction,
  flushOfflineQueue,
} from '../utils/offlineQueue.js'
import { getDefaultBedtime } from '../utils/morningSleepEngine.js'
import { createEmptyDailyRotaDraft, getDraftTotalQuestions } from '../utils/dailyRotaDraft.js'

const state = reactive(loadState())
if (!state.dailyRotaDrafts) state.dailyRotaDrafts = {}
if (!state.homeworks) state.homeworks = { grade7: [], grade3: [] }
if (!state.weeklyRewardLogs) state.weeklyRewardLogs = {}
if (!state.weeklyRewardAdjustments) state.weeklyRewardAdjustments = {}
const homeworks = reactive({
  grade7: Array.isArray(state.homeworks.grade7) ? [...state.homeworks.grade7] : [],
  grade3: Array.isArray(state.homeworks.grade3) ? [...state.homeworks.grade3] : [],
})
const endOfDaySyncStatus = reactive({
  grade7: null,
  grade3: null,
})
const serverWeeklyPoints = reactive({
  weekStart: null,
  grade7: null,
  grade3: null,
})
const nowRef = ref(getEffectiveNow(state.simulation))
const syncStatus = ref(isSupabaseConfigured ? 'connecting' : 'offline')
const lastSyncError = ref('')
const lastSyncAt = ref(null)
const parentVerified = ref(Boolean(getParentSessionToken()))
const isOnline = ref(typeof navigator !== 'undefined' ? navigator.onLine : true)
const pendingQueueCount = ref(loadOfflineQueue().length)
let tickerId = null
let heartbeatId = null
let unsubscribeRealtime = null
let realtimeStarted = false
let lastBufferMutationAt = 0
let bufferPushInFlight = false

/**
 * 60 saniyelik Realtime Heartbeat:
 * Gece boyunca açık kalan cihazlarda (ör. iPad / iOS 15.8) Wi-Fi kopması sonrası
 * bağlantıyı kontrol eder, gerekirse sessizce aile_durum ve kuyruğu yeniler.
 */
function startHeartbeat() {
  if (heartbeatId) return
  // Her 8 saniyede bir görünür sekmede sessiz çift taraflı senkronizasyon (iOS 15.8 + WebSocket düşmelerine %100 dayanıklı)
  heartbeatId = setInterval(async () => {
    if (!isSupabaseConfigured || !configuredFamilyId) return
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      isOnline.value = false
      return
    }
    isOnline.value = true
    await silentFlushQueue()
    const snapshotStartedAt = Date.now()
    try {
      const snapshot = await fetchFamilySnapshot(configuredFamilyId, getDateKey(nowRef.value))
      if (!snapshot) return
      const idToKey = {}
      snapshot.profiller?.forEach((p) => {
        const key = mapProfileRowToKey(p)
        state.dbProfileIds[key] = p.id
        idToKey[p.id] = key
        applyProfileRowToLocal(p, key)
      })
      if (snapshot.aileDurum) {
        const canApplyServerBuffer = !bufferPushInFlight
          && snapshotStartedAt > lastBufferMutationAt
          && (Date.now() - lastBufferMutationAt) > 5000
        if (canApplyServerBuffer) {
          const tampon = Number(snapshot.aileDurum.tampon_dk || 0)
          state.bufferEnabled = tampon > 0
          if (tampon > 0) state.bufferMinutes = tampon
        }
        if (snapshot.aileDurum.donem_modu) {
          state.donemModu = snapshot.aileDurum.donem_modu
        }
      }
      const today = getDateKey(nowRef.value)
      snapshot.gunlukGorevler?.forEach((g) => {
        const key = idToKey[g.profil_id]
        if (!key) return
        const logKey = `${key}:${today}`
        if (!state.dailyLogs[logKey]) state.dailyLogs[logKey] = createDefaultProgressForDay()
        const list = state.dailyLogs[logKey].completedBlockIds
        const idx = list.indexOf(g.blok_id)
        if (g.tamamlandi && idx === -1) list.push(g.blok_id)
        if (!g.tamamlandi && idx !== -1) list.splice(idx, 1)
      })
      snapshot.gunlukIstisnalar?.forEach((ex) => {
        const key = idToKey[ex.profil_id]
        if (!key) return
        state.dailyExceptions[`${key}:${ex.tarih || today}`] = {
          kursIptal: Boolean(ex.kurs_iptal),
          hafifGun: Boolean(ex.hafif_gun),
        }
      })
      applyGunSonuRowsToLocal(snapshot.gunSonuKayitlari, idToKey)
      applyHomeworkRowsToLocal(snapshot.odevler, idToKey)
      applyWeeklyPointsToLocal(snapshot.haftalikPuanlar, snapshot.haftaBaslangic, idToKey)
      syncStatus.value = 'live'
      lastSyncAt.value = new Date().toISOString()
    } catch {
      // Gece sessizce tekrar dener
    }
  }, 8_000)
}

startHeartbeat()

async function processOfflineQueueItem(item) {
  if (!isSupabaseConfigured) return true
  if (item.type === 'task_completion') {
    await pushTaskCompletion(item.payload)
    return true
  }
  if (item.type === 'reward_total') {
    await pushRewardTotal(item.payload)
    return true
  }
  if (item.type === 'daily_exception') {
    await pushDailyException(item.payload.profilId, item.payload.dateKey, item.payload.exception)
    return true
  }
  if (item.type === 'buffer_state') {
    await pushBufferState(item.payload.aileId, item.payload.tamponDk, item.payload.dateKey)
    return true
  }
  if (item.type === 'live_status') {
    await pushLiveStatus(item.payload.profilId, item.payload.patch)
    return true
  }
  return true
}

async function silentFlushQueue() {
  if (!isOnline.value || !isSupabaseConfigured) {
    pendingQueueCount.value = loadOfflineQueue().length
    return
  }
  const res = await flushOfflineQueue(processOfflineQueueItem)
  pendingQueueCount.value = res.remainingCount
  if (res.flushedCount > 0) {
    lastSyncAt.value = new Date().toISOString()
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    isOnline.value = true
    silentFlushQueue()
  })
  window.addEventListener('offline', () => {
    isOnline.value = false
  })
}

function startClock() {
  if (tickerId) return
  tickerId = setInterval(() => {
    nowRef.value = getEffectiveNow(state.simulation)
  }, 1000)
}

startClock()

// Tüm state değişikliklerini localStorage'a otomatik kaydet
watch(
  state,
  (val) => {
    saveState(val)
  },
  { deep: true }
)

function mapProfileRowToKey(row) {
  return row.mod === 'ilkokul' || Number(row.sinif) <= 4 ? 'grade3' : 'grade7'
}

function applyProgramRowsToLocal(rows, profileIdToKey) {
  const grouped = { grade7: {}, grade3: {} }
  for (const row of rows || []) {
    const key = profileIdToKey[row.profil_id]
    if (!key) continue
    const jsDay = gunNoToJsDay(row.gun_no)
    if (!grouped[key][jsDay]) grouped[key][jsDay] = []
    grouped[key][jsDay].push(dbRowToUiBlock(row))
  }
  ;['grade7', 'grade3'].forEach((k) => {
    if (Object.keys(grouped[k]).length > 0) {
      state.customSchedules[k] = grouped[k]
    }
  })
}

function sortHomeworks(list) {
  return [...(list || [])].sort((a, b) => {
    if (Boolean(a.tamamlandi) !== Boolean(b.tamamlandi)) {
      return a.tamamlandi ? 1 : -1
    }
    return String(a.teslim_tarihi || '').localeCompare(String(b.teslim_tarihi || ''))
  })
}

function applyHomeworkRowsToLocal(rows, idToKey) {
  const next = { grade7: [], grade3: [] }
  for (const row of rows || []) {
    const key = idToKey[row.profil_id]
    if (!key) continue
    next[key].push(row)
  }
  ;['grade7', 'grade3'].forEach((k) => {
    const localPending = (homeworks[k] || []).filter((item) => item?.localOnly)
    const merged = sortHomeworks([...next[k], ...localPending])
    homeworks[k] = merged
    state.homeworks[k] = merged
  })
}

function applyWeeklyPointsToLocal(haftalikPuanlar, haftaBaslangic, idToKey) {
  if (!haftalikPuanlar || typeof haftalikPuanlar !== 'object') return
  serverWeeklyPoints.weekStart = haftaBaslangic || getWeekStartKey(nowRef.value)
  serverWeeklyPoints.grade7 = 0
  serverWeeklyPoints.grade3 = 0
  for (const [profilId, total] of Object.entries(haftalikPuanlar)) {
    const key = idToKey[profilId]
    if (!key) continue
    serverWeeklyPoints[key] = Math.max(0, Number(total) || 0)
  }
}

function applyGunSonuRowsToLocal(rows, idToKey) {
  endOfDaySyncStatus.grade7 = null
  endOfDaySyncStatus.grade3 = null
  for (const row of rows || []) {
    const key = idToKey[row.profil_id]
    if (!key) continue
    endOfDaySyncStatus[key] = {
      submitted: true,
      tarih: row.tarih,
      toplamCozulen: Number(row.toplam_cozulen || 0),
      toplamDogru: Number(row.toplam_dogru || 0),
      toplamYanlis: Number(row.toplam_yanlis || 0),
      toplamNet: Number(row.toplam_net || 0),
      kitapSayfa: Number(row.kitap_sayfa || 0),
      rotaAktarildi: Boolean(row.rota_aktarildi),
      rotaAktarimAt: row.rota_aktarim_at || null,
      guncellendiAt: row.guncellendi_at || null,
    }
  }
}

function applyProfileRowToLocal(p, key) {
  if (key === 'grade7') state.rewards.grade7.xp = Number(p.xp || 0)
  if (key === 'grade3') state.rewards.grade3.stars = Number(p.yildiz || 0)

  if ('rota_bagli' in p || 'rota_token_hazir' in p) {
    state.rotaBridge[key] = {
      ...state.rotaBridge[key],
      rotaBagli: Boolean(p.rota_bagli),
      tokenReady: 'rota_token_hazir' in p ? Boolean(p.rota_token_hazir) : Boolean(state.rotaBridge[key]?.tokenReady),
    }
  }

  if ('calisiyor' in p || 'yardim_istegi' in p) {
    state.liveStatus[key] = {
      ...state.liveStatus[key],
      working: Boolean(p.calisiyor ?? state.liveStatus[key]?.working),
      helpRequested: Boolean(p.yardim_istegi ?? state.liveStatus[key]?.helpRequested),
      helpNote: p.yardim_notu ?? state.liveStatus[key]?.helpNote ?? '',
      helpAt: p.yardim_zamani ?? state.liveStatus[key]?.helpAt ?? null,
    }
  }
}

async function initSupabaseSync(force = false) {
  if (!isSupabaseConfigured || !configuredFamilyId) return
  if (realtimeStarted && !force) return
  if (force && unsubscribeRealtime) {
    unsubscribeRealtime()
    unsubscribeRealtime = null
  }
  realtimeStarted = true
  syncStatus.value = 'connecting'

  try {
    const snapshot = await fetchFamilySnapshot(configuredFamilyId, getDateKey(nowRef.value))
    if (snapshot) {
      const idToKey = {}
      snapshot.profiller.forEach((p) => {
        const key = mapProfileRowToKey(p)
        state.dbProfileIds[key] = p.id
        idToKey[p.id] = key
        applyProfileRowToLocal(p, key)
      })

      if (snapshot.aileDurum) {
        const tampon = Number(snapshot.aileDurum.tampon_dk || 0)
        state.bufferEnabled = tampon > 0
        if (tampon > 0) state.bufferMinutes = tampon
        if (snapshot.aileDurum.donem_modu) state.donemModu = snapshot.aileDurum.donem_modu
      }

      if (snapshot.programBloklari?.length > 0) {
        applyProgramRowsToLocal(snapshot.programBloklari, idToKey)
      }

      const today = getDateKey(nowRef.value)
      snapshot.gunlukGorevler?.forEach((g) => {
        const key = idToKey[g.profil_id]
        if (!key) return
        const logKey = `${key}:${today}`
        if (!state.dailyLogs[logKey]) state.dailyLogs[logKey] = createDefaultProgressForDay()
        const list = state.dailyLogs[logKey].completedBlockIds
        const idx = list.indexOf(g.blok_id)
        if (g.tamamlandi && idx === -1) list.push(g.blok_id)
        if (!g.tamamlandi && idx !== -1) list.splice(idx, 1)
      })
      applyGunSonuRowsToLocal(snapshot.gunSonuKayitlari, idToKey)
      applyHomeworkRowsToLocal(snapshot.odevler, idToKey)
      applyWeeklyPointsToLocal(snapshot.haftalikPuanlar, snapshot.haftaBaslangic, idToKey)

      lastSyncAt.value = new Date().toISOString()
    }
    syncStatus.value = 'live'
  } catch (err) {
    lastSyncError.value = err?.message || 'Supabase verisi alınamadı.'
    syncStatus.value = 'error'
  }

  unsubscribeRealtime = subscribeFamilyRealtime(configuredFamilyId, {
    onStatusChange(status) {
      if (status === 'SUBSCRIBED') syncStatus.value = 'live'
    },
    onAileDurum(payload) {
      const row = payload?.new
      if (!row || bufferPushInFlight) return
      const tampon = Number(row.tampon_dk || 0)
      state.bufferEnabled = tampon > 0
      if (tampon > 0) state.bufferMinutes = tampon
      lastSyncAt.value = new Date().toISOString()
    },
    onProfil(payload) {
      const row = payload?.new
      if (!row) return
      const key = mapProfileRowToKey(row)
      applyProfileRowToLocal(row, key)
      lastSyncAt.value = new Date().toISOString()
    },
    onGunlukGorev(payload) {
      const row = payload?.new
      if (!row) return
      const key = Object.entries(state.dbProfileIds).find(([, id]) => id === row.profil_id)?.[0]
      if (!key) return
      const logKey = `${key}:${row.tarih || getDateKey(nowRef.value)}`
      if (!state.dailyLogs[logKey]) state.dailyLogs[logKey] = createDefaultProgressForDay()
      const list = state.dailyLogs[logKey].completedBlockIds
      const idx = list.indexOf(row.blok_id)
      if (row.tamamlandi && idx === -1) list.push(row.blok_id)
      if (!row.tamamlandi && idx !== -1) list.splice(idx, 1)
      lastSyncAt.value = new Date().toISOString()
    },
    async onProgramBlok() {
      try {
        const snapshot = await fetchFamilySnapshot(configuredFamilyId, getDateKey(nowRef.value))
        if (!snapshot) return
        const idToKey = {}
        snapshot.profiller.forEach((p) => {
          idToKey[p.id] = mapProfileRowToKey(p)
        })
        applyProgramRowsToLocal(snapshot.programBloklari, idToKey)
        lastSyncAt.value = new Date().toISOString()
      } catch {
        // ignore transient refresh errors
      }
    },
  })
}

initSupabaseSync()

export function useAppState() {
  const effectiveNow = computed(() => nowRef.value)
  const dayIndex = computed(() => effectiveNow.value.getDay())
  const nowMinutes = computed(
    () => effectiveNow.value.getHours() * 60 + effectiveNow.value.getMinutes()
  )
  const nowSeconds = computed(() => effectiveNow.value.getSeconds())
  const formattedClock = computed(() => {
    const h = String(effectiveNow.value.getHours()).padStart(2, '0')
    const m = String(effectiveNow.value.getMinutes()).padStart(2, '0')
    const s = String(effectiveNow.value.getSeconds()).padStart(2, '0')
    return `${h}:${m}:${s}`
  })
  const formattedHHMM = computed(() => formattedClock.value.slice(0, 5))
  const todayKey = computed(() => getDateKey(effectiveNow.value))
  const weekStartKey = computed(() => getWeekStartKey(effectiveNow.value))

  const quietModeActive = computed(() => isQuietWindow(nowMinutes.value))
  const quietWarningActive = computed(() => isQuietWarningWindow(nowMinutes.value))

  function setRole(role) {
    state.role = role
  }

  function setParentVerified(flag, token = null) {
    parentVerified.value = Boolean(flag)
    setParentSessionToken(flag ? token : null)
    if (flag && token) {
      initSupabaseSync(true)
    }
  }

  function toggleSound() {
    state.soundEnabled = !state.soundEnabled
  }

  async function toggleBuffer() {
    const shiftMinutes = Math.max(1, Number(state.bufferMinutes) || 20)
    state.bufferMinutes = shiftMinutes
    state.bufferEnabled = !state.bufferEnabled
    lastBufferMutationAt = Date.now()
    if (state.bufferEnabled) {
      ensureDayLog('grade7').bufferUsed = true
      ensureDayLog('grade3').bufferUsed = true
    }
    if (isSupabaseConfigured && configuredFamilyId) {
      const tamponDk = state.bufferEnabled ? shiftMinutes : 0
      if (!isOnline.value) {
        enqueueOfflineAction({
          type: 'buffer_state',
          payload: { aileId: configuredFamilyId, tamponDk, dateKey: todayKey.value },
        })
        pendingQueueCount.value = loadOfflineQueue().length
        return
      }
      bufferPushInFlight = true
      try {
        await pushBufferState(configuredFamilyId, tamponDk, todayKey.value)
        lastBufferMutationAt = Date.now()
        lastSyncAt.value = new Date().toISOString()
      } catch (err) {
        enqueueOfflineAction({
          type: 'buffer_state',
          payload: { aileId: configuredFamilyId, tamponDk, dateKey: todayKey.value },
        })
        pendingQueueCount.value = loadOfflineQueue().length
        lastSyncError.value = err?.message || 'Tampon Supabase’e yazılamadı.'
      } finally {
        bufferPushInFlight = false
      }
    }
  }

  function setSimulation(patch) {
    Object.assign(state.simulation, patch)
    nowRef.value = getEffectiveNow(state.simulation)
  }

  function getLogKey(profileId, dateKey = todayKey.value) {
    return `${profileId}:${dateKey}`
  }

  function ensureDayLog(profileId, dateKey = todayKey.value) {
    const key = getLogKey(profileId, dateKey)
    if (!state.dailyLogs[key]) {
      state.dailyLogs[key] = createDefaultProgressForDay()
    }
    return state.dailyLogs[key]
  }

  function getDayLog(profileId, dateKey = todayKey.value) {
    const key = getLogKey(profileId, dateKey)
    return state.dailyLogs[key] || createDefaultProgressForDay()
  }

  /**
   * Bir profil ve gün için aktif blok listesini döndürür.
   * Önce Supabase / yerel düzenlenmiş (customSchedules) veriye, yoksa Faz 1 seed verisine bakar.
   */
  function getDayBlocks(profileId, jsDay = dayIndex.value) {
    const custom = state.customSchedules?.[profileId]?.[jsDay]
    if (Array.isArray(custom) && custom.length > 0) {
      return custom
    }
    return PROFILES[profileId]?.schedule?.[jsDay]?.blocks || []
  }

  function getDailyException(profileId, dateKey = todayKey.value) {
    return state.dailyExceptions?.[`${profileId}:${dateKey}`] || { kursIptal: false, hafifGun: false }
  }

  function getDayScheduleMeta(profileId, jsDay = dayIndex.value, dateKey = todayKey.value) {
    const seedDay = PROFILES[profileId]?.schedule?.[jsDay] || { minQuestions: 0, note: '', blocks: [] }
    let rawBlocks = [...getDayBlocks(profileId, jsDay)]
    // Eski DB şablonunda günün son yatma görevi eksikse varsayılan yatma bloğunu ekle
    if (rawBlocks.length > 0 && !rawBlocks.some((b) => isParentOnlyApprovalBlock(b))) {
      const seedSleep = (seedDay.blocks || []).find((b) => isParentOnlyApprovalBlock(b))
      if (seedSleep) {
        rawBlocks = [...rawBlocks, { ...seedSleep }].sort((a, b) => a.start.localeCompare(b.start))
      }
    }
    const customSum = rawBlocks.reduce((s, b) => s + Number(b.targetQuestions || 0), 0)
    const baseMin = customSum > 0 ? customSum : seedDay.minQuestions

    // Sadece ilgili güne özel istisnaları uygula (şablonu bozmaz!)
    const ex = jsDay === dayIndex.value ? getDailyException(profileId, dateKey) : { kursIptal: false, hafifGun: false }
    const afterCancel = applyCourseCancelledDay(rawBlocks, ex.kursIptal)
    const scaled = applyLightDayScaling(afterCancel, baseMin, ex.hafifGun)

    return {
      minQuestions: scaled.minQuestions,
      note: seedDay.note,
      blocks: scaled.blocks,
      isCustom: Boolean(state.customSchedules?.[profileId]?.[jsDay]?.length),
      kursIptal: Boolean(ex.kursIptal),
      hafifGun: Boolean(ex.hafifGun),
    }
  }

  async function setDailyException(profileId, patch, dateKey = todayKey.value) {
    const key = `${profileId}:${dateKey}`
    const next = { ...getDailyException(profileId, dateKey), ...patch }
    state.dailyExceptions[key] = next

    const dbProfilId = state.dbProfileIds[profileId]
    if (isSupabaseConfigured && dbProfilId) {
      if (!isOnline.value) {
        enqueueOfflineAction({
          type: 'daily_exception',
          payload: { profilId: dbProfilId, dateKey, exception: next },
        })
        pendingQueueCount.value = loadOfflineQueue().length
        return next
      }
      try {
        await pushDailyException(dbProfilId, dateKey, next)
        lastSyncAt.value = new Date().toISOString()
      } catch {
        enqueueOfflineAction({
          type: 'daily_exception',
          payload: { profilId: dbProfilId, dateKey, exception: next },
        })
        pendingQueueCount.value = loadOfflineQueue().length
      }
    }
    return next
  }

  function toggleCourseCancelled(profileId, dateKey = todayKey.value) {
    const ex = getDailyException(profileId, dateKey)
    return setDailyException(profileId, { kursIptal: !ex.kursIptal }, dateKey)
  }

  function toggleLightDay(profileId, dateKey = todayKey.value) {
    const ex = getDailyException(profileId, dateKey)
    return setDailyException(profileId, { hafifGun: !ex.hafifGun }, dateKey)
  }

  async function toggleBlockComplete(profileId, block, { role = 'student' } = {}) {
    // Son görev olan yatma/uyku bloğu yalnızca ebeveyn tarafından onaylanabilir!
    if (isParentOnlyApprovalBlock(block) && role !== 'parent') {
      return { completed: false, blocked: true, rewardDelta: 0 }
    }

    const log = ensureDayLog(profileId)
    const idx = log.completedBlockIds.indexOf(block.id)
    const rewardDelta = profileId === 'grade7' ? (block.xp || 20) : (block.stars || 2)
    let completed = false

    const wkKey = `${profileId}:${weekStartKey.value}`
    if (!state.weeklyRewardLogs) state.weeklyRewardLogs = {}

    if (idx === -1) {
      completed = true
      log.completedBlockIds.push(block.id)
      if (profileId === 'grade7') state.rewards.grade7.xp += rewardDelta
      else state.rewards.grade3.stars += rewardDelta
      state.weeklyRewardLogs[wkKey] = Math.max(0, Number(state.weeklyRewardLogs[wkKey] || 0) + rewardDelta)
      if (serverWeeklyPoints.weekStart === weekStartKey.value && typeof serverWeeklyPoints[profileId] === 'number') {
        serverWeeklyPoints[profileId] = Math.max(0, serverWeeklyPoints[profileId] + rewardDelta)
      }
      if (block.category === 'rota') log.rotaDone = true
    } else {
      completed = false
      log.completedBlockIds.splice(idx, 1)
      if (profileId === 'grade7') {
        state.rewards.grade7.xp = Math.max(0, state.rewards.grade7.xp - rewardDelta)
      } else {
        state.rewards.grade3.stars = Math.max(0, state.rewards.grade3.stars - rewardDelta)
      }
      state.weeklyRewardLogs[wkKey] = Math.max(0, Number(state.weeklyRewardLogs[wkKey] || 0) - rewardDelta)
      if (serverWeeklyPoints.weekStart === weekStartKey.value && typeof serverWeeklyPoints[profileId] === 'number') {
        serverWeeklyPoints[profileId] = Math.max(0, serverWeeklyPoints[profileId] - rewardDelta)
      }
      if (block.category === 'rota') log.rotaDone = false
    }

    const dbProfilId = state.dbProfileIds[profileId]
    if (isSupabaseConfigured && dbProfilId && typeof block.id === 'string' && block.id.includes('-') && block.id.length > 20) {
      const payload = {
        profilId: dbProfilId,
        blokId: block.id,
        tamamlandi: completed,
        xpKazanim: rewardDelta,
        tarih: todayKey.value,
        profileMod: profileId === 'grade3' ? 'ilkokul' : 'lgs',
        newRewardTotal: profileId === 'grade7' ? state.rewards.grade7.xp : state.rewards.grade3.stars,
      }
      if (!isOnline.value) {
        enqueueOfflineAction({ type: 'task_completion', payload })
        pendingQueueCount.value = loadOfflineQueue().length
      } else {
        try {
          await pushTaskCompletion(payload)
          lastSyncAt.value = new Date().toISOString()
        } catch (err) {
          enqueueOfflineAction({ type: 'task_completion', payload })
          pendingQueueCount.value = loadOfflineQueue().length
          lastSyncError.value = err?.message || 'Çevrimdışı kuyruğa alındı.'
        }
      }
    }

    return { completed, rewardDelta }
  }

  /**
   * Program Editörü: Hazır Faz 1 şablonunu tek tıkla sıfırla / DB'ye yükle.
   */
  async function loadSeedTemplate(profileId) {
    state.customSchedules[profileId] = {}
    const dbProfilId = state.dbProfileIds[profileId]
    if (isSupabaseConfigured && dbProfilId) {
      const inserted = await seedDefaultScheduleToDb(profileId, dbProfilId)
      const idToKey = { [dbProfilId]: profileId }
      applyProgramRowsToLocal(inserted, idToKey)
      lastSyncAt.value = new Date().toISOString()
    }
  }

  /**
   * Program Editörü: Belirli bir güne manuel blok ekle.
   */
  async function addScheduleBlock(profileId, jsDay, newBlock) {
    const current = [...getDayBlocks(profileId, jsDay)]
    const localBlock = {
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      start: newBlock.start,
      end: newBlock.end,
      title: newBlock.title,
      category: newBlock.category || 'questions',
      isQuiet: newBlock.category === 'quiet' || (newBlock.start === '20:00' && newBlock.end === '20:30'),
      targetQuestions: Number(newBlock.targetQuestions || 0),
      xp: newBlock.category === 'sleep' ? 10 : (Number(newBlock.targetQuestions || 0) > 0 ? Number(newBlock.targetQuestions) : 20),
      stars: newBlock.category === 'sleep' ? 1 : 2,
      detail: newBlock.detail || (
        newBlock.category === 'sleep'
          ? buildBedtimeDetail(newBlock.end || 'uyku saati', 'Ekranlar dışarıda.')
          : Number(newBlock.targetQuestions || 0) > 0
            ? `Hedef: ${newBlock.targetQuestions} soru`
            : 'Program bloğu'
      ),
    }

    const dbProfilId = state.dbProfileIds[profileId]
    if (isSupabaseConfigured && dbProfilId) {
      const inserted = await insertProgramBlock({
        profil_id: dbProfilId,
        gun_no: jsDayToGunNo(jsDay),
        baslangic: localBlock.start,
        bitis: localBlock.end,
        tur: localBlock.category,
        baslik: localBlock.title,
        soru_hedefi: localBlock.targetQuestions,
        sira: current.length,
      })
      localBlock.id = inserted.id
      lastSyncAt.value = new Date().toISOString()
    }

    current.push(localBlock)
    current.sort((a, b) => a.start.localeCompare(b.start))
    if (!state.customSchedules[profileId]) state.customSchedules[profileId] = {}
    state.customSchedules[profileId][jsDay] = current
  }

  async function editScheduleBlock(profileId, jsDay, blockId, patch) {
    const current = [...getDayBlocks(profileId, jsDay)]
    const idx = current.findIndex((b) => b.id === blockId)
    if (idx === -1) return
    const nextCat = patch.category ?? current[idx].category
    const updated = {
      ...current[idx],
      ...patch,
      isQuiet: nextCat === 'quiet' ||
        ((patch.start ?? current[idx].start) === '20:00' && (patch.end ?? current[idx].end) === '20:30'),
      targetQuestions: Number(patch.targetQuestions ?? current[idx].targetQuestions ?? 0),
      detail: patch.detail ?? (
        nextCat === 'sleep'
          ? buildBedtimeDetail(patch.end ?? current[idx].end ?? 'uyku saati', 'Ekranlar dışarıda.')
          : current[idx].detail
      ),
    }

    const dbProfilId = state.dbProfileIds[profileId]
    if (isSupabaseConfigured && dbProfilId && blockId.length > 20) {
      await updateProgramBlock(blockId, {
        baslangic: updated.start,
        bitis: updated.end,
        tur: updated.category,
        baslik: updated.title,
        soru_hedefi: updated.targetQuestions,
      })
      lastSyncAt.value = new Date().toISOString()
    }

    current[idx] = updated
    current.sort((a, b) => a.start.localeCompare(b.start))
    if (!state.customSchedules[profileId]) state.customSchedules[profileId] = {}
    state.customSchedules[profileId][jsDay] = current
  }

  async function removeScheduleBlock(profileId, jsDay, blockId) {
    const current = getDayBlocks(profileId, jsDay).filter((b) => b.id !== blockId)
    const dbProfilId = state.dbProfileIds[profileId]
    if (isSupabaseConfigured && dbProfilId && blockId.length > 20) {
      await deleteProgramBlock(blockId)
      lastSyncAt.value = new Date().toISOString()
    }
    if (!state.customSchedules[profileId]) state.customSchedules[profileId] = {}
    state.customSchedules[profileId][jsDay] = current
  }

  /**
   * YZ JSON önerisini tek tıkla aktif programa (ve bağlıysa Supabase program_bloklari tablosuna) aktarır.
   */
  async function importAiScheduleBlocks(profileId, aiBlocks) {
    const grouped = {}
    aiBlocks.forEach((b) => {
      const jsDay = gunNoToJsDay(b.gun_no)
      if (!grouped[jsDay]) grouped[jsDay] = []
      grouped[jsDay].push(
        dbRowToUiBlock({
          ...b,
          id: `ai-${Date.now()}-${b.gun_no}-${grouped[jsDay].length}`,
        })
      )
    })

    const dbProfilId = state.dbProfileIds[profileId]
    if (isSupabaseConfigured && dbProfilId) {
      const targetGunNos = [...new Set(aiBlocks.map((b) => b.gun_no))]
      const inserted = await replaceScheduleFromAi(dbProfilId, aiBlocks, targetGunNos)
      const byDay = { ...state.customSchedules[profileId] }
      targetGunNos.forEach((g) => {
        byDay[gunNoToJsDay(g)] = []
      })
      inserted.forEach((row) => {
        const jsDay = gunNoToJsDay(row.gun_no)
        if (!byDay[jsDay]) byDay[jsDay] = []
        byDay[jsDay].push(dbRowToUiBlock(row))
      })
      state.customSchedules[profileId] = byDay
      lastSyncAt.value = new Date().toISOString()
      return
    }

    state.customSchedules[profileId] = {
      ...state.customSchedules[profileId],
      ...grouped,
    }
  }

  function getDailyRotaDraft(profileId, dateKey = todayKey.value) {
    const key = `${profileId}:${dateKey}`
    if (!state.dailyRotaDrafts) state.dailyRotaDrafts = {}
    if (!state.dailyRotaDrafts[key]) {
      state.dailyRotaDrafts[key] = createEmptyDailyRotaDraft()
    }
    return state.dailyRotaDrafts[key]
  }

  async function saveDailySlotQuestions(profileId, slotKey, rows, block = null) {
    const draft = getDailyRotaDraft(profileId, todayKey.value)
    draft.slotLogs = {
      ...(draft.slotLogs || {}),
      [slotKey]: {
        rows: rows.map((r) => ({ ...r })),
        savedAt: new Date().toISOString(),
      },
    }
    const log = ensureDayLog(profileId)
    log.questionsSolved = getDraftTotalQuestions(draft)

    // İlgili zaman dilimi program akışında otomatik tamamlandı ✓ işaretlenir!
    if (block?.id && !log.completedBlockIds.includes(block.id)) {
      await toggleBlockComplete(profileId, block)
    }
  }

  async function saveDailyReadingAndWords(profileId, data, block = null) {
    const draft = getDailyRotaDraft(profileId, todayKey.value)
    draft.kitap_adi = data.kitap_adi ?? draft.kitap_adi
    draft.kitap_sayfa = Number(data.kitap_sayfa ?? draft.kitap_sayfa ?? 0)
    draft.kitap_bitti = Boolean(data.kitap_bitti ?? draft.kitap_bitti)
    if (Array.isArray(data.tr_kelimeler)) draft.tr_kelimeler = data.tr_kelimeler
    if (Array.isArray(data.ing_kelimeler)) draft.ing_kelimeler = data.ing_kelimeler
    if (Array.isArray(data.atasozu_deyimler)) draft.atasozu_deyimler = data.atasozu_deyimler

    const log = ensureDayLog(profileId)
    if (draft.kitap_sayfa > 0) log.readingPages = draft.kitap_sayfa

    if (block?.id && !log.completedBlockIds.includes(block.id)) {
      await toggleBlockComplete(profileId, block)
    }
  }

  async function addHomework(profileId, { ders, icerik, teslimTarihi }) {
    let dbProfilId = state.dbProfileIds[profileId]

    // Sayfa yeni açıldığında profil ID'leri henüz gelmediyse önce sunucudan çek
    if (isSupabaseConfigured && !dbProfilId && configuredFamilyId) {
      try {
        const snapshot = await fetchFamilySnapshot(configuredFamilyId, todayKey.value)
        if (snapshot?.profiller?.length) {
          snapshot.profiller.forEach((p) => {
            const key = mapProfileRowToKey(p)
            state.dbProfileIds[key] = p.id
            applyProfileRowToLocal(p, key)
          })
          dbProfilId = state.dbProfileIds[profileId]
        }
      } catch {
        // Aşağıda net hata döner
      }
    }

    if (isSupabaseConfigured && dbProfilId) {
      const res = await addHomeworkOnServer(dbProfilId, { ders, icerik, teslimTarihi })
      if (res?.ok && res.odev) {
        const sorted = sortHomeworks([...(homeworks[profileId] || []), res.odev])
        homeworks[profileId] = sorted
        state.homeworks[profileId] = sorted
        lastSyncAt.value = new Date().toISOString()
        return res
      }
      return {
        ok: false,
        error: res?.error || 'Ödev sunucuya kaydedilemedi.',
      }
    }

    if (isSupabaseConfigured && !dbProfilId) {
      return {
        ok: false,
        error: 'Öğrenci profili sunucudan yüklenemedi. İnternet bağlantısını kontrol edip tekrar deneyin.',
      }
    }

    const localItem = {
      id: `hw-${Date.now()}`,
      profil_id: profileId,
      ders,
      icerik,
      teslim_tarihi: teslimTarihi,
      tamamlandi: false,
      localOnly: true,
    }
    const sorted = sortHomeworks([...(homeworks[profileId] || []), localItem])
    homeworks[profileId] = sorted
    state.homeworks[profileId] = sorted
    return { ok: true, odev: localItem }
  }

  async function toggleHomework(profileId, hw) {
    const nextDone = !hw.tamamlandi
    const target = (homeworks[profileId] || []).find((x) => x.id === hw.id)
    if (target) {
      target.tamamlandi = nextDone
      homeworks[profileId] = sortHomeworks(homeworks[profileId])
      state.homeworks[profileId] = homeworks[profileId]
    }
    if (isSupabaseConfigured && typeof hw.id === 'string' && !hw.id.startsWith('hw-')) {
      const res = await toggleHomeworkOnServer(hw.id, nextDone)
      if (res && res.ok === false) {
        if (target) {
          target.tamamlandi = !nextDone
          homeworks[profileId] = sortHomeworks(homeworks[profileId])
          state.homeworks[profileId] = homeworks[profileId]
        }
        return res
      }
      lastSyncAt.value = new Date().toISOString()
    }
    return { ok: true }
  }

  async function removeHomework(profileId, odevId) {
    const prev = [...(homeworks[profileId] || [])]
    const next = prev.filter((x) => x.id !== odevId)
    homeworks[profileId] = next
    state.homeworks[profileId] = next
    if (isSupabaseConfigured && typeof odevId === 'string' && !odevId.startsWith('hw-')) {
      const res = await deleteHomeworkOnServer(odevId)
      if (res && res.ok === false) {
        homeworks[profileId] = prev
        state.homeworks[profileId] = prev
        return res
      }
      lastSyncAt.value = new Date().toISOString()
    }
    return { ok: true }
  }

  function getEndOfDayEntry(profileId, dateKey = todayKey.value) {
    return state.endOfDayEntries?.[`${profileId}:${dateKey}`] || null
  }

  async function saveEndOfDayEntry(profileId, entry, summary) {
    const key = `${profileId}:${todayKey.value}`
    const dbProfilId = state.dbProfileIds[profileId]

    let rotaResult = null
    let saved = {
      ...entry,
      tarih: todayKey.value,
      toplam_cozulen: summary.toplam_cozulen,
      toplam_dogru: summary.toplam_dogru,
      toplam_yanlis: summary.toplam_yanlis,
      toplam_net: summary.toplam_net,
      rota_aktarildi: false,
      rota_aktarim_at: null,
    }

    if (isSupabaseConfigured && dbProfilId) {
      // Sunucu tarafı (ritim-sync): Supabase kaydı + ROTA oku-birleştir-yaz tek seferde
      // (Token cihazlar arası kaybolmaz, CORS sorunu olmaz!)
      try {
        const res = await pushEndOfDayEntry(dbProfilId, saved, summary, todayKey.value)
        rotaResult = res?.rotaResult || null
        if (rotaResult?.ok && !rotaResult?.skipped) {
          saved.rota_aktarildi = true
          saved.rota_aktarim_at = rotaResult.syncedAt || new Date().toISOString()
        } else if (rotaResult?.reason === 'auth_expired' || rotaResult?.reason === 'missing_token') {
          state.rotaBridge[profileId] = {
            ...state.rotaBridge[profileId],
            rotaBagli: true,
            tokenReady: false,
          }
        }
        lastSyncAt.value = new Date().toISOString()
      } catch (err) {
        lastSyncError.value = err?.message || 'Gün sonu kaydı Supabase’e yazılamadı.'
        rotaResult = {
          ok: false,
          skipped: true,
          error: lastSyncError.value,
          message: lastSyncError.value,
        }
      }
    } else {
      const bridge = state.rotaBridge?.[profileId] || { rotaBagli: false, bridgeToken: null }
      rotaResult = await syncEndOfDayToRota({
        rotaBagli: bridge.rotaBagli,
        bridgeToken: bridge.bridgeToken,
        entry,
        profileId,
      })
      if (rotaResult?.ok && !rotaResult?.skipped) {
        saved.rota_aktarildi = true
        saved.rota_aktarim_at = rotaResult.syncedAt || new Date().toISOString()
      }
    }

    state.endOfDayEntries[key] = saved
    endOfDaySyncStatus[profileId] = {
      submitted: true,
      tarih: todayKey.value,
      toplamCozulen: Number(summary?.toplam_cozulen || 0),
      toplamDogru: Number(summary?.toplam_dogru || 0),
      toplamYanlis: Number(summary?.toplam_yanlis || 0),
      toplamNet: Number(summary?.toplam_net || 0),
      kitapSayfa: Number(entry?.kitap_sayfa || 0),
      rotaAktarildi: Boolean(saved.rota_aktarildi),
      rotaAktarimAt: saved.rota_aktarim_at || null,
      guncellendiAt: new Date().toISOString(),
    }

    // Günlük soru ve kitap sayısını otomatik güncelle
    const log = ensureDayLog(profileId)
    if (summary.toplam_cozulen > 0) log.questionsSolved = summary.toplam_cozulen
    if (Number(entry.kitap_sayfa) > 0) log.readingPages = Number(entry.kitap_sayfa)
    log.rotaDone = true

    // ROTA süre aşımı cezası önceden kesildiyse ve kayıt sonradan tamamlandıysa iade et
    if (log.rotaExpiredPenalized) {
      const rule = PENALTY_RULES[profileId] || PENALTY_RULES.grade7
      log.rotaExpiredPenalized = false
      addReward(profileId, rule.missedRota)
      syncRewardTotalToDb(profileId)
    }

    return { saved, rotaResult }
  }

  async function connectRotaBridge(profileId, sixDigitCode) {
    const dbProfilId = state.dbProfileIds[profileId]
    if (isSupabaseConfigured && dbProfilId) {
      const res = await pairRotaOnServer(dbProfilId, sixDigitCode, todayKey.value)
      if (!res?.ok) return res
      state.rotaBridge[profileId] = {
        rotaBagli: true,
        tokenReady: true,
        bridgeToken: null, // Token yalnızca sunucuda tutulur
        pairedAt: res.pairedAt || new Date().toISOString(),
      }
      if (res.pendingSync?.ok) {
        const key = `${profileId}:${todayKey.value}`
        if (state.endOfDayEntries[key]) {
          state.endOfDayEntries[key].rota_aktarildi = true
          state.endOfDayEntries[key].rota_aktarim_at = res.pendingSync.syncedAt || new Date().toISOString()
        }
        if (endOfDaySyncStatus[profileId]) {
          endOfDaySyncStatus[profileId].rotaAktarildi = true
          endOfDaySyncStatus[profileId].rotaAktarimAt = res.pendingSync.syncedAt || new Date().toISOString()
        }
      }
      lastSyncAt.value = new Date().toISOString()
      return res
    }

    const res = await pairWithRotaCode(profileId, sixDigitCode)
    if (!res.ok) return res

    state.rotaBridge[profileId] = {
      rotaBagli: true,
      tokenReady: true,
      bridgeToken: res.bridgeToken,
      pairedAt: new Date().toISOString(),
    }
    return res
  }

  async function disconnectRotaBridge(profileId) {
    const dbProfilId = state.dbProfileIds[profileId]
    if (isSupabaseConfigured && dbProfilId) {
      await disconnectRotaOnServer(dbProfilId).catch(() => {})
    } else {
      const current = state.rotaBridge[profileId]
      await revokeRotaBridge(current?.bridgeToken)
    }
    state.rotaBridge[profileId] = {
      rotaBagli: false,
      tokenReady: false,
      bridgeToken: null,
      pairedAt: null,
    }
    return { ok: true }
  }

  async function retrySyncTodayToRota(profileId, dateKey = todayKey.value) {
    const dbProfilId = state.dbProfileIds[profileId]
    if (!isSupabaseConfigured || !dbProfilId) {
      return { ok: false, error: 'Supabase bağlantısı aktif değil.' }
    }
    const res = await syncPendingRotaOnServer(dbProfilId, dateKey)
    if (res?.ok && res?.rotaResult?.ok) {
      const key = `${profileId}:${dateKey}`
      if (state.endOfDayEntries[key]) {
        state.endOfDayEntries[key].rota_aktarildi = true
        state.endOfDayEntries[key].rota_aktarim_at = res.rotaResult.syncedAt || new Date().toISOString()
      }
      if (endOfDaySyncStatus[profileId]) {
        endOfDaySyncStatus[profileId].rotaAktarildi = true
        endOfDaySyncStatus[profileId].rotaAktarimAt = res.rotaResult.syncedAt || new Date().toISOString()
      }
    } else if (res?.rotaResult?.reason === 'auth_expired' || res?.rotaResult?.reason === 'missing_token') {
      state.rotaBridge[profileId] = {
        ...state.rotaBridge[profileId],
        rotaBagli: true,
        tokenReady: false,
      }
    }
    return res
  }

  function addQuestions(profileId, delta) {
    const log = ensureDayLog(profileId)
    log.questionsSolved = Math.max(0, (log.questionsSolved || 0) + delta)
  }

  function incrementMetric(profileId, metric, delta = 1) {
    const log = ensureDayLog(profileId)
    log[metric] = Math.max(0, (log[metric] || 0) + delta)
  }

  function toggleRota(profileId) {
    const log = ensureDayLog(profileId)
    log.rotaDone = !log.rotaDone
  }

  function addReward(profileId, amount, { trackWeekly = true } = {}) {
    let actualDelta = 0
    if (profileId === 'grade7') {
      const prev = state.rewards.grade7.xp
      const next = Math.max(0, Math.round(prev + amount))
      state.rewards.grade7.xp = next
      actualDelta = next - prev
    } else {
      const prev = state.rewards.grade3.stars
      const next = Math.max(0, Math.round(prev + amount))
      state.rewards.grade3.stars = next
      actualDelta = next - prev
    }
    if (trackWeekly && actualDelta !== 0) {
      if (!state.weeklyRewardAdjustments) state.weeklyRewardAdjustments = {}
      const wkKey = `${profileId}:${weekStartKey.value}`
      state.weeklyRewardAdjustments[wkKey] = Number(state.weeklyRewardAdjustments[wkKey] || 0) + actualDelta
    }
    return actualDelta
  }

  /**
   * Hafta Sonu Ortak Aile Barı için YALNIZCA bu haftanın (Pazartesi–Pazar) puanını döndürür.
   * Her Pazartesi 00:00'da weekStartKey değiştiğinde otomatik 0'dan başlar.
   */
  function getWeeklyRewardPoints(profileId) {
    const wk = weekStartKey.value
    const wkKey = `${profileId}:${wk}`
    const baseBlockPts =
      serverWeeklyPoints.weekStart === wk && typeof serverWeeklyPoints[profileId] === 'number'
        ? serverWeeklyPoints[profileId]
        : Number(state.weeklyRewardLogs?.[wkKey] || 0)
    const adj = Number(state.weeklyRewardAdjustments?.[wkKey] || 0)
    return Math.max(0, Math.round(baseBlockPts + adj))
  }

  async function syncRewardTotalToDb(profileId) {
    const dbProfilId = state.dbProfileIds[profileId]
    if (!isSupabaseConfigured || !dbProfilId) return
    const payload = {
      profilId: dbProfilId,
      profileMod: profileId === 'grade3' ? 'ilkokul' : 'lgs',
      newRewardTotal: Math.max(0, Math.round(profileId === 'grade7' ? state.rewards.grade7.xp : state.rewards.grade3.stars)),
    }
    if (!isOnline.value) {
      enqueueOfflineAction({ type: 'reward_total', payload })
      pendingQueueCount.value = loadOfflineQueue().length
      return
    }
    try {
      await pushRewardTotal(payload)
      lastSyncAt.value = new Date().toISOString()
    } catch (err) {
      enqueueOfflineAction({ type: 'reward_total', payload })
      pendingQueueCount.value = loadOfflineQueue().length
      lastSyncError.value = err?.message || 'Puan güncellemesi çevrimdışı kuyruğa alındı.'
    }
  }

  /**
   * "Masadayım / Başladım" eşiği:
   * Küçük bir başlangıç puanı (+5 XP / +1 Yıldız) verir ve canlı durumu "Çalışıyor" yapar.
   */
  function markAtDesk(profileId, block) {
    const log = ensureDayLog(profileId)
    if (!Array.isArray(log.startedBlockIds)) log.startedBlockIds = []
    let awarded = 0
    if (!log.startedBlockIds.includes(block.id)) {
      log.startedBlockIds.push(block.id)
      awarded = profileId === 'grade7' ? 5 : 1
      addReward(profileId, awarded)
    }
    state.liveStatus[profileId] = {
      ...state.liveStatus[profileId],
      working: true,
      startedAt: new Date().toISOString(),
    }
    syncLiveStatusToDb(profileId, { working: true })
    return { awarded }
  }

  async function syncLiveStatusToDb(profileId, patch) {
    const dbProfilId = state.dbProfileIds[profileId]
    if (!isSupabaseConfigured || !dbProfilId) return
    if (!isOnline.value) {
      enqueueOfflineAction({ type: 'live_status', payload: { profilId: dbProfilId, patch } })
      pendingQueueCount.value = loadOfflineQueue().length
      return
    }
    try {
      await pushLiveStatus(dbProfilId, patch)
      lastSyncAt.value = new Date().toISOString()
    } catch {
      enqueueOfflineAction({ type: 'live_status', payload: { profilId: dbProfilId, patch } })
      pendingQueueCount.value = loadOfflineQueue().length
    }
  }

  /**
   * 3 saniyelik yaşa özel mikro kontrol kaydı:
   * - grade3: deskCheckDoneIds ("Masada sadece 1 defter, 1 kalem, 1 silgi mi var?")
   * - grade7: scratchpadCheckDoneIds ("Çözüm işlemlerini kağıda yazdın mı?")
   */
  function recordMicroCheck(profileId, blockId, checkType) {
    const log = ensureDayLog(profileId)
    const key = checkType === 'desk' ? 'deskCheckDoneIds' : 'scratchpadCheckDoneIds'
    if (!Array.isArray(log[key])) log[key] = []
    if (!log[key].includes(blockId)) {
      log[key].push(blockId)
    }
  }

  /**
   * Ebeveyn PIN onayı ile geçmiş / kilitli bloğu açıp tamamla (Trafik ışığı: Sarı).
   */
  async function syncBedtimeTaskToDb(profileId, block, { tamamlandi, xpKazanim = 0, dateKey = todayKey.value }) {
    const dbProfilId = state.dbProfileIds[profileId]
    if (!isSupabaseConfigured || !dbProfilId) return
    const isUuid = typeof block?.id === 'string' && block.id.includes('-') && block.id.length > 20
    if (!isUuid) {
      await syncRewardTotalToDb(profileId)
      return
    }
    const payload = {
      profilId: dbProfilId,
      blokId: block.id,
      tamamlandi: Boolean(tamamlandi),
      xpKazanim: Math.max(0, Math.round(xpKazanim)),
      tarih: dateKey,
      profileMod: profileId === 'grade3' ? 'ilkokul' : 'lgs',
      newRewardTotal: Math.max(0, Math.round(profileId === 'grade7' ? state.rewards.grade7.xp : state.rewards.grade3.stars)),
    }
    if (!isOnline.value) {
      enqueueOfflineAction({ type: 'task_completion', payload })
      pendingQueueCount.value = loadOfflineQueue().length
      return
    }
    try {
      await pushTaskCompletion(payload)
      lastSyncAt.value = new Date().toISOString()
    } catch (err) {
      enqueueOfflineAction({ type: 'task_completion', payload })
      pendingQueueCount.value = loadOfflineQueue().length
      lastSyncError.value = err?.message || 'Çevrimdışı kuyruğa alındı.'
    }
  }

  /**
   * Ebeveyn "Geç Yattı / Oda Eksik" işaretlediğinde:
   * - Ödül ve ceza yoktur (0 puan).
   * - Ertesi gün çocuk ekranında nazik hatırlatma mesajı gösterilir.
   */
  async function markLateBedtime(profileId, block, dateKey = todayKey.value) {
    const log = ensureDayLog(profileId, dateKey)
    if (!Array.isArray(log.parentApprovedBlockIds)) log.parentApprovedBlockIds = []
    if (!state.lateBedtimes) state.lateBedtimes = {}
    const key = `${profileId}:${dateKey}`
    state.lateBedtimes[key] = 'late'
    log.bedtimeOutcome = 'late'
    log.bedtimeRewardDelta = 0
    if (block?.id && !log.parentApprovedBlockIds.includes(block.id)) {
      log.parentApprovedBlockIds.push(block.id)
    }
    if (block?.id && !log.completedBlockIds.includes(block.id)) {
      log.completedBlockIds.push(block.id)
    }
    await syncBedtimeTaskToDb(profileId, block, { tamamlandi: true, xpKazanim: 0, dateKey })
  }

  /**
   * Ebeveyn "Kurala Uymadı / Oda Dağınık" işaretlediğinde:
   * - 7. Sınıf: -10 XP, 3. Sınıf: -2 ⭐ (0 tabanlı, Supabase'e kalıcı yazılır).
   * - Ertesi gün çocuk ekranında hatırlatma gösterilir.
   */
  async function markFailedBedtime(profileId, block, dateKey = todayKey.value) {
    const log = ensureDayLog(profileId, dateKey)
    if (!Array.isArray(log.parentApprovedBlockIds)) log.parentApprovedBlockIds = []
    if (!state.lateBedtimes) state.lateBedtimes = {}
    const key = `${profileId}:${dateKey}`
    const rule = PENALTY_RULES[profileId] || PENALTY_RULES.grade7
    if (log.bedtimeOutcome !== 'failed') {
      const actualDelta = addReward(profileId, -rule.failedBedtime)
      log.bedtimeOutcome = 'failed'
      log.bedtimeRewardDelta = actualDelta
    }
    state.lateBedtimes[key] = 'failed'
    if (block?.id && !log.parentApprovedBlockIds.includes(block.id)) {
      log.parentApprovedBlockIds.push(block.id)
    }
    if (block?.id && !log.completedBlockIds.includes(block.id)) {
      log.completedBlockIds.push(block.id)
    }
    await syncBedtimeTaskToDb(profileId, block, { tamamlandi: true, xpKazanim: 0, dateKey })
  }

  function getBedtimeChecklist(profileId, dateKey = todayKey.value) {
    const log = getDayLog(profileId, dateKey)
    return {
      el_yuz: Boolean(log.bedtimeChecklist?.el_yuz),
      dis: Boolean(log.bedtimeChecklist?.dis),
      canta_oda: Boolean(log.bedtimeChecklist?.canta_oda),
    }
  }

  function toggleBedtimeChecklistItem(profileId, itemKey, dateKey = todayKey.value) {
    const log = ensureDayLog(profileId, dateKey)
    if (!log.bedtimeChecklist) {
      log.bedtimeChecklist = { el_yuz: false, dis: false, canta_oda: false }
    }
    log.bedtimeChecklist[itemKey] = !log.bedtimeChecklist[itemKey]
    const entryKey = `${profileId}:${dateKey}`
    if (state.endOfDayEntries?.[entryKey]) {
      state.endOfDayEntries[entryKey].yatma_onaylari = {
        ...(state.endOfDayEntries[entryKey].yatma_onaylari || {}),
        ...log.bedtimeChecklist,
      }
    }
    return { ...log.bedtimeChecklist }
  }

  function getYesterdayBedtimeNotice(profileId) {
    const d = new Date(effectiveNow.value)
    d.setDate(d.getDate() - 1)
    const yKey = getDateKey(d)
    const val = state.lateBedtimes?.[`${profileId}:${yKey}`]
    if (!val) return null
    return val === 'failed' ? 'failed' : 'late'
  }

  function wasLateBedtimeYesterday(profileId) {
    return Boolean(getYesterdayBedtimeNotice(profileId))
  }

  /**
   * Otomatik kural cezası — Kaçırılan çalışma bloğu:
   * Geçmişte kalmış (refIndex - 2 ve daha eski) ve ne tamamlanmış ne de ebeveyn onaylı
   * olan her çalışma bloğu için YALNIZCA 1 KEZ hafif eksi puan uygular ve Supabase'e yazar:
   * - 7. Sınıf: -5 XP
   * - 3. Sınıf: -1 ⭐
   */
  function applyGentleMissedPenalties(profileId, blocks = [], currentMinutes = nowMinutes.value) {
    const log = ensureDayLog(profileId)
    if (log.excuseShieldUsed) return 0
    if (!Array.isArray(log.penalizedBlockIds)) log.penalizedBlockIds = []
    const refIdx = findReferenceBlockIndex(blocks, currentMinutes)
    if (refIdx < 2) return 0

    const rule = PENALTY_RULES[profileId] || PENALTY_RULES.grade7
    let totalPenalty = 0
    for (let i = 0; i <= refIdx - 2; i++) {
      const b = blocks[i]
      if (!b || b.isQuiet || isParentOnlyApprovalBlock(b) || b.category === 'meal' || b.category === 'reward') continue
      if (log.completedBlockIds.includes(b.id)) continue
      if ((log.parentApprovedBlockIds || []).includes(b.id)) continue
      if (log.penalizedBlockIds.includes(b.id)) continue

      log.penalizedBlockIds.push(b.id)
      addReward(profileId, -rule.missedBlock)
      totalPenalty += rule.missedBlock
    }
    if (totalPenalty > 0) {
      syncRewardTotalToDb(profileId)
    }
    return totalPenalty
  }

  /**
   * Otomatik kural cezası — Gün Sonu ROTA girilmezse (süre dolduğunda, gün başına 1 kez):
   * - 7. Sınıf: -10 XP
   * - 3. Sınıf: -2 ⭐
   */
  function applyMissedRotaPenalty(profileId, dateKey = todayKey.value) {
    const log = ensureDayLog(profileId, dateKey)
    if (log.excuseShieldUsed || log.rotaDone || log.rotaExpiredPenalized) return 0
    const rule = PENALTY_RULES[profileId] || PENALTY_RULES.grade7
    log.rotaExpiredPenalized = true
    addReward(profileId, -rule.missedRota)
    syncRewardTotalToDb(profileId)
    return rule.missedRota
  }

  async function approvePastBlockAsParent(profileId, block) {
    const log = ensureDayLog(profileId)
    if (!Array.isArray(log.parentApprovedBlockIds)) log.parentApprovedBlockIds = []
    if (!log.parentApprovedBlockIds.includes(block.id)) {
      log.parentApprovedBlockIds.push(block.id)
    }

    // Daha önce otomatik kaçırılan blok cezası kesildiyse ebeveyn onayıyla iade et
    if (Array.isArray(log.penalizedBlockIds) && log.penalizedBlockIds.includes(block.id)) {
      log.penalizedBlockIds = log.penalizedBlockIds.filter((id) => id !== block.id)
      const rule = PENALTY_RULES[profileId] || PENALTY_RULES.grade7
      addReward(profileId, rule.missedBlock)
    }

    if (isParentOnlyApprovalBlock(block)) {
      log.bedtimeChecklist = { el_yuz: true, dis: true, canta_oda: true }
      const entryKey = `${profileId}:${todayKey.value}`
      if (state.endOfDayEntries?.[entryKey]) {
        state.endOfDayEntries[entryKey].yatma_onaylari = { el_yuz: true, dis: true, canta_oda: true }
      }
      if (state.lateBedtimes?.[entryKey]) {
        delete state.lateBedtimes[entryKey]
      }
      log.bedtimeOutcome = 'on_time'
      const rewardDelta = profileId === 'grade7' ? (block.xp || 10) : (block.stars || 1)
      log.bedtimeRewardDelta = rewardDelta
    }
    if (!log.completedBlockIds.includes(block.id)) {
      await toggleBlockComplete(profileId, block, { role: 'parent' })
    }
  }

  async function revokeParentBlockApproval(profileId, block) {
    const log = ensureDayLog(profileId)
    if (Array.isArray(log.parentApprovedBlockIds)) {
      log.parentApprovedBlockIds = log.parentApprovedBlockIds.filter((id) => id !== block.id)
    }
    const entryKey = `${profileId}:${todayKey.value}`
    if (isParentOnlyApprovalBlock(block)) {
      const outcome = log.bedtimeOutcome || (state.lateBedtimes?.[entryKey] === 'failed' ? 'failed' : state.lateBedtimes?.[entryKey] ? 'late' : null)
      if (state.lateBedtimes?.[entryKey]) {
        delete state.lateBedtimes[entryKey]
      }
      const idx = log.completedBlockIds.indexOf(block.id)
      if (idx !== -1) log.completedBlockIds.splice(idx, 1)

      if (outcome === 'late' || outcome === 'failed') {
        const appliedDelta = Number(log.bedtimeRewardDelta || 0)
        if (appliedDelta !== 0) {
          addReward(profileId, -appliedDelta)
        }
        log.bedtimeOutcome = null
        log.bedtimeRewardDelta = 0
        await syncBedtimeTaskToDb(profileId, block, { tamamlandi: false, xpKazanim: 0, dateKey: todayKey.value })
        return
      }
      log.bedtimeOutcome = null
      log.bedtimeRewardDelta = 0
      const fullReward = profileId === 'grade7' ? (block.xp || 10) : (block.stars || 1)
      addReward(profileId, -fullReward, { trackWeekly: false })
      const wkKey = `${profileId}:${weekStartKey.value}`
      state.weeklyRewardLogs[wkKey] = Math.max(0, Number(state.weeklyRewardLogs?.[wkKey] || 0) - fullReward)
      if (serverWeeklyPoints.weekStart === weekStartKey.value && typeof serverWeeklyPoints[profileId] === 'number') {
        serverWeeklyPoints[profileId] = Math.max(0, serverWeeklyPoints[profileId] - fullReward)
      }
      await syncBedtimeTaskToDb(profileId, block, { tamamlandi: false, xpKazanim: 0, dateKey: todayKey.value })
      return
    }
    if (log.completedBlockIds.includes(block.id)) {
      await toggleBlockComplete(profileId, block, { role: 'parent' })
    }
  }

  /**
   * Haftalık 1 Mazeret Kalkanı (ebeveyn onayıyla seriyi kurtarır, bugünkü otomatik cezaları iade eder).
   */
  function applyExcuseShield(profileId, dateKey = todayKey.value) {
    if (state.excuseShields[profileId]?.usedThisWeek) {
      return { ok: false, error: 'Bu haftaki mazeret kalkanı zaten kullanıldı.' }
    }
    const log = ensureDayLog(profileId, dateKey)
    log.excuseShieldUsed = true
    const rule = PENALTY_RULES[profileId] || PENALTY_RULES.grade7
    let refunded = 0
    if (Array.isArray(log.penalizedBlockIds) && log.penalizedBlockIds.length > 0) {
      refunded += log.penalizedBlockIds.length * rule.missedBlock
      log.penalizedBlockIds = []
    }
    if (log.rotaExpiredPenalized) {
      refunded += rule.missedRota
      log.rotaExpiredPenalized = false
    }
    if (refunded > 0) {
      addReward(profileId, refunded)
      syncRewardTotalToDb(profileId)
    }
    state.excuseShields[profileId] = {
      usedThisWeek: true,
      lastUsedDate: dateKey,
    }
    return { ok: true, refunded }
  }

  /**
   * Sessiz "Takıldım / Kontrol Bekliyorum" düğmesi (ebeveyn paneline sessiz bildirim).
   */
  function sendQuietHelpRequest(profileId, note = 'Yardım / kontrol bekliyorum') {
    const helpAt = new Date().toISOString()
    const patch = {
      helpRequested: true,
      helpNote: note,
      helpAt,
    }
    state.liveStatus[profileId] = {
      ...state.liveStatus[profileId],
      ...patch,
    }
    syncLiveStatusToDb(profileId, patch)
  }

  function acknowledgeHelpRequest(profileId) {
    const patch = {
      helpRequested: false,
      helpNote: '',
      helpAt: null,
    }
    state.liveStatus[profileId] = {
      ...state.liveStatus[profileId],
      ...patch,
    }
    syncLiveStatusToDb(profileId, patch)
  }

  function updateFamilyGoalReward(patch) {
    Object.assign(state.familyGoal, patch)
  }

  /**
   * Ebeveyn paneli için son 7 günün trafik ışığı özeti (🟢/🟡/🔴/🛡️).
   */
  function getTrafficLightHistory(profileId, days = 7) {
    const out = []
    const base = new Date(effectiveNow.value)
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(base)
      d.setDate(base.getDate() - i)
      const dateKey = getDateKey(d)
      const jsDay = d.getDay()
      const log = state.dailyLogs[`${profileId}:${dateKey}`]
      const ex = state.dailyExceptions?.[`${profileId}:${dateKey}`]
      const totalCount = getDayBlocks(profileId, jsDay).length
      const info = computeTrafficLightDay({
        completedCount: log?.completedBlockIds?.length || 0,
        totalCount,
        bufferUsed: Boolean(log?.bufferUsed),
        parentApprovedCount: log?.parentApprovedBlockIds?.length || 0,
        excuseShieldUsed: Boolean(log?.excuseShieldUsed),
        lightDay: Boolean(ex?.hafifGun),
      })
      out.push({
        dateKey,
        dayIndex: jsDay,
        ...info,
        completedCount: log?.completedBlockIds?.length || 0,
        totalCount,
      })
    }
    return out
  }

  function getSundaySummary(profileId) {
    const profile = getProfile(profileId)
    const prefix = `${profileId}:`
    const endOfDayEntries = Object.entries(state.endOfDayEntries || {})
      .filter(([k]) => k.startsWith(prefix))
      .map(([, v]) => v)
    return computeSundayThreeLineSummary({
      weeklySolved: getWeeklySolvedQuestions(profileId),
      weeklyTarget: profile.weeklyQuestionTarget || 0,
      trafficHistory: getTrafficLightHistory(profileId, 7),
      endOfDayEntries,
    })
  }

  function setForceDarkTheme(enabled) {
    state.forceDarkTheme = Boolean(enabled)
  }

  function setDonemModu(mode) {
    if (['okul', 'sinav', 'tatil'].includes(mode)) {
      state.donemModu = mode
    }
  }

  function updateMorningAlarmDay(profileId, gunNo, patch) {
    if (!state.morningAlarms[profileId]?.gunler) return
    state.morningAlarms[profileId].gunler[gunNo] = {
      ...state.morningAlarms[profileId].gunler[gunNo],
      ...patch,
    }
  }

  function toggleCancelTomorrowAlarm(profileId) {
    const tomorrow = new Date(effectiveNow.value)
    tomorrow.setDate(tomorrow.getDate() + 1)
    const tomorrowKey = getDateKey(tomorrow)
    const current = state.morningAlarms[profileId]?.yarin_iptal_tarih
    state.morningAlarms[profileId].yarin_iptal_tarih = current === tomorrowKey ? null : tomorrowKey
  }

  function updateMorningNote(profileId, note) {
    state.morningAlarms[profileId].sabah_notu = String(note || '')
  }

  function updateBedtime(profileId, hhmm) {
    state.bedtimes[profileId] = hhmm || getDefaultBedtime(profileId)
  }

  function getBadgeStats(profileId) {
    const prefix = `${profileId}:`
    const entries = Object.entries(state.dailyLogs).filter(([k]) => k.startsWith(prefix))
    const readingDays = entries.filter(([, l]) => (l?.readingPages || 0) > 0).length
    const deskChecks = entries.reduce((s, [, l]) => s + (l?.deskCheckDoneIds?.length || 0), 0)
    return { readingDays, deskChecks }
  }

  function getWeeklySolvedQuestions(profileId) {
    const prefix = `${profileId}:`
    const wk = weekStartKey.value
    return Object.entries(state.dailyLogs)
      .filter(([k]) => {
        if (!k.startsWith(prefix)) return false
        const dKey = k.slice(prefix.length)
        return dKey >= wk
      })
      .reduce((sum, [, log]) => sum + (log?.questionsSolved || 0), 0)
  }

  function resetAllData() {
    if (unsubscribeRealtime) {
      unsubscribeRealtime()
      unsubscribeRealtime = null
      realtimeStarted = false
    }
    clearState()
    const fresh = createDefaultState()
    Object.keys(state).forEach((k) => {
      delete state[k]
    })
    Object.assign(state, fresh)
    homeworks.grade7 = []
    homeworks.grade3 = []
    endOfDaySyncStatus.grade7 = null
    endOfDaySyncStatus.grade3 = null
    serverWeeklyPoints.weekStart = null
    serverWeeklyPoints.grade7 = null
    serverWeeklyPoints.grade3 = null
    parentVerified.value = false
    setParentSessionToken(null)
    nowRef.value = getEffectiveNow(state.simulation)
  }

  function getProfile(profileId) {
    return PROFILES[profileId] || PROFILES.grade7
  }

  return {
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
    weekStartKey,
    quietModeActive,
    quietWarningActive,
    syncStatus,
    lastSyncError,
    lastSyncAt,
    parentVerified,
    isOnline,
    pendingQueueCount,
    isSupabaseConfigured,
    setRole,
    setParentVerified,
    toggleSound,
    toggleBuffer,
    setSimulation,
    getDayLog,
    getDayBlocks,
    getDayScheduleMeta,
    getDailyException,
    toggleCourseCancelled,
    toggleLightDay,
    getSundaySummary,
    setForceDarkTheme,
    setDonemModu,
    updateMorningAlarmDay,
    toggleCancelTomorrowAlarm,
    updateMorningNote,
    updateBedtime,
    toggleBlockComplete,
    loadSeedTemplate,
    addScheduleBlock,
    editScheduleBlock,
    removeScheduleBlock,
    importAiScheduleBlocks,
    getEndOfDayEntry,
    getDailyRotaDraft,
    saveDailySlotQuestions,
    saveDailyReadingAndWords,
    addHomework,
    toggleHomework,
    removeHomework,
    saveEndOfDayEntry,
    connectRotaBridge,
    disconnectRotaBridge,
    retrySyncTodayToRota,
    addQuestions,
    incrementMetric,
    toggleRota,
    addReward,
    markAtDesk,
    recordMicroCheck,
    approvePastBlockAsParent,
    revokeParentBlockApproval,
    markLateBedtime,
    markFailedBedtime,
    getBedtimeChecklist,
    toggleBedtimeChecklistItem,
    getYesterdayBedtimeNotice,
    wasLateBedtimeYesterday,
    applyGentleMissedPenalties,
    applyMissedRotaPenalty,
    applyExcuseShield,
    sendQuietHelpRequest,
    acknowledgeHelpRequest,
    updateFamilyGoalReward,
    getTrafficLightHistory,
    getBadgeStats,
    getWeeklyRewardPoints,
    getWeeklySolvedQuestions,
    resetAllData,
    getProfile,
  }
}
