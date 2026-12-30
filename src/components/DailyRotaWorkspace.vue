<script setup>
import { ref, computed, watch } from 'vue'
import { DEFAULT_SUBJECTS, calculateNet } from '../utils/endOfDayLogic.js'
import {
  validateSlotQuestionRows,
  getDraftTotalQuestions,
  normalizeDigitInput,
  blockNonDigitKeydown,
} from '../utils/dailyRotaDraft.js'
import Icons from './Icons.vue'

const props = defineProps({
  profileId: { type: String, required: true },
  activeBlock: { type: Object, default: null },
  draft: { type: Object, required: true },
  dayMinQuestions: { type: Number, default: 0 },
  weeklySolved: { type: Number, default: 0 },
  weeklyTarget: { type: Number, default: 0 },
  rotaSubmitted: { type: Boolean, default: false },
  rotaSynced: { type: Boolean, default: false },
  theme: { type: String, default: 'dark' },
  isQuiet: { type: Boolean, default: false },
})

const emit = defineEmits(['save-slot-questions', 'save-reading-words', 'open-rota-summary'])

const isPastel = computed(() => props.theme === 'pastel')
const subjects = computed(() => DEFAULT_SUBJECTS[props.profileId] || DEFAULT_SUBJECTS.grade7)
const slotKey = computed(() => props.activeBlock?.id || 'general-questions')

const activeTab = ref('soru') // 'soru' | 'kitap'

// Aktif blok okuma bloğuysa otomatik Kitap sekmesine geç
watch(
  () => props.activeBlock?.id,
  () => {
    if (props.activeBlock?.category === 'reading') activeTab.value = 'kitap'
    else if (props.activeBlock?.category === 'questions' || props.activeBlock?.category === 'exam') activeTab.value = 'soru'
    loadSlotRows()
  }
)

const questionRows = ref([])
const questionError = ref('')
const questionSuccess = ref('')

function loadSlotRows() {
  const existing = props.draft?.slotLogs?.[slotKey.value]?.rows
  if (Array.isArray(existing) && existing.length > 0) {
    questionRows.value = existing.map((r) => ({ ...r }))
  } else {
    questionRows.value = [{ ders: subjects.value[0], cozulen: '', dogru: '', yanlis: '' }]
  }
  questionError.value = ''
}

loadSlotRows()

const usedSubjectsInSlot = computed(() =>
  new Set(questionRows.value.map((r) => r.ders))
)

function addQuestionRow() {
  const nextSubj = subjects.value.find((s) => !usedSubjectsInSlot.value.has(s))
  if (!nextSubj) {
    questionError.value = 'Tüm dersler zaten eklendi.'
    return
  }
  questionRows.value.push({ ders: nextSubj, cozulen: '', dogru: '', yanlis: '' })
  questionError.value = ''
}

