<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import Icons from './Icons.vue'

const props = defineProps({
  role: { type: String, default: null },
  theme: { type: String, default: 'dark' },
  isQuiet: { type: Boolean, default: false },
})

const route = useRoute()

const cockpitPath = computed(() => {
  if (props.role === 'grade3') return '/kokpit/grade3'
  return '/kokpit/grade7'
})

const isDark = computed(() => props.isQuiet || props.theme === 'dark')
</script>

<template>
  <nav
    class="fixed bottom-0 inset-x-0 z-30 border-t backdrop-blur-lg"
    :class="[
      isDark
        ? 'bg-slate-950/90 border-slate-800 text-slate-300'
        : 'bg-white/90 border-slate-200 text-slate-600'
    ]"
  >
    <div class="max-w-5xl mx-auto px-3 py-2 grid grid-cols-3 gap-2">
      <router-link
        :to="cockpitPath"
        class="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-2xl text-[11px] font-semibold transition"
        :class="[
          route.path.startsWith('/kokpit')
            ? isDark
              ? 'bg-sky-500/20 text-sky-300'
              : 'bg-amber-100 text-amber-800'
            : 'opacity-75 hover:opacity-100'
        ]"
      >
        <Icons name="home" :size="18" />
        <span>Kokpit</span>
      </router-link>

      <router-link
        to="/ebeveyn"
        class="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-2xl text-[11px] font-semibold transition"
        :class="[
          route.path === '/ebeveyn'
            ? isDark
              ? 'bg-sky-500/20 text-sky-300'
              : 'bg-indigo-100 text-indigo-800'
            : 'opacity-75 hover:opacity-100'
        ]"
      >
        <Icons name="users" :size="18" />
        <span>Ebeveyn</span>
      </router-link>

      <router-link
        to="/ayarlar"
        class="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-2xl text-[11px] font-semibold transition"
        :class="[
          route.path === '/ayarlar'
            ? isDark
              ? 'bg-sky-500/20 text-sky-300'
              : 'bg-emerald-100 text-emerald-800'
            : 'opacity-75 hover:opacity-100'
        ]"
      >
        <Icons name="settings" :size="18" />
        <span>Ayarlar</span>
      </router-link>
    </div>
  </nav>
</template>
