<script setup>
import { ref, computed, watch } from 'vue'
import {
  calculateNet,
  getTopicReviewWarning,
  summarizeEndOfDaySubjects,
  createEmptyEndOfDayEntry,
  validateEndOfDayEntry,
  END_OF_DAY_TIMES,
} from '../utils/endOfDayLogic.js'
import {
  normalizeDigitInput,
  blockNonDigitKeydown,
} from '../utils/dailyRotaDraft.js'
import Icons from './Icons.vue'

const props = defineProps({
  profileId: { type: String, required: true },
  dateKey: { type: String, required: true },
  initialEntry: { type: Object, default: null },
  rotaBagli: { type: Boolean, default: false },
  theme: { type: String, default: 'dark' },
  isQuiet: { type: Boolean, default: false },
  forced: { type: Boolean, default: false }, // true ise ROTA saati gelmiştir: veri gönderilmeden kapanmaz!
  startLabel: { type: String, default: '' },
  deadlineLabel: { type: String, default: '' },
})

const emit = defineEmits(['save', 'close'])

const SUBJECT_DOT_COLORS = {
  'Türkçe': '#8d4b32',
  'Matematik': '#1e4d3a',
  'Fen Bilimleri': '#21596f',
  'Fen': '#21596f',
  'Fizik': '#0284c7',
  'Kimya': '#7c3aed',
  'Biyoloji': '#16a34a',
  'İnkılap Tarihi': '#6d5424',
  'İnkılap': '#6d5424',
  'Hayat Bilgisi': '#6d5424',
  'Hayat (Sosyal) Bilgisi': '#6d5424',
  'Sosyal Bilgiler': '#6d5424',
  'Tarih': '#b45309',
  'Coğrafya': '#0f766e',
  'Felsefe': '#4f46e5',
  'Din Kültürü': '#5a4874',
  'Din': '#5a4874',
  'İngilizce': '#3c5c49',
}

const VERIM_OPTIONS = [
  { value: 1, emoji: '😫', label: 'Yorucu' },
  { value: 2, emoji: '😕', label: 'Düşük' },
  { value: 3, emoji: '🙂', label: 'Orta' },
  { value: 4, emoji: '😊', label: 'İyi' },
  { value: 5, emoji: '🤩', label: 'Harika' },
]

const activeTab = ref('soru') // 'soru' | 'deneme'
const saving = ref(false)
const saveNotice = ref('')
const validationError = ref('')
const rotaNotice = ref('')
const rotaStatus = ref('') // 'success' | 'error' | ''

// Deneme ekleme alt formu
const examFormOpen = ref(false)
const examType = ref('genel') // 'genel' | 'brans'
const examName = ref('')
const examBranchSubject = ref('Matematik')
const examRows = ref([])

function toEditableDigits(val) {
  if (val === '' || val === null || val === undefined) return ''
  const num = Math.max(0, Math.floor(Number(val) || 0))
  return num === 0 ? '' : String(num)
}

function cloneEntry(src) {
  const base = createEmptyEndOfDayEntry(props.profileId, props.dateKey)
  const source = src || base
  const rawRows = source.ders_kayitlari?.length ? source.ders_kayitlari : base.ders_kayitlari
  return {
    ...base,
    ...source,
    kitap_sayfa: toEditableDigits(source.kitap_sayfa),
    ders_kayitlari: rawRows.map((r) => {
      const cozulen = Math.max(0, Math.floor(Number(r.cozulen) || 0))
      const dogru = Math.max(0, Math.floor(Number(r.dogru) || 0))
      const yanlis = Math.max(0, Math.floor(Number(r.yanlis) || 0))
      return {
        ...r,
        cozulen: toEditableDigits(cozulen),
        dogru: toEditableDigits(dogru),
        yanlis: toEditableDigits(yanlis),
        net: calculateNet(dogru, yanlis, props.profileId),
      }
    }),
    denemeler: Array.isArray(source.denemeler) ? source.denemeler.map((d) => ({ ...d })) : [],
    tr_kelimeler: (source.tr_kelimeler?.length ? source.tr_kelimeler : base.tr_kelimeler).map((r) => ({ ...r })),
    ing_kelimeler: (source.ing_kelimeler?.length ? source.ing_kelimeler : base.ing_kelimeler).map((r) => ({ ...r })),
    atasozu_deyimler: (source.atasozu_deyimler?.length ? source.atasozu_deyimler : base.atasozu_deyimler).map((r) => ({ ...r })),
    yatma_onaylari: { ...base.yatma_onaylari, ...(source.yatma_onaylari || {}) },
  }
}

