<script setup>
import { ref, computed, watch } from 'vue'
import { buildAiSchedulePrompt, parseAndValidateAiSchedule, gunNoToJsDay } from '../utils/scheduleMapper.js'
import { DAY_SHORT_NAMES } from '../data/seedSchedule.js'
import { aiEdgeFunctionEnabled } from '../services/supabaseClient.js'
import { requestAiScheduleFromEdge } from '../services/syncService.js'
import { normalizeDigitInput, blockNonDigitKeydown } from '../utils/dailyRotaDraft.js'

function onNumericFormInput(field, event, max = Infinity) {
  let clean = normalizeDigitInput(event?.target?.value)
  if (clean !== '' && Number(clean) > max) {
    clean = String(max)
  }
  if (event?.target && event.target.value !== clean) {
    event.target.value = clean
  }
  form.value[field] = clean
}

const props = defineProps({
  open: { type: Boolean, default: false },
  profileId: { type: String, default: 'grade7' },
})

const emit = defineEmits(['close', 'import-blocks'])

function defaultsForProfile(pid) {
  return {
    sinif: pid === 'grade3' ? '3' : '7',
    mod: pid === 'grade3' ? 'ilkokul' : 'lgs',
    kursSaatleri: pid === 'grade3' ? 'Yok' : 'Salı 17:00-19:00, Çarşamba 16:00-18:00',
    sporSaatleri: pid === 'grade3' ? 'Pzt/Çar/Cum 16:00-18:00 Judo' : 'Yok',
    uykuSaati: pid === 'grade3' ? '21:15' : '22:30',
    gunlukSoruHedefi: pid === 'grade3' ? '25' : '90',
    kitapSayfaHedefi: pid === 'grade3' ? 15 : 30,
    ekNotlar: 'Pazartesi-Perşembe sıfır eğlence ekranı. Akşam yemeği 18:30 (Salı 19:00).',
  }
}

const form = ref(defaultsForProfile(props.profileId))

watch(
  () => props.profileId,
  (pid) => {
    form.value = defaultsForProfile(pid)
  }
)

const rawJson = ref('')
const copied = ref(false)
const edgeLoading = ref(false)
const edgeError = ref('')

const generatedPrompt = computed(() =>
  buildAiSchedulePrompt({
    ...form.value,
    sinif: Math.max(1, Math.min(12, Math.floor(Number(form.value.sinif) || (props.profileId === 'grade3' ? 3 : 7)))),
    gunlukSoruHedefi: Math.max(0, Math.floor(Number(form.value.gunlukSoruHedefi) || 0)),
  })
)
const validation = computed(() =>
  rawJson.value.trim() ? parseAndValidateAiSchedule(rawJson.value) : null
)

async function copyPrompt() {
  try {
    await navigator.clipboard.writeText(generatedPrompt.value)
    copied.value = true
    setTimeout(() => { copied.value = false }, 2200)
  } catch {
    copied.value = false
  }
}

async function generateViaEdge() {
  edgeLoading.value = true
  edgeError.value = ''
  try {
    const res = await requestAiScheduleFromEdge(generatedPrompt.value)
    if (res?.ok && res.rawJson) {
      rawJson.value = res.rawJson
    } else {
      edgeError.value = res?.error || 'Edge Function yanıt vermedi.'
    }
  } finally {
    edgeLoading.value = false
  }
}

function handleImport() {
  if (!validation.value?.ok || !validation.value.blocks.length) return
  emit('import-blocks', props.profileId, validation.value.blocks)
  rawJson.value = ''
  emit('close')
}
</script>

