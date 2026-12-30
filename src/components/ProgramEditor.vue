<script setup>
import { ref, computed } from 'vue'
import { DAY_ORDER, DAY_SHORT_NAMES, DAY_NAMES } from '../data/seedSchedule.js'
import { normalizeDigitInput, blockNonDigitKeydown } from '../utils/dailyRotaDraft.js'
import Icons from './Icons.vue'

function onTargetQuestionsInput(event) {
  let clean = normalizeDigitInput(event?.target?.value)
  if (clean !== '' && Number(clean) > 500) {
    clean = '500'
  }
  if (event?.target && event.target.value !== clean) {
    event.target.value = clean
  }
  form.value.targetQuestions = clean
}

const props = defineProps({
  selectedProfile: { type: String, required: true },
  getDayBlocks: { type: Function, required: true },
  isSupabaseConfigured: { type: Boolean, default: false },
})

const emit = defineEmits([
  'update:selectedProfile',
  'load-seed',
  'add-block',
  'edit-block',
  'delete-block',
  'open-ai',
])

const selectedDay = ref(1) // Pazartesi
const busy = ref(false)
const feedback = ref('')

const editingId = ref(null)
const form = ref({
  start: '17:00',
  end: '17:40',
  category: 'questions',
  title: '',
  targetQuestions: '20',
})

const blocks = computed(() => props.getDayBlocks(props.selectedProfile, selectedDay.value))

const totalQuestionsDay = computed(() =>
  blocks.value.reduce((s, b) => s + Number(b.targetQuestions || 0), 0)
)

function showMsg(msg) {
  feedback.value = msg
  setTimeout(() => {
    if (feedback.value === msg) feedback.value = ''
  }, 3000)
}

function startEdit(block) {
  editingId.value = block.id
  const tq = Number(block.targetQuestions || 0)
  form.value = {
    start: block.start,
    end: block.end,
    category: block.isQuiet ? 'quiet' : (block.category || 'questions'),
    title: block.title,
    targetQuestions: tq > 0 ? String(tq) : '',
  }
}

function cancelEdit() {
  editingId.value = null
  form.value = {
    start: '17:00',
    end: '17:40',
    category: 'questions',
    title: '',
    targetQuestions: '20',
  }
}

async function submitBlock() {
  if (!form.value.title.trim()) return
  busy.value = true
  try {
    const payload = {
      ...form.value,
      targetQuestions: Math.max(0, Math.min(500, Math.floor(Number(form.value.targetQuestions) || 0))),
    }
    if (editingId.value) {
      await emit('edit-block', props.selectedProfile, selectedDay.value, editingId.value, payload)
      showMsg('Blok güncellendi.')
    } else {
      await emit('add-block', props.selectedProfile, selectedDay.value, payload)
      showMsg('Yeni blok eklendi.')
    }
    cancelEdit()
  } finally {
    busy.value = false
  }
}

async function onDelete(blockId) {
  if (!window.confirm('Bu blok silinsin mi?')) return
  busy.value = true
  try {
    await emit('delete-block', props.selectedProfile, selectedDay.value, blockId)
    showMsg('Blok silindi.')
  } finally {
    busy.value = false
  }
}

