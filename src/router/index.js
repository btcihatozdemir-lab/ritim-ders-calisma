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
  },
  {
    path: '/ebeveyn',
    name: 'parent',
    component: ParentView,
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

export default router
