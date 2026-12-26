import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() || ''
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || ''
export const configuredFamilyId = import.meta.env.VITE_AILE_ID?.trim() || ''
export const aiEdgeFunctionEnabled = import.meta.env.VITE_ENABLE_AI_EDGE_FUNCTION === 'true'

const SESSION_TOKEN_KEY = 'ritim_session_jwt_v1'

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
  supabaseAnonKey &&
  !supabaseUrl.includes('YOUR_PROJECT_REF') &&
  !supabaseAnonKey.includes('YOUR_SUPABASE_ANON_KEY')
)

function readStoredToken() {
  if (typeof localStorage === 'undefined') return null
  try {
    return localStorage.getItem(SESSION_TOKEN_KEY) || null
  } catch {
    return null
  }
}

let activeParentToken = readStoredToken()

/**
 * Frontend yalnızca anon anahtar kullanır; service_role ASLA istemciye girmez.
 * Ebeveyn PIN doğrulandıktan sonra Edge Function'dan dönen JWT hem REST
 * Authorization başlığına hem de Realtime WebSocket oturumuna uygulanır.
 */
export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    })
  : null

function applyTokenToClient(token) {
  if (!supabase) return
  if (token) {
    supabase.rest.headers.Authorization = `Bearer ${token}`
    try {
      supabase.realtime?.setAuth?.(token)
    } catch {
      // Eski sürümlerde sessizce geç
    }
  } else {
    supabase.rest.headers.Authorization = `Bearer ${supabaseAnonKey}`
    try {
      supabase.realtime?.setAuth?.(supabaseAnonKey)
    } catch {
      // ignore
    }
  }
}

// Sayfa yenilendiğinde mevcut token'ı hemen uygula
if (activeParentToken) {
  applyTokenToClient(activeParentToken)
}

export function setParentSessionToken(token) {
  activeParentToken = token || null
  if (typeof localStorage !== 'undefined') {
    try {
      if (activeParentToken) localStorage.setItem(SESSION_TOKEN_KEY, activeParentToken)
      else localStorage.removeItem(SESSION_TOKEN_KEY)
    } catch {
      // ignore
    }
  }
  applyTokenToClient(activeParentToken)
}

export function getParentSessionToken() {
  return activeParentToken
}

export function getSupabaseClient() {
  return supabase
}