function serializeEntry(src) {
  const base = createEmptyEndOfDayEntry(props.profileId, props.dateKey)
  const source = src || base
  const rawRows = source.ders_kayitlari?.length ? source.ders_kayitlari : base.ders_kayitlari
  return {
    ...base,
    ...source,
    kitap_sayfa: Math.max(0, Math.floor(Number(source.kitap_sayfa) || 0)),
    ders_kayitlari: rawRows.map((r) => {
      const cozulen = Math.max(0, Math.floor(Number(r.cozulen) || 0))
      const dogru = Math.max(0, Math.floor(Number(r.dogru) || 0))
      const yanlis = Math.max(0, Math.floor(Number(r.yanlis) || 0))
      return {
        ...r,
        cozulen,
        dogru,
        yanlis,
        net: calculateNet(dogru, yanlis, props.profileId),
      }
    }),
    denemeler: Array.isArray(source.denemeler) ? source.denemeler.map((d) => ({ ...d })) : [],
    tr_kelimeler: (source.tr_kelimeler?.length ? source.tr_kelimeler : base.tr_kelimeler).map((r) => ({ ...r })),
    ing_kelimeler: (source.ing_kelimeler?.length ? source.ing_kelimeler : base.ing_kelimeler).map((r) => ({ ...r })),
    atasozu_deyimler: (source.atasozu_deyimler?.length ? source.atasozu_deyimler : base.atasozu_deyimler).map((r) => ({ ...r })),
    yatma_onaylari: { ...base.yatma_onaylari, ...(source.yatma_onaylari || {}) },
  }
}

const form = ref(cloneEntry(props.initialEntry))

watch(
  [() => props.profileId, () => props.dateKey],
  () => {
    form.value = cloneEntry(props.initialEntry)
  }
)

watch(
  () => props.initialEntry?.yatma_onaylari,
  (next) => {
    if (next && form.value?.yatma_onaylari) {
      form.value.yatma_onaylari = { ...form.value.yatma_onaylari, ...next }
    }
  },
  { deep: true }
)

const summary = computed(() => summarizeEndOfDaySubjects(form.value.ders_kayitlari, props.profileId))

function shortSubjectName(name) {
  if (name === 'Fen Bilimleri') return 'Fen'
  if (name === 'İnkılap Tarihi') return 'İnkılap'
  if (name === 'Hayat (Sosyal) Bilgisi') return 'Hayat/Sosyal'
  if (name === 'Sosyal Bilgiler') return 'Sosyal'
  if (name === 'Din Kültürü') return 'Din'
  return name
}

function syncNet(row) {
  const d = Math.max(0, Number(row.dogru) || 0)
  const y = Math.max(0, Number(row.yanlis) || 0)
  const currentSoru = Math.max(0, Number(row.cozulen) || 0)
  if (d + y > 0 && currentSoru < d + y) {
    row.cozulen = String(d + y)
  }
  row.net = calculateNet(d, y, props.profileId)
}

function onNumberFieldInput(target, field, event, after) {
  const clean = normalizeDigitInput(event?.target?.value)
  if (event?.target && event.target.value !== clean) {
    event.target.value = clean
  }
  target[field] = clean
  if (after) after()
}

function addRow(listKey) {
  if (listKey === 'atasozu_deyimler') {
    form.value[listKey].push({ ifade: '', anlam: '', tur: 'deyim' })
  } else {
    form.value[listKey].push({ kelime: '', anlam: '' })
  }
}

function removeRow(listKey, idx) {
  if (form.value[listKey].length <= 1) return
  form.value[listKey].splice(idx, 1)
}

// Deneme Ekleme
function openExamForm(type) {
  examType.value = type
  examName.value = type === 'genel' ? `Genel Deneme ${(form.value.denemeler?.length || 0) + 1}` : ''
  examBranchSubject.value = form.value.ders_kayitlari[0]?.ders || 'Matematik'
  if (type === 'genel') {
    examRows.value = form.value.ders_kayitlari.map((r) => ({
      ders: r.ders,
      cozulen: String(props.profileId === 'grade7' ? (['Türkçe', 'Matematik', 'Fen Bilimleri'].includes(r.ders) ? 20 : 10) : 10),
      dogru: '',
      yanlis: '',
    }))
  } else {
    examRows.value = [{ ders: examBranchSubject.value, cozulen: '20', dogru: '', yanlis: '' }]
  }
  examFormOpen.value = true
}

function onBranchChange() {
  if (examType.value === 'brans' && examRows.value.length > 0) {
    examRows.value[0].ders = examBranchSubject.value
  }
}

