import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

// GitHub Pages & yerel geliştirme için dinamik base ayarı.
// CI içinde BASE_PATH="/<repo-adi>/" olarak verilebilir; varsayılan "./" göreli yoldur.
const repoName = process.env.GITHUB_REPOSITORY?.split('/')[1]
const base =
  process.env.BASE_PATH ||
  (process.env.GITHUB_ACTIONS && repoName ? `/${repoName}/` : './')

export default defineConfig({
  base,
  plugins: [vue(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vue-vendor': ['vue', 'vue-router'],
          'supabase-vendor': ['@supabase/supabase-js'],
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
  },
})