function removeQuestionRow(idx) {
  if (questionRows.value.length <= 1) return
  questionRows.value.splice(idx, 1)
  questionError.value = ''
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

function isSubjectDisabled(subject, currentIdx) {
  return questionRows.value.some((r, idx) => idx !== currentIdx && r.ders === subject)
}

function saveSlotQuestions() {
  questionError.value = ''
  questionSuccess.value = ''

  const normalized = questionRows.value.map((r) => ({
    ders: r.ders,
    cozulen: Number(r.cozulen),
    dogru: Number(r.dogru || 0),
    yanlis: Number(r.yanlis || 0),
  }))

  const check = validateSlotQuestionRows(normalized)
  if (!check.ok) {
    questionError.value = check.error
    return
  }

  emit('save-slot-questions', {
    slotKey: slotKey.value,
    block: props.activeBlock,
    rows: normalized,
  })
  questionSuccess.value = 'Kaydedildi ve ROTA özetine eklendi! ✓'
  setTimeout(() => { questionSuccess.value = '' }, 3000)
}

// Kitap + Kelime + Atasözü/Deyim yerel formu
const bookTitle = ref(props.draft?.kitap_adi || '')
const bookPages = ref(props.draft?.kitap_sayfa || '')
const bookFinished = ref(Boolean(props.draft?.kitap_bitti))
const trWords = ref(
  props.draft?.tr_kelimeler?.length
    ? props.draft.tr_kelimeler.map((w) => ({ ...w }))
    : [{ kelime: '', anlam: '' }]
)
const ingWords = ref(
  props.draft?.ing_kelimeler?.length
    ? props.draft.ing_kelimeler.map((w) => ({ ...w }))
    : [{ kelime: '', anlam: '' }]
)
const idioms = ref(
  props.draft?.atasozu_deyimler?.length
    ? props.draft.atasozu_deyimler.map((w) => ({ ...w }))
    : [{ ifade: '', anlam: '', tur: 'deyim' }]
)
const bookSuccess = ref('')

function saveBookAndWords() {
  emit('save-reading-words', {
    block: props.activeBlock,
    data: {
      kitap_adi: String(bookTitle.value || '').trim(),
      kitap_sayfa: Math.max(0, Math.floor(Number(bookPages.value) || 0)),
      kitap_bitti: Boolean(bookFinished.value),
      tr_kelimeler: trWords.value.filter((w) => String(w.kelime || '').trim()),
      ing_kelimeler: ingWords.value.filter((w) => String(w.kelime || '').trim()),
      atasozu_deyimler: idioms.value.filter((w) => String(w.ifade || '').trim()),
    },
  })
  bookSuccess.value = 'Kitap ve kelimeler ROTA özetine eklendi! ✓'
  setTimeout(() => { bookSuccess.value = '' }, 3000)
}

const totalDraftQuestions = computed(() => getDraftTotalQuestions(props.draft))
const slotCount = computed(() => Object.keys(props.draft?.slotLogs || {}).length)
</script>

<template>
  <section
    class="rounded-3xl p-4 sm:p-5 border transition-all duration-500 space-y-4"
    :class="[
      isQuiet
        ? 'bg-indigo-950/50 border-indigo-400/20 text-indigo-100'
        : isPastel
          ? 'bg-white/95 border-pink-200 shadow-md shadow-pink-100/60 text-rose-950'
          : 'bg-slate-900/85 border-slate-700/75 shadow-lg text-slate-100'
    ]"
  >
    <!-- Üst Özet + ROTA'ya Hazır Bilgisi -->
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 class="text-sm sm:text-base font-extrabold">Bugünün ROTA Veri Alanı</h3>
        <p class="text-[11px] opacity-75">
          Girdiğin veriler gün içinde toplanır; ROTA saatinde özet önüne gelir, sadece onaylayıp gönderirsin.
        </p>
      </div>
      <div class="flex items-center gap-2">
        <span
          class="rounded-full px-3 py-1 text-[11px] font-bold tabular-nums border"
          :class="
            isPastel && !isQuiet
              ? 'bg-pink-50 border-pink-200 text-pink-800'
              : 'bg-sky-500/15 border-sky-400/30 text-sky-300'
          "
        >
          Bugün: {{ totalDraftQuestions }} soru • {{ props.draft?.kitap_sayfa || 0 }} sf
        </span>
        <button
          type="button"
          @click="emit('open-rota-summary')"
          class="rounded-xl px-3 py-1 text-[11px] font-extrabold border cursor-pointer transition"
          :class="
            rotaSubmitted && rotaSynced
              ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-400'
              : isPastel && !isQuiet
                ? 'bg-pink-500 border-pink-500 text-white'
                : 'bg-emerald-500 border-emerald-500 text-slate-950'
          "
        >
          {{ rotaSubmitted ? (rotaSynced ? 'ROTA: OK ✓' : 'ROTA: Bekliyor') : 'Özeti Gör / Gönder' }}
        </button>
      </div>
    </div>

    <!-- Sekmeler -->
    <div class="flex gap-2">
      <button
        type="button"
        @click="activeTab = 'soru'"
        class="flex-1 rounded-2xl py-2 text-xs font-extrabold border transition cursor-pointer"
        :class="[
          activeTab === 'soru'
            ? isPastel && !isQuiet
              ? 'bg-pink-500 border-pink-500 text-white'
              : 'bg-sky-400 border-sky-400 text-slate-950'
            : isPastel && !isQuiet
              ? 'bg-pink-50/60 border-pink-200 text-rose-900'
              : 'bg-slate-800/70 border-slate-700 text-slate-300'
        ]"
      >
        📝 Soru Çözümü
      </button>
      <button
        type="button"
        @click="activeTab = 'kitap'"
        class="flex-1 rounded-2xl py-2 text-xs font-extrabold border transition cursor-pointer"
        :class="[
          activeTab === 'kitap'
            ? isPastel && !isQuiet
              ? 'bg-pink-500 border-pink-500 text-white'
              : 'bg-emerald-400 border-emerald-400 text-slate-950'
            : isPastel && !isQuiet
              ? 'bg-pink-50/60 border-pink-200 text-rose-900'
              : 'bg-slate-800/70 border-slate-700 text-slate-300'
        ]"
      >
        📖 Kitap & Kelime
      </button>
    </div>

    <!-- TAB 1: SORU ÇÖZÜMÜ (Çoklu ders satırı + aynı blokta tekrar engeli) -->
    <div v-if="activeTab === 'soru'" class="space-y-3">
      <p class="text-[11px] opacity-75">
        Aktif blok: <strong>{{ activeBlock?.title || 'Genel Soru Çözümü' }}</strong>
        <span v-if="slotCount > 0"> • {{ slotCount }} zaman dilimi kaydedildi (farklı saatler otomatik toplanır)</span>
      </p>

      <div class="space-y-2.5">
        <div
          v-for="(row, idx) in questionRows"
          :key="idx"
          class="rounded-2xl p-3 border grid grid-cols-2 sm:grid-cols-12 gap-2 items-end"
          :class="isPastel && !isQuiet ? 'bg-pink-50/40 border-pink-200' : 'bg-slate-800/60 border-slate-700/70'"
        >
          <div class="col-span-2 sm:col-span-3">
            <label class="block text-[10px] font-bold opacity-70 mb-1">Ders</label>
            <select
              v-model="row.ders"
              class="w-full rounded-xl px-2.5 py-2 text-xs font-semibold border outline-none"
              :class="isPastel && !isQuiet ? 'bg-white border-pink-200 text-rose-950' : 'bg-slate-900 border-slate-600 text-slate-100'"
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
            <label class="block text-[10px] font-bold opacity-70 mb-1">Soru</label>
            <input
              :value="row.cozulen"
              type="text"
              inputmode="numeric"
              pattern="[0-9]*"
              autocomplete="off"
              placeholder="0"
              @keydown="blockNonDigitKeydown"
              @input="onRowDigitInput(row, 'cozulen', $event)"
              class="w-full rounded-xl px-2.5 py-2 text-xs font-bold tabular-nums border outline-none"
              :class="isPastel && !isQuiet ? 'bg-white border-pink-200 text-rose-950' : 'bg-slate-900 border-slate-600 text-slate-100'"
            />
          </div>

          <div class="sm:col-span-2">
            <label class="block text-[10px] font-bold opacity-70 mb-1">Doğru</label>
            <input
              :value="row.dogru"
              type="text"
              inputmode="numeric"
              pattern="[0-9]*"
              autocomplete="off"
              placeholder="0"
              @keydown="blockNonDigitKeydown"
              @input="onRowDigitInput(row, 'dogru', $event)"
              class="w-full rounded-xl px-2.5 py-2 text-xs font-bold tabular-nums border outline-none"
              :class="isPastel && !isQuiet ? 'bg-white border-pink-200 text-rose-950' : 'bg-slate-900 border-slate-600 text-slate-100'"
            />
          </div>

          <div class="sm:col-span-2">
            <label class="block text-[10px] font-bold opacity-70 mb-1">Yanlış</label>
            <input
              :value="row.yanlis"
              type="text"
              inputmode="numeric"
              pattern="[0-9]*"
              autocomplete="off"
              placeholder="0"
              @keydown="blockNonDigitKeydown"
              @input="onRowDigitInput(row, 'yanlis', $event)"
              class="w-full rounded-xl px-2.5 py-2 text-xs font-bold tabular-nums border outline-none"
              :class="isPastel && !isQuiet ? 'bg-white border-pink-200 text-rose-950' : 'bg-slate-900 border-slate-600 text-slate-100'"
            />
          </div>

          <div class="col-span-2 sm:col-span-3 flex items-center justify-between gap-2 pb-1">
            <div class="text-[11px] font-bold tabular-nums">
              <span class="opacity-70">Boş: {{ rowBos(row) }}</span>
              <span class="ml-2 text-emerald-500">Net: {{ rowNet(row) }}</span>
            </div>
            <button
              v-if="questionRows.length > 1"
              type="button"
              @click="removeQuestionRow(idx)"
              class="text-rose-400 hover:text-rose-300 text-xs font-bold px-2 py-1 rounded-lg cursor-pointer"
              title="Satırı sil"
            >
              ✕
            </button>
          </div>
        </div>
      </div>

      <div v-if="questionError" class="rounded-xl px-3 py-2 text-xs font-bold bg-rose-500/20 text-rose-300 border border-rose-400/40">
        ⚠️ {{ questionError }}
      </div>
      <div v-if="questionSuccess" class="rounded-xl px-3 py-2 text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
        {{ questionSuccess }}
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          @click="addQuestionRow"
          class="rounded-2xl px-4 py-2.5 text-xs font-bold border transition cursor-pointer"
          :class="isPastel && !isQuiet ? 'bg-white border-pink-300 text-pink-800 hover:bg-pink-50' : 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700'"
        >
          + Satır Ekle
        </button>
        <button
          type="button"
          @click="saveSlotQuestions"
          class="flex-1 rounded-2xl px-4 py-2.5 text-xs font-extrabold transition cursor-pointer"
          :class="isPastel && !isQuiet ? 'bg-pink-500 hover:bg-pink-600 text-white' : 'bg-sky-400 hover:bg-sky-300 text-slate-950'"
        >
          <Icons name="check" :size="14" class="inline mr-1" />
          Bu Bloğu Kaydet & ROTA'ya Hazırla
        </button>
      </div>
    </div>

    <!-- TAB 2: KİTAP + KELİME + ATASÖZÜ/DEYİM -->
    <div v-else class="space-y-3">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div class="sm:col-span-2">
          <label class="block text-[10px] font-bold opacity-70 mb-1">Okuduğun Kitabın Adı</label>
          <input
            v-model="bookTitle"
            type="text"
            placeholder="Kitap adı..."
            class="w-full rounded-xl px-3 py-2 text-xs border outline-none"
            :class="isPastel && !isQuiet ? 'bg-white border-pink-200 text-rose-950' : 'bg-slate-900 border-slate-600 text-slate-100'"
          />
        </div>
        <div>
          <label class="block text-[10px] font-bold opacity-70 mb-1">Okunan Sayfa</label>
          <input
            :value="bookPages"
            type="text"
            inputmode="numeric"
            pattern="[0-9]*"
            autocomplete="off"
            placeholder="0"
            @keydown="blockNonDigitKeydown"
            @input="onBookPagesInput($event)"
            class="w-full rounded-xl px-3 py-2 text-xs font-bold tabular-nums border outline-none"
            :class="isPastel && !isQuiet ? 'bg-white border-pink-200 text-rose-950' : 'bg-slate-900 border-slate-600 text-slate-100'"
          />
        </div>
      </div>

      <label class="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
        <input v-model="bookFinished" type="checkbox" class="accent-emerald-500" />
        <span>Kitabım bitti 🎉</span>
      </label>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div class="space-y-1">
          <label class="block text-[10px] font-bold opacity-70">Türkçe Kelime & Anlamı</label>
          <input
            v-model="trWords[0].kelime"
            type="text"
            placeholder="Kelime"
            class="w-full rounded-xl px-2.5 py-1.5 text-xs border outline-none"
            :class="isPastel && !isQuiet ? 'bg-white border-pink-200 text-rose-950' : 'bg-slate-900 border-slate-600 text-slate-100'"
          />
          <input
            v-model="trWords[0].anlam"
            type="text"
            placeholder="Anlamı"
            class="w-full rounded-xl px-2.5 py-1.5 text-xs border outline-none"
            :class="isPastel && !isQuiet ? 'bg-white border-pink-200 text-rose-950' : 'bg-slate-900 border-slate-600 text-slate-100'"
          />
        </div>

        <div class="space-y-1">
          <label class="block text-[10px] font-bold opacity-70">English Word & Meaning</label>
          <input
            v-model="ingWords[0].kelime"
            type="text"
            placeholder="Word"
            class="w-full rounded-xl px-2.5 py-1.5 text-xs border outline-none"
            :class="isPastel && !isQuiet ? 'bg-white border-pink-200 text-rose-950' : 'bg-slate-900 border-slate-600 text-slate-100'"
          />
          <input
            v-model="ingWords[0].anlam"
            type="text"
            placeholder="Türkçe anlamı"
            class="w-full rounded-xl px-2.5 py-1.5 text-xs border outline-none"
            :class="isPastel && !isQuiet ? 'bg-white border-pink-200 text-rose-950' : 'bg-slate-900 border-slate-600 text-slate-100'"
          />
        </div>

        <div class="space-y-1">
          <label class="block text-[10px] font-bold opacity-70">Atasözü / Deyim</label>
          <input
            v-model="idioms[0].ifade"
            type="text"
            placeholder="İfade"
            class="w-full rounded-xl px-2.5 py-1.5 text-xs border outline-none"
            :class="isPastel && !isQuiet ? 'bg-white border-pink-200 text-rose-950' : 'bg-slate-900 border-slate-600 text-slate-100'"
          />
          <input
            v-model="idioms[0].anlam"
            type="text"
            placeholder="Anlamı"
            class="w-full rounded-xl px-2.5 py-1.5 text-xs border outline-none"
            :class="isPastel && !isQuiet ? 'bg-white border-pink-200 text-rose-950' : 'bg-slate-900 border-slate-600 text-slate-100'"
          />
        </div>
      </div>

      <div v-if="bookSuccess" class="rounded-xl px-3 py-2 text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
        {{ bookSuccess }}
      </div>

      <button
        type="button"
        @click="saveBookAndWords"
        class="w-full rounded-2xl px-4 py-2.5 text-xs font-extrabold transition cursor-pointer"
        :class="isPastel && !isQuiet ? 'bg-pink-500 hover:bg-pink-600 text-white' : 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'"
      >
        Kitap & Kelimeleri Kaydet (ROTA'ya Hazırla) ✓
      </button>
    </div>

    <!-- Alt Haftalık İlerleme Satırı -->
    <div class="pt-2 border-t border-slate-500/20 flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-75 tabular-nums">
      <span>Günlük hedef: {{ dayMinQuestions }} soru</span>
      <span>Haftalık: {{ weeklySolved }} / {{ weeklyTarget }} soru</span>
    </div>
  </section>
</template>
