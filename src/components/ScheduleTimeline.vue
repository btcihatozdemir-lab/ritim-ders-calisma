<script setup>
import { computed, ref } from 'vue'
import {
  findReferenceBlockIndex,
  evaluateBlockAccess,
  requiresDeskCheck,
  requiresScratchpadCheck,
  isExemptFromMinDuration,
  isParentOnlyApprovalBlock,
} from '../utils/disciplineEngine.js'
import Icons from './Icons.vue'

const props = defineProps({
  blocks: { type: Array, required: true },
  profileId: { type: String, default: 'grade7' },
  activeBlockId: { type: String, default: null },
  completedIds: { type: Array, default: () => [] },
  startedIds: { type: Array, default: () => [] },
  parentApprovedIds: { type: Array, default: () => [] },
  deskCheckDoneIds: { type: Array, default: () => [] },
  scratchpadCheckDoneIds: { type: Array, default: () => [] },
  nowMinutes: { type: Number, default: 0 },
  pomodoroFinished: { type: Boolean, default: false },
  theme: { type: String, default: 'dark' },
  isQuiet: { type: Boolean, default: false },
  bufferEnabled: { type: Boolean, default: false },
  readOnlyManual: { type: Boolean, default: true },
})

const emit = defineEmits(['toggle-complete', 'at-desk', 'micro-check'])

const isPastel = computed(() => props.theme === 'pastel')
const refIndex = computed(() => findReferenceBlockIndex(props.blocks, props.nowMinutes))

// 3 saniyelik mikro kontrol onayı bekleyen blok
const pendingCheck = ref(null) // { type: 'desk' | 'scratchpad', block }

function getAccess(block, idx) {
  return evaluateBlockAccess({
    block,
    blockIndex: idx,
    refIndex: refIndex.value,
    nowMinutes: props.nowMinutes,
    isCompleted: props.completedIds.includes(block.id),
    isParentApproved: props.parentApprovedIds.includes(block.id),
    pomodoroFinished: props.pomodoroFinished && block.id === props.activeBlockId,
    role: 'student',
  })
}

function handleCompleteClick(block, access) {
  if (!access.canComplete && !props.completedIds.includes(block.id)) return

  // 7. sınıf Matematik/Fen/Soru bloğu mikro kontrolü
  if (
    !props.completedIds.includes(block.id) &&
    requiresScratchpadCheck(block, props.profileId) &&
    !props.scratchpadCheckDoneIds.includes(block.id)
  ) {
    pendingCheck.value = { type: 'scratchpad', block }
    return
  }

  emit('toggle-complete', block)
}

function handleAtDeskClick(block) {
  // 3. sınıf "Masadayım" öncesi mikro kontrol
  if (
    requiresDeskCheck(block, props.profileId) &&
    !props.deskCheckDoneIds.includes(block.id)
  ) {
    pendingCheck.value = { type: 'desk', block }
    return
  }
  emit('at-desk', block)
}

function confirmMicroCheck() {
  if (!pendingCheck.value) return
  const { type, block } = pendingCheck.value
  emit('micro-check', block.id, type)
  if (type === 'desk') {
    emit('at-desk', block)
  } else {
    emit('toggle-complete', block)
  }
  pendingCheck.value = null
}

function categoryBadge(block) {
  if (block.isQuiet) return '🤫 Sessiz'
  switch (block.category) {
    case 'questions':
      return block.targetQuestions ? `📝 ${block.targetQuestions} Soru` : '📝 Soru'
    case 'exam':
      return '📄 Deneme'
    case 'reading':
      return '📖 Okuma'
    case 'meal':
      return '🍽️ Yemek'
    case 'rota':
      return '📊 ROTA'
    case 'sport':
      return '🥋 Judo'
    case 'course':
      return '🏫 Dershane'
    case 'reward':
      return '🎮 Ödül'
    case 'sleep':
      return '🌙 Uyku'
    default:
      return '📚 Ödev'
  }
}

function statusIcon(block, idx) {
  if (props.completedIds.includes(block.id)) return '✅'
  if (isParentOnlyApprovalBlock(block)) return '🌙'
  if (block.id === props.activeBlockId) return '🔥'
  const status = getAccess(block, idx).status
  if (status === 'locked_past') return '⚠️'
  if (status === 'locked_parent_only') return '🌙'
  return '⏳'
}
</script>

