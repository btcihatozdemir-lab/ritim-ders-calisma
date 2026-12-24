<script setup>
import { ref, computed, watch } from 'vue'
import {
  calculateNet,
  getTopicReviewWarning,
  summarizeEndOfDaySubjects,
  createEmptyEndOfDayEntry,
  END_OF_DAY_TIMES,
} from '../utils/endOfDayLogic.js'
import Icons from './Icons.vue'

const props = defineProps({
  profileId: { type: String, required: true },
  dateKey: { type: String, required: true },
  initialEntry: { type: Object, default: null },
  rotaBagli: { type: Boolean, default: false },
  theme: { type: String, default: 'dark' },
  isQuiet: { type: Boolean, default: false },
})

const emit = defineEmits(['save', 'close'])

const isPastel = computed(() => props.theme === 'pastel' && !props.isQuiet)
const saving = ref(false)
const saveNotice = ref('')
const rotaNotice = ref('')

function cloneEntry(src) {
  const base = createEmptyEndOfDayEntry(props.profileId, props.dateKey)
  if (!src) return base
  return {
    ...base,
    ...src,
    ders_kayitlari: (src.ders_kayitlari?.length ? src.ders_kayitlari : base.ders_kayitlari).map((r) => ({ ...r })),
    tr_kelimeler: (src.tr_kelimeler?.length ? src.tr_kelimeler : base.tr_kelimeler).map((r) => ({ ...r })),
    ing_kelimeler: (src.ing_kelimeler?.length ? src.ing_kelimeler : base.ing_kelimeler).map((r) => ({ ...r })),
    atasozu_deyimler: (src.atasozu_deyimler?.length ? src.atasozu_deyimler : base.atasozu_deyimler).map((r) => ({ ...r })),
    yatma_onaylari: { ...base.yatma_onaylari, ...(src.yatma_onaylari || {}) },
  }
}

const form = ref(cloneEntry(props.initialEntry))

watch(
  () => [props.profileId, props.dateKey],
  () => {
    form.value = cloneEntry(props.initialEntry)
  }
)

const summary = computed(() => summarizeEndOfDaySubjects(form.value.ders_kayitlari, props.profileId))

