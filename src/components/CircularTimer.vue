<script setup>
import { computed, ref, watch } from 'vue'
import { formatCountdown } from '../utils/timeEngine.js'
import { DEFAULT_SUBJECTS, calculateNet } from '../utils/endOfDayLogic.js'
import {
  validateSlotQuestionRows,
  normalizeDigitInput,
  blockNonDigitKeydown,
} from '../utils/dailyRotaDraft.js'
import Icons from './Icons.vue'

const props = defineProps({
  blockInfo: { type: Object, required: true },
  profileId: { type: String, default: 'grade7' },
  theme: { type: String, default: 'dark' }, // 'dark' | 'pastel'
  isQuiet: { type: Boolean, default: false },
  currentTimeLabel: { type: String, default: '' },
  activeAccess: { type: Object, default: null },
  isCompleted: { type: Boolean, default: false },
  isParentApproved: { type: Boolean, default: false },
  draft: { type: Object, default: () => ({ slotLogs: {} }) },
  // Kart içi sağ tarafa yaslı dikey hızlı aksiyon durumları
  helpRequested: { type: Boolean, default: false },
  rotaSubmitted: { type: Boolean, default: false },
  rotaSynced: { type: Boolean, default: false },
  bufferEnabled: { type: Boolean, default: false },
  soundEnabled: { type: Boolean, default: true },
})

