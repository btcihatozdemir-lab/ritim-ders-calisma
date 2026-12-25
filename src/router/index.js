import { createRouter, createWebHashHistory } from 'vue-router'
import RoleSelectView from '../views/RoleSelectView.vue'
import StudentCockpitView from '../views/StudentCockpitView.vue'
import ParentView from '../views/ParentView.vue'
import SettingsView from '../views/SettingsView.vue'
import { loadState } from '../utils/storage.js'

const routes = [
  {
    path: '/',
    name: 'root',
    redirect: () => {
      const saved = loadState()
      if (saved.role === 'grade7') return '/kokpit/grade7'
      if (saved.role === 'grade3') return '/kokpit/grade3'
      if (saved.role === 'parent') return '/ebeveyn'
      return '/rol-sec'
    },
  },
  {
    path: '/rol-sec',
    name: 'role-select',
    component: RoleSelectView,
  },
  {
    path: '/kokpit/:profileId(grade7|grade3)',
    name: 'cockpit',
    component: StudentCockpitView,
    props: true,
    meta: { manifest: './manifest-grade7.webmanifest' },
  },
  {
    path: '/ebeveyn',
    name: 'parent',
    component: ParentView,
    meta: { manifest: './manifest-parent.webmanifest', requiresParent: true },
  },
  {
    path: '/ayarlar',
    name: 'settings',
    component: SettingsView,
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/',
  },
]

const router = createRouter({
  // GitHub Pages'te 404 olmaması için Hash mode
  history: createWebHashHistory(),
  routes,
})

function updateManifestForRoute(to) {
  if (typeof document === 'undefined') return
  let href = './manifest.webmanifest'
  let title = 'Ritim — Aile Ders & Odak Kokpiti'

  if (to.path === '/ebeveyn') {
    href = './manifest-parent.webmanifest'
    title = 'Ritim Ebeveyn Paneli'
  } else if (to.path === '/kokpit/grade7') {
    href = './manifest-grade7.webmanifest'
    title = 'Ritim — 7. Sınıf LGS Kokpiti'
  } else if (to.path === '/kokpit/grade3') {
    href = './manifest-grade3.webmanifest'
    title = 'Ritim — 3. Sınıf Yıldız Ekranı'
  }

  document.title = title
  const link = document.querySelector('link[rel="manifest"]')
  if (link && link.getAttribute('href') !== href) {
    link.setAttribute('href', href)
  }
}

router.beforeEach((to) => {
  const saved = loadState()
  // Öğrenci cihazında Ebeveyn paneline doğrudan erişimi engelle
  if (to.meta?.requiresParent && (saved.role === 'grade7' || saved.role === 'grade3')) {
    return `/kokpit/${saved.role}`
  }
  return true
})

router.afterEach((to) => {
  updateManifestForRoute(to)
})

export default router