function syncNet(row) {
  const d = Math.max(0, Number(row.dogru) || 0)
  const y = Math.max(0, Number(row.yanlis) || 0)
  if (Number(row.cozulen) < d + y) {
    row.cozulen = d + y
  }
  row.net = calculateNet(d, y, props.profileId)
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

async function handleSubmit() {
  saving.value = true
  saveNotice.value = ''
  rotaNotice.value = ''
  try {
    const result = await emit('save', {
      profileId: props.profileId,
      entry: cloneEntry(form.value),
      summary: summary.value,
      onDone: (res) => {
        saveNotice.value = 'Gün sonu kaydı başarıyla kaydedildi!'
        if (res?.rotaResult?.message) {
          rotaNotice.value = res.rotaResult.message
        }
      },
    })
    return result
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div
    class="rounded-3xl p-5 sm:p-6 border space-y-6 transition-all"
    :class="[
      isPastel
        ? 'bg-white/95 border-amber-200 text-slate-800 shadow-lg'
        : 'bg-slate-900/95 border-slate-700 text-slate-100 shadow-2xl'
    ]"
  >
    <!-- Başlık -->
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <span
          class="text-[11px] font-bold uppercase tracking-wider"
          :class="isPastel ? 'text-amber-700' : 'text-sky-400'"
        >
          Gün Sonu Kayıt Formu ({{ END_OF_DAY_TIMES[profileId] }})
        </span>
        <h2 class="text-xl font-extrabold mt-0.5">Bugünü Kapat & Kaydet</h2>
        <p class="text-xs opacity-75 mt-0.5">
          {{ dateKey }} •
          <span v-if="rotaBagli" class="font-semibold text-emerald-500">ROTA bağlı (ilk kelime/deyim aktarılır, tam liste Ritim’de saklanır)</span>
          <span v-else>Bağımsız Ritim modu (ROTA’ya istek atılmaz)</span>
        </p>
      </div>
      <button
        type="button"
        @click="emit('close')"
        class="rounded-xl px-3 py-1.5 text-xs font-bold border cursor-pointer"
        :class="isPastel ? 'bg-slate-100 border-slate-200 text-slate-700' : 'bg-slate-800 border-slate-700 text-slate-200'"
      >
        Kapat
      </button>
    </div>

    <form @submit.prevent="handleSubmit" class="space-y-6">
      <!-- 1. Ders Bazlı Soru Girişi -->
      <section class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-sm font-bold">1. Ders Bazlı Soru Girişi</h3>
          <span class="text-xs font-bold tabular-nums opacity-85">
            Toplam: {{ summary.toplam_cozulen }} Soru • {{ summary.toplam_dogru }} D • {{ summary.toplam_yanlis }} Y • {{ summary.toplam_net }} Net
          </span>
        </div>

        <div class="space-y-2.5">
          <div
            v-for="row in form.ders_kayitlari"
            :key="row.ders"
            class="rounded-2xl p-3 border"
            :class="isPastel ? 'bg-slate-50 border-slate-200' : 'bg-slate-800/60 border-slate-700/70'"
          >
            <div class="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center">
              <div class="col-span-2 sm:col-span-4 text-sm font-bold">{{ row.ders }}</div>

              <label class="sm:col-span-2 block">
                <span class="text-[10px] opacity-65 block">Çözülen</span>
                <input
                  v-model.number="row.cozulen"
                  type="number"
                  min="0"
                  class="w-full rounded-lg border px-2 py-1 text-xs tabular-nums"
                  :class="isPastel ? 'bg-white border-slate-300' : 'bg-slate-900 border-slate-600 text-white'"
                />
              </label>

              <label class="sm:col-span-2 block">
                <span class="text-[10px] opacity-65 block">Doğru</span>
                <input
                  v-model.number="row.dogru"
                  type="number"
                  min="0"
                  @input="syncNet(row)"
                  class="w-full rounded-lg border px-2 py-1 text-xs tabular-nums"
                  :class="isPastel ? 'bg-white border-slate-300' : 'bg-slate-900 border-slate-600 text-white'"
                />
              </label>

              <label class="sm:col-span-2 block">
                <span class="text-[10px] opacity-65 block">Yanlış</span>
                <input
                  v-model.number="row.yanlis"
                  type="number"
                  min="0"
                  @input="syncNet(row)"
                  class="w-full rounded-lg border px-2 py-1 text-xs tabular-nums"
                  :class="isPastel ? 'bg-white border-slate-300' : 'bg-slate-900 border-slate-600 text-white'"
                />
              </label>

              <div class="sm:col-span-2 text-right">
                <span class="text-[10px] opacity-65 block">Net</span>
                <span class="text-sm font-extrabold tabular-nums">{{ row.net }}</span>
              </div>
            </div>

            <!-- Konu Tekrarı Uyarısı -->
            <div
              v-if="getTopicReviewWarning(row, profileId)"
              class="mt-2 rounded-xl px-3 py-1.5 text-xs font-semibold"
              :class="[
                getTopicReviewWarning(row, profileId).level === 'critical'
                  ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                  : isPastel
                    ? 'bg-amber-100 text-amber-900 border border-amber-300'
                    : 'bg-amber-500/20 text-amber-300 border border-amber-400/30'
              ]"
            >
              ⚠️ {{ getTopicReviewWarning(row, profileId).message }}
            </div>
          </div>
        </div>
      </section>

      <!-- 2. Kitap Okuma -->
      <section class="space-y-2.5">
        <h3 class="text-sm font-bold">2. Kitap Okuma</h3>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label class="sm:col-span-2 block">
            <span class="text-xs opacity-75">Kitap Adı</span>
            <input
              v-model="form.kitap_adi"
              type="text"
              placeholder="Bugün okuduğun kitabın adı"
              class="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
              :class="isPastel ? 'bg-white border-slate-300' : 'bg-slate-800 border-slate-600 text-white'"
            />
          </label>
          <label class="block">
            <span class="text-xs opacity-75">Okunan Sayfa</span>
            <input
              v-model.number="form.kitap_sayfa"
              type="number"
              min="0"
              class="mt-1 w-full rounded-xl border px-3 py-2 text-sm tabular-nums"
              :class="isPastel ? 'bg-white border-slate-300' : 'bg-slate-800 border-slate-600 text-white'"
            />
          </label>
        </div>
      </section>

      <!-- 3. Çoklu Kelime & Atasözü/Deyim -->
      <section class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-sm font-bold">3. Kelime & Atasözü / Deyim Defteri</h3>
          <span class="text-[11px] opacity-65">Birden fazla ekleyebilirsin; ilk kayıt ROTA’ya aktarılır.</span>
        </div>

        <!-- Türkçe Kelimeler -->
        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold opacity-85">Türkçe Kelimeler</span>
            <button type="button" @click="addRow('tr_kelimeler')" class="text-xs font-bold underline cursor-pointer">+ Kelime Ekle</button>
          </div>
          <div v-for="(item, idx) in form.tr_kelimeler" :key="`tr-${idx}`" class="flex gap-2">
            <input v-model="item.kelime" placeholder="Kelime" class="w-1/3 rounded-xl border px-2.5 py-1.5 text-xs" :class="isPastel ? 'bg-white border-slate-300' : 'bg-slate-800 border-slate-600 text-white'" />
            <input v-model="item.anlam" placeholder="Anlamı" class="flex-1 rounded-xl border px-2.5 py-1.5 text-xs" :class="isPastel ? 'bg-white border-slate-300' : 'bg-slate-800 border-slate-600 text-white'" />
            <button v-if="form.tr_kelimeler.length > 1" type="button" @click="removeRow('tr_kelimeler', idx)" class="px-2 text-xs text-rose-500 cursor-pointer">✕</button>
          </div>
        </div>

        <!-- İngilizce Kelimeler -->
        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold opacity-85">İngilizce Kelimeler</span>
            <button type="button" @click="addRow('ing_kelimeler')" class="text-xs font-bold underline cursor-pointer">+ Kelime Ekle</button>
          </div>
          <div v-for="(item, idx) in form.ing_kelimeler" :key="`ing-${idx}`" class="flex gap-2">
            <input v-model="item.kelime" placeholder="Word" class="w-1/3 rounded-xl border px-2.5 py-1.5 text-xs" :class="isPastel ? 'bg-white border-slate-300' : 'bg-slate-800 border-slate-600 text-white'" />
            <input v-model="item.anlam" placeholder="Türkçe anlamı" class="flex-1 rounded-xl border px-2.5 py-1.5 text-xs" :class="isPastel ? 'bg-white border-slate-300' : 'bg-slate-800 border-slate-600 text-white'" />
            <button v-if="form.ing_kelimeler.length > 1" type="button" @click="removeRow('ing_kelimeler', idx)" class="px-2 text-xs text-rose-500 cursor-pointer">✕</button>
          </div>
        </div>

        <!-- Atasözü / Deyim -->
        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold opacity-85">Atasözü / Deyim</span>
            <button type="button" @click="addRow('atasozu_deyimler')" class="text-xs font-bold underline cursor-pointer">+ Ekle</button>
          </div>
          <div v-for="(item, idx) in form.atasozu_deyimler" :key="`ad-${idx}`" class="flex flex-wrap sm:flex-nowrap gap-2">
            <select v-model="item.tur" class="rounded-xl border px-2 py-1.5 text-xs" :class="isPastel ? 'bg-white border-slate-300' : 'bg-slate-800 border-slate-600 text-white'">
              <option value="atasozu">Atasözü</option>
              <option value="deyim">Deyim</option>
            </select>
            <input v-model="item.ifade" placeholder="Atasözü veya deyim" class="w-full sm:w-1/3 rounded-xl border px-2.5 py-1.5 text-xs" :class="isPastel ? 'bg-white border-slate-300' : 'bg-slate-800 border-slate-600 text-white'" />
            <input v-model="item.anlam" placeholder="Anlamı" class="flex-1 rounded-xl border px-2.5 py-1.5 text-xs" :class="isPastel ? 'bg-white border-slate-300' : 'bg-slate-800 border-slate-600 text-white'" />
            <button v-if="form.atasozu_deyimler.length > 1" type="button" @click="removeRow('atasozu_deyimler', idx)" class="px-2 text-xs text-rose-500 cursor-pointer">✕</button>
          </div>
        </div>
      </section>

      <!-- 4. Yatma Hazırlığı Onayları -->
      <section class="space-y-2.5">
        <h3 class="text-sm font-bold">4. Yatma Hazırlığı Onayları</h3>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <label
            class="flex items-center gap-2.5 rounded-2xl p-3 border cursor-pointer"
            :class="isPastel ? 'bg-slate-50 border-slate-200' : 'bg-slate-800/70 border-slate-700'"
          >
            <input v-model="form.yatma_onaylari.el_yuz" type="checkbox" class="w-4 h-4 accent-emerald-500" />
            <span class="text-xs font-semibold">El-yüz yıkama</span>
          </label>
          <label
            class="flex items-center gap-2.5 rounded-2xl p-3 border cursor-pointer"
            :class="isPastel ? 'bg-slate-50 border-slate-200' : 'bg-slate-800/70 border-slate-700'"
          >
            <input v-model="form.yatma_onaylari.dis" type="checkbox" class="w-4 h-4 accent-emerald-500" />
            <span class="text-xs font-semibold">Diş fırçalama</span>
          </label>
          <label
            class="flex items-center gap-2.5 rounded-2xl p-3 border cursor-pointer"
            :class="isPastel ? 'bg-slate-50 border-slate-200' : 'bg-slate-800/70 border-slate-700'"
          >
            <input v-model="form.yatma_onaylari.canta_oda" type="checkbox" class="w-4 h-4 accent-emerald-500" />
            <span class="text-xs font-semibold">Çanta / Oda düzeni</span>
          </label>
        </div>
      </section>

      <!-- Kaydet & Bildirimler -->
      <div v-if="saveNotice" class="rounded-2xl px-4 py-2.5 text-xs font-bold bg-emerald-500/20 text-emerald-500 border border-emerald-500/30">
        ✓ {{ saveNotice }}
        <span v-if="rotaNotice" class="block font-normal opacity-90 mt-0.5">{{ rotaNotice }}</span>
      </div>

      <div class="flex justify-end gap-2">
        <button
          type="submit"
          :disabled="saving"
          class="inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-extrabold transition cursor-pointer disabled:opacity-50"
          :class="isPastel ? 'bg-amber-400 hover:bg-amber-500 text-slate-900' : 'bg-sky-400 hover:bg-sky-300 text-slate-950'"
        >
          <Icons name="check" :size="16" />
          <span>{{ saving ? 'Kaydediliyor...' : 'Gün Sonu Kaydını Tamamla' }}</span>
        </button>
      </div>
    </form>
  </div>
</template>