function addExamToDay() {
  const rows = examRows.value.map((r) => ({
    ders: r.ders,
    cozulen: Math.max(0, Number(r.cozulen) || 0),
    dogru: Math.max(0, Number(r.dogru) || 0),
    yanlis: Math.max(0, Number(r.yanlis) || 0),
  }))
  const toplamSoru = rows.reduce((s, r) => s + r.cozulen, 0)
  const toplamDogru = rows.reduce((s, r) => s + r.dogru, 0)
  const toplamYanlis = rows.reduce((s, r) => s + r.yanlis, 0)
  const toplamNet = calculateNet(toplamDogru, toplamYanlis, props.profileId)

  form.value.denemeler.push({
    id: `den-${Date.now()}`,
    tur: examType.value,
    ad: examName.value.trim() || (examType.value === 'genel' ? 'Genel Deneme' : `${examBranchSubject.value} Branş Denemesi`),
    rows,
    toplamSoru,
    toplamDogru,
    toplamYanlis,
    toplamNet,
  })
  form.value.deneme = true

  // Deneme soruları günlük Soru Çözümü tablosuna otomatik eklenir (Rota davranışı!)
  for (const r of rows) {
    const target = form.value.ders_kayitlari.find((d) => d.ders === r.ders)
    if (!target) continue
    const nextCozulen = (Number(target.cozulen) || 0) + r.cozulen
    const nextDogru = (Number(target.dogru) || 0) + r.dogru
    const nextYanlis = (Number(target.yanlis) || 0) + r.yanlis
    target.cozulen = toEditableDigits(nextCozulen)
    target.dogru = toEditableDigits(nextDogru)
    target.yanlis = toEditableDigits(nextYanlis)
    target.net = calculateNet(nextDogru, nextYanlis, props.profileId)
  }

  examFormOpen.value = false
}

function removeExam(idx) {
  const ex = form.value.denemeler[idx]
  if (ex?.rows) {
    for (const r of ex.rows) {
      const target = form.value.ders_kayitlari.find((d) => d.ders === r.ders)
      if (!target) continue
      const nextCozulen = Math.max(0, (Number(target.cozulen) || 0) - (Number(r.cozulen) || 0))
      const nextDogru = Math.max(0, (Number(target.dogru) || 0) - (Number(r.dogru) || 0))
      const nextYanlis = Math.max(0, (Number(target.yanlis) || 0) - (Number(r.yanlis) || 0))
      target.cozulen = toEditableDigits(nextCozulen)
      target.dogru = toEditableDigits(nextDogru)
      target.yanlis = toEditableDigits(nextYanlis)
      target.net = calculateNet(nextDogru, nextYanlis, props.profileId)
    }
  }
  form.value.denemeler.splice(idx, 1)
  form.value.deneme = form.value.denemeler.length > 0
}

async function handleSubmit() {
  validationError.value = ''
  saveNotice.value = ''
  rotaNotice.value = ''
  rotaStatus.value = ''

  const normalizedEntry = serializeEntry(form.value)
  const check = validateEndOfDayEntry(normalizedEntry, summary.value)
  if (!check.ok) {
    validationError.value = check.error
    return
  }

  saving.value = true
  emit('save', {
    profileId: props.profileId,
    entry: normalizedEntry,
    summary: summary.value,
    onDone: (res) => {
      saving.value = false
      saveNotice.value = 'Gün sonu kaydı başarıyla gönderildi!'
      if (res?.rotaResult?.ok && !res?.rotaResult?.skipped) {
        rotaStatus.value = 'success'
        rotaNotice.value = res.rotaResult.message || 'ROTA’ya aktarıldı.'
      } else if (res?.rotaResult?.error) {
        rotaStatus.value = 'error'
        rotaNotice.value = res.rotaResult.error
      } else if (res?.rotaResult?.message) {
        rotaStatus.value = res?.rotaResult?.ok ? 'success' : 'error'
        rotaNotice.value = res.rotaResult.message
      }
      if (rotaStatus.value !== 'error') {
        setTimeout(() => {
          emit('close')
        }, 1200)
      }
    },
  })
}
</script>

