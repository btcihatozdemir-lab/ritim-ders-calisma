import { createDefaultMorningAlarmConfig, DEFAULT_BEDTIMES } from './morningSleepEngine.js'

const STORAGE_KEY = 'ritim_app_state_v1'

export function createDefaultProgressForDay() {
  return {
    completedBlockIds: [],
    startedBlockIds: [],
    parentApprovedBlockIds: [],
    penalizedBlockIds: [],
    rotaExpiredPenalized: false,
    bedtimeOutcome: null, // null | 'on_time' | 'late' | 'failed'
    bedtimeRewardDelta: 0,
    deskCheckDoneIds: [],
    scratchpadCheckDoneIds: [],
    bufferUsed: false,
    excuseShieldUsed: false,
    questionsSolved: 0,
    readingPages: 0,
    engWords: 0,
    trWords: 0,
    proverbs: 0,
    idioms: 0,
    rotaDone: false,
  }
}

export function createDefaultState() {
  return {
    version: 1,
    role: null, // null | 'grade7' | 'grade3' | 'parent'
    soundEnabled: true,
    bufferEnabled: false,
    bufferMinutes: 20,
    simulation: {
      enabled: false,
      dayIndex: 1, // Pazartesi
      time: '19:55',
    },
    rewards: {
      grade7: { xp: 0, streak: 1 },
      grade3: { stars: 0, streak: 1 },
    },
    // Key format: `${profileId}:${dateKey}`
    dailyLogs: {},
    // Manuel veya YZ ile düzenlenmiş özel program blokları (offline + cache)
    // Shape: { grade7: { 1: [...], ... }, grade3: { 1: [...], ... } }
    customSchedules: {
      grade7: {},
      grade3: {},
    },
    // Supabase profil UUID eşlemesi (yapılandırıldığında dolar)
    dbProfileIds: {
      grade7: null,
      grade3: null,
    },
    // Faz 3: Gün sonu tam kayıtları (key: `${profileId}:${dateKey}`)
    endOfDayEntries: {},
    // Öğretmen ödevleri yerel önbelleği
    homeworks: {
      grade7: [],
      grade3: [],
    },
    // Gün içi parçalı ROTA taslakları (key: `${profileId}:${dateKey}`)
    dailyRotaDrafts: {},
    // Ebeveynin "Yatılmadı / Geç Yattı" işaretlediği günler (key: `${profileId}:${dateKey}`)
    lateBedtimes: {},
    // Faz 3: Opsiyonel ROTA köprü durumu (varsayılan bağımsız: rotaBagli=false)
    rotaBridge: {
      grade7: { rotaBagli: false, bridgeToken: null, pairedAt: null },
      grade3: { rotaBagli: false, bridgeToken: null, pairedAt: null },
    },
    // Faz 2.5: Canlı "Çalışıyor" durumu ve sessiz "Takıldım" bildirimi
    liveStatus: {
      grade7: { working: false, startedAt: null, helpRequested: false, helpNote: '', helpAt: null },
      grade3: { working: false, startedAt: null, helpRequested: false, helpNote: '', helpAt: null },
    },
    // Faz 2.5: Haftalık 1 Mazeret Kalkanı (seri kurtarma)
    excuseShields: {
      grade7: { usedThisWeek: false, lastUsedDate: null },
      grade3: { usedThisWeek: false, lastUsedDate: null },
    },
    // Faz 2.5: Hafta Sonu Ortak Aile Barı (yarıştırmayan ödül — her Pazartesi sıfırlanır)
    familyGoal: {
      rewardTitle: 'Film Gecesi + Patlamış Mısır',
      xpTarget: 1200,
      starsTarget: 80,
      thresholdPct: 80,
    },
    // Haftalık puan takibi (key: `${profileId}:${weekStartKey}`) — her Pazartesi 0'dan başlar
    weeklyRewardLogs: {},
    weeklyRewardAdjustments: {},
    // Faz 2.6: Tek güne özel istisnalar (key: `${profileId}:${dateKey}`)
    dailyExceptions: {},
    // Faz 2.8: Esnek 7 günlük sabah alarmları, uyku saati, sürekli koyu tema ve dönem modu
    donemModu: 'okul', // 'okul' | 'sinav' | 'tatil'
    forceDarkTheme: false,
    bedtimes: {
      grade7: DEFAULT_BEDTIMES.grade7,
      grade3: DEFAULT_BEDTIMES.grade3,
    },
    morningAlarms: {
      grade7: createDefaultMorningAlarmConfig(),
      grade3: createDefaultMorningAlarmConfig(),
    },
  }
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return createDefaultState()
    const parsed = JSON.parse(raw)
    const fallback = createDefaultState()
    return {
      ...fallback,
      ...parsed,
      simulation: {
        ...fallback.simulation,
        ...(parsed.simulation || {}),
      },
      rewards: {
        grade7: { ...fallback.rewards.grade7, ...(parsed.rewards?.grade7 || {}) },
        grade3: { ...fallback.rewards.grade3, ...(parsed.rewards?.grade3 || {}) },
      },
      dailyLogs: parsed.dailyLogs || {},
      customSchedules: {
        grade7: parsed.customSchedules?.grade7 || {},
        grade3: parsed.customSchedules?.grade3 || {},
      },
      dbProfileIds: {
        grade7: parsed.dbProfileIds?.grade7 || null,
        grade3: parsed.dbProfileIds?.grade3 || null,
      },
      endOfDayEntries: parsed.endOfDayEntries || {},
      homeworks: {
        grade7: Array.isArray(parsed.homeworks?.grade7) ? parsed.homeworks.grade7 : [],
        grade3: Array.isArray(parsed.homeworks?.grade3) ? parsed.homeworks.grade3 : [],
      },
      dailyRotaDrafts: parsed.dailyRotaDrafts || {},
      lateBedtimes: parsed.lateBedtimes || {},
      rotaBridge: {
        grade7: { ...fallback.rotaBridge.grade7, ...(parsed.rotaBridge?.grade7 || {}) },
        grade3: { ...fallback.rotaBridge.grade3, ...(parsed.rotaBridge?.grade3 || {}) },
      },
      liveStatus: {
        grade7: { ...fallback.liveStatus.grade7, ...(parsed.liveStatus?.grade7 || {}) },
        grade3: { ...fallback.liveStatus.grade3, ...(parsed.liveStatus?.grade3 || {}) },
      },
      excuseShields: {
        grade7: { ...fallback.excuseShields.grade7, ...(parsed.excuseShields?.grade7 || {}) },
        grade3: { ...fallback.excuseShields.grade3, ...(parsed.excuseShields?.grade3 || {}) },
      },
      familyGoal: {
        rewardTitle: parsed.familyGoal?.rewardTitle || fallback.familyGoal.rewardTitle,
        xpTarget: fallback.familyGoal.xpTarget,
        starsTarget: fallback.familyGoal.starsTarget,
        thresholdPct: fallback.familyGoal.thresholdPct,
      },
      weeklyRewardLogs: parsed.weeklyRewardLogs || {},
      weeklyRewardAdjustments: parsed.weeklyRewardAdjustments || {},
      dailyExceptions: parsed.dailyExceptions || {},
      donemModu: parsed.donemModu || 'okul',
      forceDarkTheme: Boolean(parsed.forceDarkTheme),
      bedtimes: {
        ...fallback.bedtimes,
        ...(parsed.bedtimes || {}),
      },
      morningAlarms: {
        grade7: {
          ...fallback.morningAlarms.grade7,
          ...(parsed.morningAlarms?.grade7 || {}),
          gunler: {
            ...fallback.morningAlarms.grade7.gunler,
            ...(parsed.morningAlarms?.grade7?.gunler || {}),
          },
        },
        grade3: {
          ...fallback.morningAlarms.grade3,
          ...(parsed.morningAlarms?.grade3 || {}),
          gunler: {
            ...fallback.morningAlarms.grade3.gunler,
            ...(parsed.morningAlarms?.grade3?.gunler || {}),
          },
        },
      },
    }
  } catch {
    return createDefaultState()
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Depolama kotası veya gizli mod durumunda sessizce geç
  }
}

export function clearState() {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}