<template>
  <div
    v-if="open"
    class="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    @click.self="emit('close')"
  >
    <div class="w-full max-w-3xl rounded-3xl bg-white border border-slate-200 shadow-2xl p-5 sm:p-6 space-y-5 my-8 max-h-[90vh] overflow-y-auto">
      <div class="flex items-start justify-between gap-3">
        <div>
          <span class="text-[11px] font-bold uppercase tracking-wider text-indigo-600">Yapay Zekâ Öneri Modülü</span>
          <h2 class="text-xl font-extrabold text-slate-900">YZ’den Program Önerisi Al</h2>
          <p class="text-xs text-slate-500 mt-0.5">
            Bilgileri girin, hazır JSON promptunu kopyalayın (veya Gemini Edge Function ile doğrudan üretin), ardından dönen JSON’u önizleyip programa aktarın.
          </p>
        </div>
        <button
          type="button"
          @click="emit('close')"
          class="rounded-xl px-3 py-1.5 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
        >
          Kapat
        </button>
      </div>

      <!-- 1. Adım: Form -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label class="block">
          <span class="text-[11px] font-semibold text-slate-600">Sınıf</span>
          <input
            :value="form.sinif"
            type="text"
            inputmode="numeric"
            pattern="[0-9]*"
            autocomplete="off"
            @keydown="blockNonDigitKeydown"
            @input="onNumericFormInput('sinif', $event, 12)"
            class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
          />
        </label>
        <label class="block">
          <span class="text-[11px] font-semibold text-slate-600">Mod</span>
          <select v-model="form.mod" class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs bg-white">
            <option value="lgs">LGS (40/10)</option>
            <option value="ilkokul">İlkokul (20/5-10)</option>
          </select>
        </label>
        <label class="block">
          <span class="text-[11px] font-semibold text-slate-600">Uyku Saati</span>
          <input v-model="form.uykuSaati" type="time" class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs tabular-nums" />
        </label>
        <label class="block">
          <span class="text-[11px] font-semibold text-slate-600">Günlük Soru</span>
          <input
            :value="form.gunlukSoruHedefi"
            type="text"
            inputmode="numeric"
            pattern="[0-9]*"
            autocomplete="off"
            @keydown="blockNonDigitKeydown"
            @input="onNumericFormInput('gunlukSoruHedefi', $event)"
            class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs tabular-nums"
          />
        </label>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label class="block">
          <span class="text-[11px] font-semibold text-slate-600">Kurs / Dershane Saatleri</span>
          <input v-model="form.kursSaatleri" type="text" class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs" />
        </label>
        <label class="block">
          <span class="text-[11px] font-semibold text-slate-600">Spor / Aktivite Saatleri</span>
          <input v-model="form.sporSaatleri" type="text" class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs" />
        </label>
      </div>

      <!-- 2. Adım: Hazır Prompt -->
      <div class="space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-xs font-bold text-slate-800">1. Hazır YZ Promptu (Standart JSON Şemalı)</span>
          <div class="flex items-center gap-2">
            <button
              type="button"
              @click="copyPrompt"
              class="rounded-xl px-3 py-1.5 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
            >
              {{ copied ? 'Kopyalandı ✓' : 'Promptu Kopyala' }}
            </button>
            <button
              v-if="aiEdgeFunctionEnabled"
              type="button"
              :disabled="edgeLoading"
              @click="generateViaEdge"
              class="rounded-xl px-3 py-1.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer disabled:opacity-50"
            >
              {{ edgeLoading ? 'Üretiliyor...' : 'Gemini ile Üret' }}
            </button>
          </div>
        </div>
        <textarea
          :value="generatedPrompt"
          readonly
          rows="5"
          class="w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 text-[11px] font-mono text-slate-700"
        />
        <p v-if="edgeError" class="text-xs text-rose-600 font-semibold">{{ edgeError }}</p>
      </div>

      <!-- 3. Adım: JSON Yapıştır ve Önizle -->
      <div class="space-y-2">
        <label class="block">
          <span class="text-xs font-bold text-slate-800">2. YZ’den Dönen JSON’u Yapıştırın ve Önizleyin</span>
          <textarea
            v-model="rawJson"
            rows="6"
            placeholder='{ "bloklar": [ { "gun_no": 1, "baslangic": "16:30", "bitis": "17:00", "tur": "homework", "baslik": "Okul Ödevleri", "soru_hedefi": 0 } ] }'
            class="mt-1.5 w-full rounded-2xl border border-slate-300 p-3 text-xs font-mono"
          />
        </label>

        <div v-if="validation && !validation.ok" class="rounded-2xl p-3 bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1">
          <p class="font-bold">JSON doğrulanamadı:</p>
          <ul class="list-disc list-inside">
            <li v-for="(err, i) in validation.errors" :key="i">{{ err }}</li>
          </ul>
        </div>

        <div v-if="validation?.ok" class="rounded-2xl p-3.5 bg-emerald-50 border border-emerald-200 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
            <span class="font-bold">Önizleme hazır: {{ validation.blocks.length }} blok • Toplam {{ validation.totalQuestions }} soru</span>
          </div>

          <ul v-if="validation.warnings.length" class="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2 list-disc list-inside">
            <li v-for="(w, i) in validation.warnings" :key="i">{{ w }}</li>
          </ul>

          <div class="max-h-40 overflow-y-auto space-y-1">
            <div
              v-for="(b, idx) in validation.blocks"
              :key="idx"
              class="text-[11px] bg-white rounded-lg px-2.5 py-1.5 border border-emerald-100 flex items-center justify-between gap-2"
            >
              <span>
                <strong>{{ DAY_SHORT_NAMES[gunNoToJsDay(b.gun_no)] }}</strong>
                <span class="tabular-nums mx-1.5 text-slate-500">{{ b.baslangic }}–{{ b.bitis }}</span>
                {{ b.baslik }}
              </span>
              <span v-if="b.soru_hedefi > 0" class="font-bold text-sky-700">{{ b.soru_hedefi }} soru</span>
            </div>
          </div>

          <div class="flex justify-end pt-1">
            <button
              type="button"
              @click="handleImport"
              class="rounded-2xl px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
            >
              Tek Tıkla Programa Aktar ({{ validation.blocks.length }} blok)
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