<template>
  <div
    class="rounded-3xl p-5 border transition-all duration-500"
    :class="[
      isQuiet
        ? 'bg-indigo-950/45 border-indigo-400/20 text-indigo-100'
        : isPastel
          ? 'bg-white/90 border-pink-200 shadow-md shadow-pink-100/60 text-rose-950'
          : 'bg-slate-900/80 border-slate-700/70 shadow-lg text-slate-100'
    ]"
  >
    <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
      <div>
        <h3 class="text-sm font-bold">Günlük Program Akışı</h3>
        <p class="text-[11px] opacity-65">Bloklar ROTA veri alanından kayıt girildikçe otomatik tamamlandı işaretlenir.</p>
      </div>
      <span
        v-if="bufferEnabled"
        class="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
        :class="isPastel ? 'bg-violet-100 text-violet-700' : 'bg-amber-500/20 text-amber-300'"
      >
        +20 dk tampon açık (20:00–20:30 sabit)
      </span>
    </div>

    <!-- 3 Saniyelik Yaşa Özel Mikro Kontrol Kutusu -->
    <div
      v-if="pendingCheck"
      class="mb-4 rounded-2xl p-4 border flex flex-wrap items-center justify-between gap-3"
      :class="isPastel && !isQuiet ? 'bg-amber-50 border-amber-300 text-amber-950' : 'bg-sky-500/15 border-sky-400/50 text-sky-100'"
    >
      <div>
        <span class="text-[10px] font-bold uppercase tracking-wider opacity-75">3 Saniyelik Hızlı Kontrol</span>
        <p class="text-sm font-bold mt-0.5">
          {{
            pendingCheck.type === 'desk'
              ? 'Masada sadece 1 defter, 1 kalem, 1 silgi mi var?'
              : 'Çözüm işlemlerini kağıda yazdın mı?'
          }}
        </p>
      </div>
      <div class="flex items-center gap-2">
        <button
          type="button"
          @click="pendingCheck = null"
          class="px-3 py-1.5 rounded-xl text-xs font-semibold opacity-75 hover:opacity-100 cursor-pointer"
        >
          Vazgeç
        </button>
        <button
          type="button"
          @click="confirmMicroCheck"
          class="px-4 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer"
          :class="isPastel && !isQuiet ? 'bg-amber-400 text-slate-900' : 'bg-sky-400 text-slate-950'"
        >
          Evet, Hazırım ✓
        </button>
      </div>
    </div>

    <div class="space-y-2.5">
      <div
        v-for="(block, idx) in blocks"
        :key="block.id"
        class="w-full rounded-2xl p-3.5 border transition"
        :class="[
          completedIds.includes(block.id)
            ? isPastel
              ? 'bg-emerald-50/90 border-emerald-200 opacity-85'
              : 'bg-emerald-500/10 border-emerald-500/30 opacity-85'
            : getAccess(block, idx).status === 'locked_past'
              ? 'bg-rose-500/10 border-rose-400/35 opacity-80'
              : block.id === activeBlockId
                ? isQuiet
                  ? 'bg-indigo-900/50 border-indigo-400/60 ring-1 ring-indigo-400/40'
                  : isPastel
                    ? 'bg-amber-50 border-amber-400 ring-1 ring-amber-300 shadow-sm'
                    : 'bg-sky-500/15 border-sky-400/60 ring-1 ring-sky-400/40'
                : block.isQuiet
                  ? isPastel
                    ? 'bg-indigo-50/90 border-indigo-200'
                    : 'bg-indigo-950/60 border-indigo-500/30'
                  : isPastel
                    ? 'bg-slate-50/80 border-slate-200/80'
                    : 'bg-slate-800/55 border-slate-700/50'
        ]"
      >
        <div class="flex items-start gap-3">
          <!-- Salt okunur şirin durum rozeti (otomatik güncellenir; öğrenci manuel tıklayamaz) -->
          <div
            class="w-9 h-9 rounded-2xl mt-0.5 flex items-center justify-center shrink-0 text-base border transition select-none"
            :class="[
              completedIds.includes(block.id)
                ? 'bg-emerald-500/20 border-emerald-400/50'
                : block.id === activeBlockId
                  ? isPastel
                    ? 'bg-pink-100 border-pink-400 shadow-sm'
                    : 'bg-sky-500/25 border-sky-400/60 shadow-sm'
                  : getAccess(block, idx).status === 'locked_past'
                    ? 'bg-rose-500/15 border-rose-400/40'
                    : isPastel
                      ? 'bg-pink-50 border-pink-200'
                      : 'bg-slate-800 border-slate-700'
            ]"
            :title="completedIds.includes(block.id) ? 'Tamamlandı' : 'Üstteki alan / ROTA kaydı ile otomatik işaretlenir'"
          >
            <span>{{ statusIcon(block, idx) }}</span>
          </div>

          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span
                class="text-sm font-bold"
                :class="completedIds.includes(block.id) ? 'line-through opacity-70' : ''"
              >
                {{ block.title }}
              </span>

              <span class="text-xs font-bold tabular-nums opacity-85 shrink-0">
                {{ block.start }}–{{ block.end }}
              </span>
            </div>

            <p class="text-xs opacity-70 mt-0.5 leading-relaxed">{{ block.detail }}</p>

            <!-- Durum / Kilit / Masadayım satırı -->
            <div class="flex flex-wrap items-center gap-1.5 mt-2.5">
              <span
                class="rounded-lg px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
                :class="[
                  block.isQuiet
                    ? 'bg-indigo-500/20 text-indigo-300'
                    : isPastel
                      ? 'bg-slate-200/80 text-slate-700'
                      : 'bg-slate-700/80 text-slate-200'
                ]"
              >
                {{ categoryBadge(block) }}
              </span>

              <!-- Yatma saati ebeveyn onayı -->
              <span
                v-if="getAccess(block, idx).status === 'locked_parent_only'"
                class="rounded-lg px-2 py-0.5 text-[10px] font-bold"
                :class="isPastel && !isQuiet ? 'bg-violet-100 text-violet-800' : 'bg-violet-500/20 text-violet-300'"
              >
                🔒 Yatma onayı sadece ebeveyne aittir
              </span>

              <!-- Geçmiş Kilitli Uyarısı -->
              <span
                v-else-if="getAccess(block, idx).status === 'locked_past'"
                class="rounded-lg px-2 py-0.5 text-[10px] font-bold bg-rose-500/20 text-rose-400"
              >
                ⚠️ Kaçırıldı ({{ theme === 'pastel' ? '-1 ⭐' : '-5 XP' }}) • Ebeveyn onayı bekliyor
              </span>

              <!-- Ebeveyn Onaylı Rozeti -->
              <span
                v-if="parentApprovedIds.includes(block.id)"
                class="rounded-lg px-2 py-0.5 text-[10px] font-bold bg-amber-500/20 text-amber-400"
              >
                Ebeveyn Onaylı
              </span>

              <!-- Minimum %60 Süre Göstergesi -->
              <span
                v-else-if="getAccess(block, idx).status === 'locked_duration'"
                class="rounded-lg px-2 py-0.5 text-[10px] font-bold bg-slate-500/20 opacity-85"
              >
                ⏳ {{ getAccess(block, idx).label }}
              </span>

              <span
                v-if="block.shifted"
                class="rounded-lg px-2 py-0.5 text-[10px] font-bold"
                :class="isPastel ? 'bg-violet-100 text-violet-700' : 'bg-amber-500/20 text-amber-300'"
              >
                +20 dk kaydı
              </span>

              <!-- "Masadayım / Başladım" Eşiği -->
              <button
                v-if="block.id === activeBlockId && !completedIds.includes(block.id) && !isExemptFromMinDuration(block)"
                type="button"
                @click="handleAtDeskClick(block)"
                class="rounded-lg px-2.5 py-1 text-[10px] font-extrabold transition cursor-pointer"
                :class="[
                  startedIds.includes(block.id)
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-400/30'
                    : isPastel && !isQuiet
                      ? 'bg-amber-400 hover:bg-amber-500 text-slate-900'
                      : 'bg-sky-400 hover:bg-sky-300 text-slate-950'
                ]"
              >
                {{ startedIds.includes(block.id) ? 'Masadayım ✓ (Çalışıyor)' : `Masadayım (${theme === 'pastel' ? '+1 ⭐' : '+5 XP'})` }}
              </button>

              <span
                class="rounded-lg px-2 py-0.5 text-[10px] font-bold ml-auto"
                :class="isPastel ? 'bg-amber-100 text-amber-800' : 'bg-sky-500/15 text-sky-300'"
              >
                {{ theme === 'pastel' ? `+${block.stars || 2} ⭐` : `+${block.xp || 20} XP` }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