async function onLoadSeed() {
  if (!window.confirm('Bu öğrencinin programı Faz 1 hazır aile şablonuyla yenilenecek. Devam edilsin mi?')) return
  busy.value = true
  try {
    await emit('load-seed', props.selectedProfile)
    showMsg('Hazır aile programı yüklendi.')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="rounded-3xl p-5 bg-white border border-slate-200 shadow-sm space-y-4">
    <!-- Üst Başlık & Aksiyonlar -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h3 class="text-base font-bold text-slate-900">Program Editörü</h3>
        <p class="text-xs text-slate-500">
          Hazır şablon yükle, manuel düzenle veya YZ önerisinden JSON aktar.
          <span v-if="!isSupabaseConfigured" class="text-amber-700 font-semibold">(Yerel önbellek modunda çalışıyor)</span>
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          :disabled="busy"
          @click="onLoadSeed"
          class="rounded-xl px-3 py-1.5 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 transition cursor-pointer"
        >
          Hazır Şablon Yükle
        </button>

        <button
          type="button"
          @click="emit('open-ai')"
          class="rounded-xl px-3.5 py-1.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white transition cursor-pointer"
        >
          ✨ YZ’den Program Önerisi Al
        </button>
      </div>
    </div>

    <div
      v-if="feedback"
      class="rounded-xl px-3 py-2 text-xs font-semibold bg-emerald-50 border border-emerald-200 text-emerald-800"
    >
      {{ feedback }}
    </div>

    <!-- Öğrenci Seçimi -->
    <div class="flex flex-wrap gap-2">
      <button
        type="button"
        @click="emit('update:selectedProfile', 'grade7')"
        class="px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer"
        :class="selectedProfile === 'grade7' ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-700 border-slate-200'"
      >
        7. Sınıf LGS (Oğlum)
      </button>
      <button
        type="button"
        @click="emit('update:selectedProfile', 'grade3')"
        class="px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer"
        :class="selectedProfile === 'grade3' ? 'bg-amber-400 text-slate-900 border-amber-400' : 'bg-slate-50 text-slate-700 border-slate-200'"
      >
        3. Sınıf Yıldız (Kızım)
      </button>
    </div>

    <!-- Gün Seçimi -->
    <div class="flex flex-wrap items-center gap-1.5">
      <button
        v-for="d in DAY_ORDER"
        :key="d"
        type="button"
        @click="selectedDay = d; cancelEdit()"
        class="px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer"
        :class="selectedDay === d ? 'bg-indigo-100 text-indigo-800 ring-1 ring-indigo-300' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'"
      >
        {{ DAY_SHORT_NAMES[d] }}
      </button>
      <span class="ml-auto text-xs font-semibold text-slate-500 tabular-nums">
        {{ DAY_NAMES[selectedDay] }} • {{ totalQuestionsDay }} soru
      </span>
    </div>

    <!-- Mevcut Bloklar Listesi -->
    <div class="space-y-2 max-h-80 overflow-y-auto pr-1">
      <div
        v-for="block in blocks"
        :key="block.id"
        class="rounded-2xl p-3 border flex flex-wrap items-center justify-between gap-2"
        :class="block.isQuiet ? 'bg-indigo-50/70 border-indigo-200' : 'bg-slate-50 border-slate-200'"
      >
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2">
            <span class="text-xs font-bold tabular-nums text-slate-600">{{ block.start }}–{{ block.end }}</span>
            <span class="text-sm font-bold text-slate-900 truncate">{{ block.title }}</span>
            <span v-if="block.targetQuestions > 0" class="rounded-lg px-2 py-0.5 text-[10px] font-bold bg-sky-100 text-sky-800">
              {{ block.targetQuestions }} soru
            </span>
          </div>
        </div>
        <div class="flex items-center gap-1.5">
          <button
            type="button"
            @click="startEdit(block)"
            class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Düzenle
          </button>
          <button
            type="button"
            @click="onDelete(block.id)"
            class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 cursor-pointer"
          >
            Sil
          </button>
        </div>
      </div>
      <p v-if="blocks.length === 0" class="text-xs text-slate-400 text-center py-4">
        Bu gün için henüz blok yok. Aşağıdan ekleyebilir veya hazır şablonu yükleyebilirsiniz.
      </p>
    </div>

    <!-- Ekleme / Düzenleme Formu -->
    <form @submit.prevent="submitBlock" class="rounded-2xl p-4 bg-slate-50 border border-slate-200 space-y-3">
      <div class="flex items-center justify-between">
        <span class="text-xs font-bold text-slate-700">
          {{ editingId ? 'Bloğu Düzenle' : `${DAY_NAMES[selectedDay]} Gününe Yeni Blok Ekle` }}
        </span>
        <button
          v-if="editingId"
          type="button"
          @click="cancelEdit"
          class="text-xs font-semibold text-slate-500 underline cursor-pointer"
        >
          İptal
        </button>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <label class="block">
          <span class="text-[11px] font-semibold text-slate-600">Başlangıç</span>
          <input v-model="form.start" type="time" required class="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs bg-white tabular-nums" />
        </label>
        <label class="block">
          <span class="text-[11px] font-semibold text-slate-600">Bitiş</span>
          <input v-model="form.end" type="time" required class="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs bg-white tabular-nums" />
        </label>
        <label class="block">
          <span class="text-[11px] font-semibold text-slate-600">Tür</span>
          <select v-model="form.category" class="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs bg-white">
            <option value="questions">Soru</option>
            <option value="homework">Ödev</option>
            <option value="reading">Kitap/Kelime</option>
            <option value="course">Dershane/Kurs</option>
            <option value="sport">Spor/Judo</option>
            <option value="meal">Yemek</option>
            <option value="quiet">Tam Sessizlik</option>
            <option value="rota">Gün Sonu ROTA</option>
            <option value="exam">Deneme</option>
            <option value="reward">Ödül/Serbest</option>
            <option value="sleep">Uyku</option>
          </select>
        </label>
        <label class="block">
          <span class="text-[11px] font-semibold text-slate-600">Soru Hedefi</span>
          <input
            :value="form.targetQuestions"
            type="text"
            inputmode="numeric"
            pattern="[0-9]*"
            autocomplete="off"
            placeholder="0"
            @keydown="blockNonDigitKeydown"
            @input="onTargetQuestionsInput($event)"
            class="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs bg-white tabular-nums"
          />
        </label>
      </div>

      <div class="flex flex-wrap gap-2">
        <input
          v-model="form.title"
          type="text"
          required
          placeholder="Blok başlığı (ör. 40 Soru Matematik)"
          class="flex-1 min-w-[200px] rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
        />
        <button
          type="submit"
          :disabled="busy"
          class="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition cursor-pointer"
        >
          <Icons name="check" :size="14" />
          <span>{{ editingId ? 'Güncelle' : 'Blok Ekle' }}</span>
        </button>
      </div>
    </form>
  </section>
</template>