<template>
  <!-- Tam ekran MODAL (ROTA saati gelince zoraki açılır, veri gönderilmeden kapanmaz!) -->
  <div class="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
    <div
      class="w-full max-w-2xl rounded-3xl border shadow-2xl my-auto max-h-[94vh] overflow-y-auto"
      style="background: #0a120f; border-color: rgba(52, 211, 153, 0.22); color: #ecfdf5;"
    >
      <!-- Üst Çubuk -->
      <div class="sticky top-0 z-10 px-4 sm:px-6 pt-4 pb-3 border-b flex flex-wrap items-center justify-between gap-2" style="background: rgba(10, 18, 15, 0.96); border-color: rgba(255,255,255,0.08);">
        <div class="flex items-center gap-2">
          <!-- Sekme Anahtarı (Rota 1:1) -->
          <button
            type="button"
            @click="activeTab = 'soru'"
            class="px-3.5 py-2 rounded-full text-xs sm:text-sm font-bold transition cursor-pointer flex items-center gap-1.5"
            :style="activeTab === 'soru' ? 'background:#34d399;color:#052e16;' : 'background:#111c18;color:#cbd5e1;border:1px solid rgba(255,255,255,0.12);'"
          >
            <span>📝</span>
            <span>Soru Çözümü</span>
          </button>
          <button
            type="button"
            @click="activeTab = 'deneme'"
            class="px-3.5 py-2 rounded-full text-xs sm:text-sm font-bold transition cursor-pointer flex items-center gap-1.5"
            :style="activeTab === 'deneme' ? 'background:#34d399;color:#052e16;' : 'background:#111c18;color:#cbd5e1;border:1px solid rgba(255,255,255,0.12);'"
          >
            <span>📋</span>
            <span>Deneme</span>
            <span v-if="form.denemeler.length > 0" class="px-1.5 py-0.2 rounded-full text-[10px] bg-black/25">{{ form.denemeler.length }}</span>
          </button>
        </div>

        <div class="flex items-center gap-2">
          <span
            v-if="forced"
            class="rounded-full px-3 py-1 text-[11px] font-bold"
            style="background: rgba(245, 158, 11, 0.2); color: #fcd34d; border: 1px solid rgba(245, 158, 11, 0.4);"
          >
            Zorunlu ({{ startLabel || END_OF_DAY_TIMES[profileId] }}<template v-if="deadlineLabel">–{{ deadlineLabel }}</template>)
          </span>
          <button
            v-else
            type="button"
            @click="emit('close')"
            class="rounded-full px-3 py-1.5 text-xs font-bold cursor-pointer"
            style="background:#16241f;color:#e2e8f0;border:1px solid rgba(255,255,255,0.12);"
          >
            Kapat
          </button>
        </div>
      </div>

      <form @submit.prevent="handleSubmit" class="p-4 sm:p-6 space-y-5">
        <!-- ================= DENEME SEKMESİ (Rota 1:1) ================= -->
        <div v-if="activeTab === 'deneme'" class="space-y-4">
          <div class="rounded-2xl p-4 border flex items-start justify-between gap-3" style="background:#0f1915;border-color:rgba(255,255,255,0.1);">
            <div>
              <h3 class="text-sm sm:text-base font-bold flex items-center gap-2">
                <span>Bugünün denemeleri</span>
                <span class="px-2 py-0.5 rounded-full text-xs" style="background:#1d2f28;color:#6ee7b7;">{{ form.denemeler.length }}</span>
              </h3>
              <p class="text-xs text-slate-400 mt-1">
                Genel deneme veya birden fazla branş denemesi ekleyebilirsin. Sorular günlük toplamına otomatik eklenir.
              </p>
            </div>
          </div>

          <!-- Eklenen denemeler -->
          <div v-if="form.denemeler.length > 0" class="space-y-2.5">
            <div
              v-for="(ex, idx) in form.denemeler"
              :key="ex.id"
              class="rounded-2xl p-3.5 border flex items-center justify-between gap-3"
              style="background:#0f1915;border-color:rgba(52,211,153,0.28);"
            >
              <div>
                <div class="text-sm font-bold text-white">{{ ex.ad }}</div>
                <div class="text-xs text-emerald-300 tabular-nums mt-0.5">
                  {{ ex.toplamSoru }} Soru • {{ ex.toplamDogru }} D • {{ ex.toplamYanlis }} Y • <strong>{{ ex.toplamNet }} Net</strong>
                </div>
              </div>
              <button
                type="button"
                @click="removeExam(idx)"
                class="rounded-xl px-2.5 py-1 text-xs font-bold text-rose-300 bg-rose-500/15 border border-rose-400/30 cursor-pointer"
              >
                Sil
              </button>
            </div>
          </div>

          <!-- Boş durum (Rota 1:1) -->
          <div
            v-else-if="!examFormOpen"
            class="rounded-2xl p-8 border border-dashed text-center space-y-2"
            style="background:#0d1512;border-color:rgba(255,255,255,0.14);"
          >
            <div class="text-3xl">📋</div>
            <p class="text-sm font-bold text-white">Bugün henüz deneme eklemedin.</p>
            <p class="text-xs text-slate-400 max-w-xs mx-auto">
              Genel deneme veya branş denemesi ekleyerek net gelişimini takip edebilirsin.
            </p>
          </div>

          <!-- Deneme ekleme alt formu -->
          <div
            v-if="examFormOpen"
            class="rounded-2xl p-4 border space-y-3"
            style="background:#0f1915;border-color:rgba(52,211,153,0.35);"
          >
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-emerald-300 uppercase tracking-wider">
                {{ examType === 'genel' ? 'Genel Deneme Ekle' : 'Branş Denemesi Ekle' }}
              </span>
              <button type="button" @click="examFormOpen = false" class="text-xs text-slate-400 underline cursor-pointer">İptal</button>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                v-model="examName"
                type="text"
                placeholder="Deneme adı (ör. Özdebir LGS-1)"
                class="rounded-xl px-3 py-2 text-xs text-white border outline-none"
                style="background:#0a120f;border-color:rgba(255,255,255,0.16);"
              />
              <select
                v-if="examType === 'brans'"
                v-model="examBranchSubject"
                @change="onBranchChange"
                class="rounded-xl px-3 py-2 text-xs text-white border outline-none"
                style="background:#0a120f;border-color:rgba(255,255,255,0.16);"
              >
                <option v-for="r in form.ders_kayitlari" :key="r.ders" :value="r.ders">{{ r.ders }}</option>
              </select>
            </div>

            <div class="space-y-1.5">
              <div
                v-for="row in examRows"
                :key="row.ders"
                class="grid grid-cols-4 gap-2 items-center text-xs"
              >
                <span class="font-semibold text-slate-200 truncate">{{ shortSubjectName(row.ders) }}</span>
                <input :value="row.cozulen" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="Soru" @keydown="blockNonDigitKeydown" @input="onNumberFieldInput(row, 'cozulen', $event)" class="rounded-lg px-2 py-1 text-center text-white tabular-nums border" style="background:#0a120f;border-color:rgba(255,255,255,0.16);" />
                <input :value="row.dogru" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="Doğru" @keydown="blockNonDigitKeydown" @input="onNumberFieldInput(row, 'dogru', $event)" class="rounded-lg px-2 py-1 text-center text-white tabular-nums border" style="background:#0a120f;border-color:rgba(255,255,255,0.16);" />
                <input :value="row.yanlis" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="Yanlış" @keydown="blockNonDigitKeydown" @input="onNumberFieldInput(row, 'yanlis', $event)" class="rounded-lg px-2 py-1 text-center text-white tabular-nums border" style="background:#0a120f;border-color:rgba(255,255,255,0.16);" />
              </div>
            </div>

            <button
              type="button"
              @click="addExamToDay"
              class="w-full rounded-xl py-2.5 text-xs font-extrabold cursor-pointer"
              style="background:#34d399;color:#052e16;"
            >
              Denemeyi Bugüne Ekle ✓
            </button>
          </div>

          <!-- Alt iki buton (Rota 1:1) -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              @click="openExamForm('genel')"
              class="rounded-2xl py-3 text-sm font-extrabold transition cursor-pointer"
              style="background:#34d399;color:#052e16;"
            >
              + Genel Deneme Ekle
            </button>
            <button
              type="button"
              @click="openExamForm('brans')"
              class="rounded-2xl py-3 text-sm font-bold transition cursor-pointer border"
              style="background:#0f1915;color:#ecfdf5;border-color:rgba(255,255,255,0.16);"
            >
              + Branş Denemesi Ekle
            </button>
          </div>
        </div>

        <!-- ================= SORU ÇÖZÜMÜ SEKMESİ (Rota 1:1) ================= -->
        <div v-else class="space-y-5">
          <!-- Ders Tablosu (Rota 1:1 renkli noktalar) -->
          <div class="rounded-2xl border overflow-hidden" style="background:#0d1613;border-color:rgba(255,255,255,0.14);">
            <div class="grid grid-cols-12 px-4 py-2.5 text-[11px] font-bold tracking-wider uppercase text-slate-400 border-b" style="border-color:rgba(255,255,255,0.08);">
              <div class="col-span-5"></div>
              <div class="col-span-2 text-center">SORU</div>
              <div class="col-span-2 text-center">DOĞRU</div>
              <div class="col-span-2 text-center">YANLIŞ</div>
              <div class="col-span-1 text-right">NET</div>
            </div>

            <div
              v-for="row in form.ders_kayitlari"
              :key="row.ders"
              class="border-b last:border-b-0 px-4 py-2.5"
              style="border-color:rgba(255,255,255,0.07);"
            >
              <div class="grid grid-cols-12 gap-1.5 items-center">
                <div class="col-span-5 flex items-center gap-2 text-sm font-bold text-white">
                  <span
                    class="w-2.5 h-2.5 rounded-full shrink-0"
                    :style="{ background: SUBJECT_DOT_COLORS[row.ders] || '#34d399' }"
                  />
                  <span class="truncate">{{ shortSubjectName(row.ders) }}</span>
                </div>
                <div class="col-span-2">
                  <input :value="row.cozulen" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="0" @keydown="blockNonDigitKeydown" @input="onNumberFieldInput(row, 'cozulen', $event)" class="w-full bg-transparent text-center text-sm font-semibold text-white placeholder:text-slate-500 tabular-nums outline-none border-b border-slate-700/70 focus:border-emerald-400 py-0.5" />
                </div>
                <div class="col-span-2">
                  <input :value="row.dogru" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="0" @keydown="blockNonDigitKeydown" @input="onNumberFieldInput(row, 'dogru', $event, () => syncNet(row))" class="w-full bg-transparent text-center text-sm font-semibold text-white placeholder:text-slate-500 tabular-nums outline-none border-b border-slate-700/70 focus:border-emerald-400 py-0.5" />
                </div>
                <div class="col-span-2">
                  <input :value="row.yanlis" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="0" @keydown="blockNonDigitKeydown" @input="onNumberFieldInput(row, 'yanlis', $event, () => syncNet(row))" class="w-full bg-transparent text-center text-sm font-semibold text-white placeholder:text-slate-500 tabular-nums outline-none border-b border-slate-700/70 focus:border-emerald-400 py-0.5" />
                </div>
                <div class="col-span-1 text-right text-xs font-extrabold text-emerald-300 tabular-nums">
                  {{ row.net }}
                </div>
              </div>

              <div
                v-if="getTopicReviewWarning(row, profileId)"
                class="mt-1.5 rounded-xl px-2.5 py-1 text-[11px] font-semibold"
                :class="getTopicReviewWarning(row, profileId).level === 'critical' ? 'bg-rose-500/20 text-rose-300' : 'bg-amber-500/20 text-amber-200'"
              >
                ⚠️ {{ getTopicReviewWarning(row, profileId).message }}
              </div>
            </div>
          </div>

          <div class="text-right text-xs font-bold text-emerald-300 tabular-nums -mt-3">
            Toplam: {{ summary.toplam_cozulen }} Soru • {{ summary.toplam_dogru }} D • {{ summary.toplam_yanlis }} Y • {{ summary.toplam_net }} Net
          </div>

          <!-- Kaç sayfa kitap okudun? (Rota 1:1) -->
          <div class="space-y-2">
            <label class="block text-sm font-semibold text-slate-200">Kaç sayfa kitap okudun?</label>
            <input
              :value="form.kitap_sayfa"
              type="text"
              inputmode="numeric"
              pattern="[0-9]*"
              autocomplete="off"
              placeholder="0"
              @keydown="blockNonDigitKeydown"
              @input="onNumberFieldInput(form, 'kitap_sayfa', $event)"
              class="w-full rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-slate-500 tabular-nums border outline-none focus:border-emerald-400"
              style="background:#0d1613;border-color:rgba(255,255,255,0.14);"
            />
          </div>

          <!-- Kitabın bitti mi? (Rota 1:1 Evet/Hayır pill) -->
          <div class="space-y-2">
            <p class="text-sm font-bold text-white">Kitabın bitti mi?</p>
            <div class="flex flex-wrap items-center gap-2">
              <button
                type="button"
                @click="form.kitap_bitti = true"
                class="px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer"
                :style="form.kitap_bitti ? 'background:#34d399;color:#052e16;' : 'background:#111c18;color:#cbd5e1;border:1px solid rgba(255,255,255,0.16);'"
              >
                Evet
              </button>
              <button
                type="button"
                @click="form.kitap_bitti = false"
                class="px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer"
                :style="!form.kitap_bitti ? 'background:#34d399;color:#052e16;' : 'background:#111c18;color:#cbd5e1;border:1px solid rgba(255,255,255,0.16);'"
              >
                Hayır
              </button>
              <input
                v-model="form.kitap_adi"
                type="text"
                placeholder="Kitap adı (opsiyonel)"
                class="flex-1 min-w-[160px] rounded-xl px-3 py-1.5 text-xs text-white border outline-none focus:border-emerald-400"
                style="background:#0d1613;border-color:rgba(255,255,255,0.14);"
              />
            </div>
          </div>

          <!-- Öğrendiğin 1. yeni kelime ve anlamı nedir? (Rota 1:1 + çoklu) -->
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <p class="text-sm font-bold text-white">Öğrendiğin 1. yeni kelime ve anlamı nedir?</p>
              <button type="button" @click="addRow('tr_kelimeler')" class="text-[11px] font-bold text-emerald-300 underline cursor-pointer">+ Kelime ekle</button>
            </div>
            <div v-for="(item, idx) in form.tr_kelimeler" :key="`tr-${idx}`" class="flex gap-2">
              <input v-model="item.kelime" placeholder="Kelime" class="w-1/2 rounded-xl px-3.5 py-2.5 text-xs text-white border outline-none focus:border-emerald-400" style="background:#0d1613;border-color:rgba(255,255,255,0.14);" />
              <input v-model="item.anlam" placeholder="Anlamı" class="w-1/2 rounded-xl px-3.5 py-2.5 text-xs text-white border outline-none focus:border-emerald-400" style="background:#0d1613;border-color:rgba(255,255,255,0.14);" />
              <button v-if="form.tr_kelimeler.length > 1" type="button" @click="removeRow('tr_kelimeler', idx)" class="px-2 text-rose-400 cursor-pointer">✕</button>
            </div>
          </div>

          <!-- What is the English word learned today and its meaning? (Rota 1:1 + çoklu) -->
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <p class="text-sm font-bold text-white">What is the English word learned today and its meaning?</p>
              <button type="button" @click="addRow('ing_kelimeler')" class="text-[11px] font-bold text-emerald-300 underline cursor-pointer">+ Add word</button>
            </div>
            <div v-for="(item, idx) in form.ing_kelimeler" :key="`ing-${idx}`" class="flex gap-2">
              <input v-model="item.kelime" placeholder="Word" class="w-1/2 rounded-xl px-3.5 py-2.5 text-xs text-white border outline-none focus:border-emerald-400" style="background:#0d1613;border-color:rgba(255,255,255,0.14);" />
              <input v-model="item.anlam" placeholder="Meaning" class="w-1/2 rounded-xl px-3.5 py-2.5 text-xs text-white border outline-none focus:border-emerald-400" style="background:#0d1613;border-color:rgba(255,255,255,0.14);" />
              <button v-if="form.ing_kelimeler.length > 1" type="button" @click="removeRow('ing_kelimeler', idx)" class="px-2 text-rose-400 cursor-pointer">✕</button>
            </div>
          </div>

          <!-- Öğrendiğin yeni deyim ve anlamı nedir? (Rota 1:1 + çoklu) -->
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <p class="text-sm font-bold text-white">Öğrendiğin yeni deyim ve anlamı nedir?</p>
              <button type="button" @click="addRow('atasozu_deyimler')" class="text-[11px] font-bold text-emerald-300 underline cursor-pointer">+ Deyim/atasözü ekle</button>
            </div>
            <div v-for="(item, idx) in form.atasozu_deyimler" :key="`ad-${idx}`" class="flex gap-2">
              <input v-model="item.ifade" placeholder="Deyim" class="w-1/2 rounded-xl px-3.5 py-2.5 text-xs text-white border outline-none focus:border-emerald-400" style="background:#0d1613;border-color:rgba(255,255,255,0.14);" />
              <input v-model="item.anlam" placeholder="Anlamı" class="w-1/2 rounded-xl px-3.5 py-2.5 text-xs text-white border outline-none focus:border-emerald-400" style="background:#0d1613;border-color:rgba(255,255,255,0.14);" />
              <button v-if="form.atasozu_deyimler.length > 1" type="button" @click="removeRow('atasozu_deyimler', idx)" class="px-2 text-rose-400 cursor-pointer">✕</button>
            </div>
          </div>

          <!-- Bugün senin için ne kadar verimliydi? (Rota 1:1) -->
          <div class="space-y-2">
            <p class="text-sm font-bold text-white">Bugün senin için ne kadar verimliydi?</p>
            <div class="grid grid-cols-5 gap-2">
              <button
                v-for="opt in VERIM_OPTIONS"
                :key="opt.value"
                type="button"
                @click="form.verim = opt.value"
                class="rounded-2xl py-2.5 px-1 text-center border transition cursor-pointer"
                :style="form.verim === opt.value ? 'background:rgba(52,211,153,0.18);border-color:#34d399;color:#ffffff;' : 'background:#0d1613;border-color:rgba(255,255,255,0.14);color:#cbd5e1;'"
              >
                <div class="text-xl">{{ opt.emoji }}</div>
                <div class="text-[11px] font-semibold mt-0.5">{{ opt.label }}</div>
              </button>
            </div>
          </div>

          <!-- Gününden bahseder misin? (Rota 1:1) -->
          <div class="space-y-2">
            <label class="block text-sm text-slate-300">Gününden bahseder misin?</label>
            <textarea
              v-model="form.gun_notu"
              rows="3"
              placeholder="Bugün nasıl geçti?"
              class="w-full rounded-2xl px-4 py-3 text-xs text-white border outline-none focus:border-emerald-400"
              style="background:#0d1613;border-color:rgba(255,255,255,0.14);"
            />
          </div>

          <!-- Yatma Hazırlığı Onayları (Salt Okunur — Ebeveyn Onaylar) -->
          <div class="rounded-2xl p-3 border space-y-2" style="background:#0d1613;border-color:rgba(255,255,255,0.12);">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] font-bold text-slate-300">Yatma Hazırlığı</span>
              <span class="text-[10px] font-semibold text-amber-300">Ebeveyn tarafından onaylanır</span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div class="flex items-center gap-1.5 rounded-xl px-2.5 py-2 border text-[11px] font-semibold" style="background:#09100d;border-color:rgba(255,255,255,0.1);">
                <span>{{ form.yatma_onaylari.el_yuz ? '✅' : '⏳' }}</span>
                <span>El-yüz</span>
              </div>
              <div class="flex items-center gap-1.5 rounded-xl px-2.5 py-2 border text-[11px] font-semibold" style="background:#09100d;border-color:rgba(255,255,255,0.1);">
                <span>{{ form.yatma_onaylari.dis ? '✅' : '⏳' }}</span>
                <span>Diş fırçalama</span>
              </div>
              <div class="flex items-center gap-1.5 rounded-xl px-2.5 py-2 border text-[11px] font-semibold" style="background:#09100d;border-color:rgba(255,255,255,0.1);">
                <span>{{ form.yatma_onaylari.canta_oda ? '✅' : '⏳' }}</span>
                <span>Oda temizliği & odası toplu mu</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Doğrulama Hatası & Bildirimler -->
        <div v-if="validationError" class="rounded-2xl px-4 py-2.5 text-xs font-bold bg-rose-500/20 text-rose-200 border border-rose-400/40">
          ⚠️ {{ validationError }}
        </div>
        <div v-if="saveNotice" class="rounded-2xl px-4 py-2.5 text-xs font-bold bg-emerald-500/20 text-emerald-200 border border-emerald-400/35">
          ✓ {{ saveNotice }}
        </div>
        <div
          v-if="rotaNotice"
          class="rounded-2xl px-4 py-2.5 text-xs font-bold border space-y-2"
          :class="rotaStatus === 'success' ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40' : 'bg-rose-500/20 text-rose-200 border-rose-400/45'"
        >
          <p>{{ rotaStatus === 'success' ? 'ROTA: SUCCESS ✓' : 'ROTA: ERROR ✕' }} — {{ rotaNotice }}</p>
          <button
            v-if="rotaStatus === 'error'"
            type="button"
            @click="emit('close')"
            class="rounded-xl px-3 py-1.5 text-[11px] font-extrabold bg-rose-500/30 hover:bg-rose-500/45 text-white border border-rose-300/40 cursor-pointer"
          >
            Anladım, Kapat
          </button>
        </div>

        <!-- Kaydet Butonu -->
        <button
          type="submit"
          :disabled="saving"
          class="w-full inline-flex items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-extrabold transition cursor-pointer disabled:opacity-50"
          style="background:#34d399;color:#052e16;"
        >
          <Icons name="check" :size="18" />
          <span>{{ saving ? 'Gönderiliyor...' : 'Gün Sonu Kaydını Gönder & Kapat' }}</span>
        </button>

        <p class="text-[11px] text-center text-slate-400">
          {{ rotaBagli ? 'ROTA bağlı: İlk girilen kelime/deyim ve tüm ders verileri oku-birleştir-yaz ile aktarılır.' : 'ROTA bağlı değil: Kayıt yalnızca Ritim/Supabase üzerinde saklanır.' }}
        </p>
      </form>
    </div>
  </div>
</template>