const emit = defineEmits([
  'toggle-complete',
  'save-slot-questions',
  'save-reading-words',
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

// Aktif bloğun ROTA veri türü ('questions' | 'reading' | 'rota' | 'simple')
const blockDataMode = computed(() => {
  const b = props.blockInfo.active
  if (!b) return 'none'
  if (b.category === 'questions' || b.category === 'exam') return 'questions'
  if (b.category === 'reading') return 'reading'
  if (b.category === 'rota') return 'rota'
  // Başlıkta kitap/kelime geçiyorsa yine okuma modunu aç
  const titleLower = String(b.title || '').toLocaleLowerCase('tr-TR')
  if (titleLower.includes('kitap') || titleLower.includes('kelime') || titleLower.includes('atasözü')) {
    return 'reading'
  }
  if (titleLower.includes('soru') || titleLower.includes('deneme')) {
    return 'questions'
  }
  return 'simple'
})

const approveButtonLabel = computed(() => {
  if (props.isParentApproved) return 'Ebeveyn Onaylı ✓'
  if (props.isCompleted) return 'Tamamlandı ✓'
  if (props.activeAccess?.status === 'locked_parent_only') return '🔒 Sadece Ebeveyn Onaylar'
  if (props.activeAccess?.status === 'locked_duration') {
    return props.activeAccess.label || 'Son 5 dk açılacak'
  }
  if (props.activeAccess?.status === 'locked_past') return 'Ebeveyn Onayı Bekliyor'
  if (blockDataMode.value === 'rota') return 'Gün Sonu Özetini Onayla & Gönder'
  if (props.activeAccess?.canComplete) return 'Bu Saati Onayla'
  return 'Onay Kilitli'
})

// Soru Çözümü yerel satırları (yalnızca aktif blok 'questions' ve son 5 dk açıldığında gösterilir)
const subjects = computed(() => DEFAULT_SUBJECTS[props.profileId] || DEFAULT_SUBJECTS.grade7)
const questionRows = ref([])
const inlineError = ref('')

// Kitap & Kelime yerel alanları (yalnızca aktif blok 'reading' ve son 5 dk açıldığında gösterilir)
const bookTitle = ref('')
const bookPages = ref('')
const bookFinished = ref(false)
const trWord = ref({ kelime: '', anlam: '' })
const ingWord = ref({ kelime: '', anlam: '' })
const idiom = ref({ ifade: '', anlam: '' })

function toEditableDigits(val, keepZero = false) {
  if (val === '' || val === null || val === undefined) return ''
  const num = Math.max(0, Math.floor(Number(val) || 0))
  if (num === 0 && !keepZero) return ''
  return String(num)
}

function syncInlineFields() {
  const b = props.blockInfo.active
  inlineError.value = ''
  const existing = b?.id ? props.draft?.slotLogs?.[b.id]?.rows : null
  if (Array.isArray(existing) && existing.length > 0) {
    questionRows.value = existing.map((r) => ({
      ders: r.ders || subjects.value[0],
      cozulen: toEditableDigits(r.cozulen, false),
      dogru: toEditableDigits(r.dogru, true),
      yanlis: toEditableDigits(r.yanlis, true),
    }))
  } else {
    questionRows.value = [{ ders: subjects.value[0], cozulen: '', dogru: '', yanlis: '' }]
  }
  bookTitle.value = props.draft?.kitap_adi || ''
  bookPages.value = toEditableDigits(props.draft?.kitap_sayfa, false)
  bookFinished.value = Boolean(props.draft?.kitap_bitti)
  trWord.value = props.draft?.tr_kelimeler?.[0] ? { ...props.draft.tr_kelimeler[0] } : { kelime: '', anlam: '' }
  ingWord.value = props.draft?.ing_kelimeler?.[0] ? { ...props.draft.ing_kelimeler[0] } : { kelime: '', anlam: '' }
  idiom.value = props.draft?.atasozu_deyimler?.[0] ? { ...props.draft.atasozu_deyimler[0] } : { ifade: '', anlam: '' }
}

// DİKKAT: Tek getter yerine dizi kaynakları izlenir; aksi halde blockInfo her saniye yenilendiği için tüm alanlar her saniye silinir!
watch(
  [() => props.blockInfo.active?.id, () => props.profileId],
  syncInlineFields,
  { immediate: true }
)

function isSubjectDisabled(subject, currentIdx) {
  return questionRows.value.some((r, idx) => idx !== currentIdx && r.ders === subject)
}

function addQuestionRow() {
  const used = new Set(questionRows.value.map((r) => r.ders))
  const next = subjects.value.find((s) => !used.has(s))
  if (!next) {
    inlineError.value = 'Tüm dersler zaten eklendi.'
    return
  }
  questionRows.value.push({ ders: next, cozulen: '', dogru: '', yanlis: '' })
  inlineError.value = ''
}

function removeQuestionRow(idx) {
  if (questionRows.value.length <= 1) return
  questionRows.value.splice(idx, 1)
  inlineError.value = ''
}

function rowBos(row) {
  const s = Math.max(0, Number(row.cozulen) || 0)
  const d = Math.max(0, Number(row.dogru) || 0)
  const y = Math.max(0, Number(row.yanlis) || 0)
  return Math.max(0, s - d - y)
}

function rowNet(row) {
  return calculateNet(Number(row.dogru) || 0, Number(row.yanlis) || 0, props.profileId)
}

function onRowDigitInput(row, field, event) {
  const clean = normalizeDigitInput(event?.target?.value)
  if (event?.target && event.target.value !== clean) {
    event.target.value = clean
  }
  row[field] = clean
}

function onBookPagesInput(event) {
  const clean = normalizeDigitInput(event?.target?.value)
  if (event?.target && event.target.value !== clean) {
    event.target.value = clean
  }
  bookPages.value = clean
}

function submitInlineQuestions() {
  inlineError.value = ''
  const normalized = questionRows.value.map((r) => ({
    ders: r.ders,
    cozulen: Number(r.cozulen),
    dogru: Number(r.dogru || 0),
    yanlis: Number(r.yanlis || 0),
  }))
  const check = validateSlotQuestionRows(normalized)
  if (!check.ok) {
    inlineError.value = check.error
    return
  }
  emit('save-slot-questions', {
    slotKey: props.blockInfo.active?.id || 'general',
    block: props.blockInfo.active,
    rows: normalized,
  })
}

function submitInlineReading() {
  inlineError.value = ''
  const pages = Math.max(0, Math.floor(Number(bookPages.value) || 0))
  const hasBook = pages > 0 || String(bookTitle.value || '').trim().length > 0
  const hasWord = String(trWord.value.kelime || '').trim().length > 0
    || String(ingWord.value.kelime || '').trim().length > 0
    || String(idiom.value.ifade || '').trim().length > 0

  if (!hasBook && !hasWord) {
    inlineError.value = 'En azından okunan sayfa veya 1 kelime/deyim girmelisin.'
    return
  }

  emit('save-reading-words', {
    block: props.blockInfo.active,
    data: {
      kitap_adi: String(bookTitle.value || '').trim(),
      kitap_sayfa: pages,
      kitap_bitti: Boolean(bookFinished.value),
      tr_kelimeler: String(trWord.value.kelime || '').trim() ? [{ ...trWord.value }] : [],
      ing_kelimeler: String(ingWord.value.kelime || '').trim() ? [{ ...ingWord.value }] : [],
      atasozu_deyimler: String(idiom.value.ifade || '').trim() ? [{ ...idiom.value, tur: 'deyim' }] : [],
    },
  })
}
</script>

<template>
  <div
    class="rounded-3xl p-3.5 sm:p-4 transition-all duration-500 border backdrop-blur-md shadow-xl max-h-[82vh] overflow-y-auto"
    :class="[
      isQuiet
        ? 'bg-indigo-950/92 border-indigo-400/35 text-indigo-100'
        : theme === 'pastel'
          ? 'bg-white/95 border-pink-200 shadow-pink-100/80 text-rose-950'
          : 'bg-slate-900/95 border-slate-700/85 shadow-slate-950/70 text-slate-100'
    ]"
  >
    <div class="flex items-stretch gap-3 sm:gap-4">
      <!-- Sol + Orta Alan: Sayaç + Net Görev Açıklaması + (Son 5 dk açılan) Veri / Onay Alanı -->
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
              <span
                v-if="bufferEnabled"
                class="rounded-full px-2 py-0.5 text-[10px] font-extrabold"
                :class="
                  theme === 'pastel' && !isQuiet
                    ? 'bg-violet-100 text-violet-700'
                    : 'bg-amber-400/20 text-amber-300 border border-amber-400/35'
                "
              >
                {{ blockInfo.active?.shifted ? '+20 dk kaydı' : '+20 dk açık (18:30+)' }}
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

        <!-- ===== SON 5 DK AÇILAN BÖLÜM: BLOĞA GÖRE ROTA GİRİŞİ VEYA ONAY ===== -->
        <template v-if="blockInfo.active">
          <!-- 1) Soru Çözümü / Deneme bloğu + son 5 dk açıldıysa -->
          <div
            v-if="canApproveNow && blockDataMode === 'questions'"
            class="rounded-2xl p-3 border space-y-2.5"
            :class="theme === 'pastel' && !isQuiet ? 'bg-pink-50/70 border-pink-200' : 'bg-slate-800/75 border-slate-600/70'"
          >
            <p class="text-[11px] font-bold opacity-85">
              📝 Bu bloğun soru sonuçlarını gir ve onayla (farklı saatler gün sonunda otomatik toplanır):
            </p>

            <div
              v-for="(row, idx) in questionRows"
              :key="idx"
              class="grid grid-cols-2 sm:grid-cols-12 gap-1.5 items-end"
            >
              <div class="col-span-2 sm:col-span-3">
                <label class="block text-[9px] font-bold opacity-70 mb-0.5">Ders</label>
                <select
                  v-model="row.ders"
                  class="w-full rounded-lg px-2 py-1.5 text-[11px] font-semibold border outline-none"
                  :class="theme === 'pastel' && !isQuiet ? 'bg-white border-pink-200 text-rose-950' : 'bg-slate-900 border-slate-600 text-slate-100'"
                >
                  <option
                    v-for="subj in subjects"
                    :key="subj"
                    :value="subj"
                    :disabled="isSubjectDisabled(subj, idx)"
                  >
                    {{ subj }}
                  </option>
                </select>
              </div>
              <div class="sm:col-span-2">
                <label class="block text-[9px] font-bold opacity-70 mb-0.5">Soru</label>
                <input
                  :value="row.cozulen"
                  type="text"
                  inputmode="numeric"
                  pattern="[0-9]*"
                  autocomplete="off"
                  placeholder="0"
                  @keydown="blockNonDigitKeydown"
                  @input="onRowDigitInput(row, 'cozulen', $event)"
                  class="w-full rounded-lg px-2 py-1.5 text-[11px] font-bold tabular-nums border outline-none"
                  :class="theme === 'pastel' && !isQuiet ? 'bg-white border-pink-200 text-rose-950' : 'bg-slate-900 border-slate-600 text-slate-100'"
                />
              </div>
              <div class="sm:col-span-2">
                <label class="block text-[9px] font-bold opacity-70 mb-0.5">Doğru</label>
                <input
                  :value="row.dogru"
                  type="text"
                  inputmode="numeric"
                  pattern="[0-9]*"
                  autocomplete="off"
                  placeholder="0"
                  @keydown="blockNonDigitKeydown"
                  @input="onRowDigitInput(row, 'dogru', $event)"
                  class="w-full rounded-lg px-2 py-1.5 text-[11px] font-bold tabular-nums border outline-none"
                  :class="theme === 'pastel' && !isQuiet ? 'bg-white border-pink-200 text-rose-950' : 'bg-slate-900 border-slate-600 text-slate-100'"
                />
              </div>
              <div class="sm:col-span-2">
                <label class="block text-[9px] font-bold opacity-70 mb-0.5">Yanlış</label>
                <input
                  :value="row.yanlis"
                  type="text"
                  inputmode="numeric"
                  pattern="[0-9]*"
                  autocomplete="off"
                  placeholder="0"
                  @keydown="blockNonDigitKeydown"
                  @input="onRowDigitInput(row, 'yanlis', $event)"
                  class="w-full rounded-lg px-2 py-1.5 text-[11px] font-bold tabular-nums border outline-none"
                  :class="theme === 'pastel' && !isQuiet ? 'bg-white border-pink-200 text-rose-950' : 'bg-slate-900 border-slate-600 text-slate-100'"
                />
              </div>
              <div class="col-span-2 sm:col-span-3 flex items-center justify-between gap-1 text-[10px] font-bold tabular-nums pb-1">
                <span>Boş:{{ rowBos(row) }} <span class="text-emerald-400">N:{{ rowNet(row) }}</span></span>
                <button
                  v-if="questionRows.length > 1"
                  type="button"
                  @click="removeQuestionRow(idx)"
                  class="text-rose-400 font-bold px-1.5 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            <div v-if="inlineError" class="text-[11px] font-bold text-rose-400">⚠️ {{ inlineError }}</div>

            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                @click="addQuestionRow"
                class="rounded-xl px-3 py-2 text-[11px] font-bold border cursor-pointer"
                :class="theme === 'pastel' && !isQuiet ? 'bg-white border-pink-300 text-pink-800' : 'bg-slate-900 border-slate-600 text-slate-200'"
              >
                + Satır Ekle
              </button>
              <button
                type="button"
                @click="submitInlineQuestions"
                class="flex-1 rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer"
                :class="theme === 'pastel' && !isQuiet ? 'bg-pink-500 text-white' : 'bg-sky-400 text-slate-950'"
              >
                Kaydet & Bu Saati Onayla ✓
              </button>
            </div>
          </div>

          <!-- 2) Kitap + Kelime + Atasözü bloğu + son 5 dk açıldıysa -->
          <div
            v-else-if="canApproveNow && blockDataMode === 'reading'"
            class="rounded-2xl p-3 border space-y-2.5"
            :class="theme === 'pastel' && !isQuiet ? 'bg-pink-50/70 border-pink-200' : 'bg-slate-800/75 border-slate-600/70'"
          >
            <p class="text-[11px] font-bold opacity-85">
              📖 Kitap, sayfa ve öğrendiğin kelimeleri gir ve onayla:
            </p>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
              <input
                v-model="bookTitle"
                type="text"
                placeholder="Kitap adı"
                class="sm:col-span-2 rounded-lg px-2.5 py-1.5 text-[11px] border outline-none"
                :class="theme === 'pastel' && !isQuiet ? 'bg-white border-pink-200 text-rose-950' : 'bg-slate-900 border-slate-600 text-slate-100'"
              />
              <input
                :value="bookPages"
                type="text"
                inputmode="numeric"
                pattern="[0-9]*"
                autocomplete="off"
                placeholder="Sayfa"
                @keydown="blockNonDigitKeydown"
                @input="onBookPagesInput($event)"
                class="rounded-lg px-2.5 py-1.5 text-[11px] font-bold tabular-nums border outline-none"
                :class="theme === 'pastel' && !isQuiet ? 'bg-white border-pink-200 text-rose-950' : 'bg-slate-900 border-slate-600 text-slate-100'"
              />
            </div>

            <label class="inline-flex items-center gap-2 text-[11px] font-semibold cursor-pointer">
              <input v-model="bookFinished" type="checkbox" class="accent-emerald-500 w-3.5 h-3.5" />
              <span>Kitabı bitirdim 🎉</span>
            </label>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div class="space-y-1">
                <input
                  v-model="trWord.kelime"
                  type="text"
                  placeholder="Türkçe kelime"
                  class="w-full rounded-lg px-2.5 py-1.5 text-[11px] border outline-none"
                  :class="theme === 'pastel' && !isQuiet ? 'bg-white border-pink-200 text-rose-950' : 'bg-slate-900 border-slate-600 text-slate-100'"
                />
                <input
                  v-model="trWord.anlam"
                  type="text"
                  placeholder="Anlamı"
                  class="w-full rounded-lg px-2.5 py-1.5 text-[11px] border outline-none"
                  :class="theme === 'pastel' && !isQuiet ? 'bg-white border-pink-200 text-rose-950' : 'bg-slate-900 border-slate-600 text-slate-100'"
                />
              </div>

              <div class="space-y-1">
                <input
                  v-model="ingWord.kelime"
                  type="text"
                  placeholder="English word"
                  class="w-full rounded-lg px-2.5 py-1.5 text-[11px] border outline-none"
                  :class="theme === 'pastel' && !isQuiet ? 'bg-white border-pink-200 text-rose-950' : 'bg-slate-900 border-slate-600 text-slate-100'"
                />
                <input
                  v-model="ingWord.anlam"
                  type="text"
                  placeholder="Türkçe anlamı"
                  class="w-full rounded-lg px-2.5 py-1.5 text-[11px] border outline-none"
                  :class="theme === 'pastel' && !isQuiet ? 'bg-white border-pink-200 text-rose-950' : 'bg-slate-900 border-slate-600 text-slate-100'"
                />
              </div>

              <div class="space-y-1">
                <input
                  v-model="idiom.ifade"
                  type="text"
                  placeholder="Atasözü / Deyim"
                  class="w-full rounded-lg px-2.5 py-1.5 text-[11px] border outline-none"
                  :class="theme === 'pastel' && !isQuiet ? 'bg-white border-pink-200 text-rose-950' : 'bg-slate-900 border-slate-600 text-slate-100'"
                />
                <input
                  v-model="idiom.anlam"
                  type="text"
                  placeholder="Anlamı"
                  class="w-full rounded-lg px-2.5 py-1.5 text-[11px] border outline-none"
                  :class="theme === 'pastel' && !isQuiet ? 'bg-white border-pink-200 text-rose-950' : 'bg-slate-900 border-slate-600 text-slate-100'"
                />
              </div>
            </div>
            <div v-if="inlineError" class="text-[11px] font-bold text-rose-400">⚠️ {{ inlineError }}</div>
            <button
              type="button"
              @click="submitInlineReading"
              class="w-full rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer"
              :class="theme === 'pastel' && !isQuiet ? 'bg-pink-500 text-white' : 'bg-emerald-400 text-slate-950'"
            >
              Kaydet & Bu Saati Onayla ✓
            </button>
          </div>

          <!-- 3) Sadece ebeveyn onaylı yatma görevi için salt okunur bilgi bandı -->
          <div
            v-else-if="activeAccess?.status === 'locked_parent_only' && !isCompleted && !isParentApproved"
            class="w-full rounded-2xl px-4 py-2.5 text-xs sm:text-sm font-extrabold border flex items-center justify-center gap-1.5 select-none"
            :class="[
              isQuiet
                ? 'bg-indigo-900/70 text-indigo-200 border-indigo-400/30'
                : theme === 'pastel'
                  ? 'bg-violet-50 text-violet-800 border-violet-200'
                  : 'bg-violet-500/15 text-violet-300 border-violet-400/35'
            ]"
          >
            <span>🔒 Yatma görevi onayı sadece ebeveyne aittir</span>
          </div>

          <!-- 4) Kilitliyken / Tamamlandıysa / Normal blokta / ROTA saatinde tek satır buton -->
          <button
            v-else
            type="button"
            :disabled="!canApproveNow"
            @click="
              canApproveNow && (blockDataMode === 'rota'
                ? emit('toggle-rota-form')
                : emit('toggle-complete', blockInfo.active))
            "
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
        </template>
      </div>

      <!-- Kart İçi Sağ Tarafa Yaslı Dikey Aksiyon Butonları -->
      <div
        class="shrink-0 w-[72px] sm:w-[80px] pl-2.5 sm:pl-3 border-l flex flex-col justify-between gap-1.5"
        :class="
          isQuiet
            ? 'border-indigo-400/20'
            : theme === 'pastel'
              ? 'border-pink-200/80'
              : 'border-slate-700/70'
        "
      >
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

        <button
          type="button"
          @click="emit('toggle-rota-form')"
          class="relative w-full py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 border transition active:scale-95 cursor-pointer"
          :class="[
            theme === 'pastel' && !isQuiet
              ? 'bg-pink-50/70 hover:bg-pink-100 border-pink-200/80 text-rose-900'
              : 'bg-slate-800/75 hover:bg-slate-800 border-slate-700/70 text-slate-200'
          ]"
          title="Gün Sonu / ROTA Özeti"
        >
          <span
            v-if="rotaSubmitted"
            class="absolute top-1 right-1 w-2 h-2 rounded-full"
            :class="rotaSynced ? 'bg-emerald-400' : 'bg-rose-500'"
          />
          <span class="text-xs leading-none">📝</span>
          <span class="text-[9px] font-bold leading-none">ROTA</span>
        </button>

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
            :title="bufferEnabled ? '+20 dk tampon AÇIK (18:30 sonrası bloklar kaydırıldı)' : '+20 dk tamponu aç (18:30 sonrası blokları kaydır)'"
          >
            {{ bufferEnabled ? '+20✓' : '+20' }}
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
