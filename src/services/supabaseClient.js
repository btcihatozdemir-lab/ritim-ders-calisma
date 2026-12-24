import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() || ''
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || ''
export const configuredFamilyId = import.meta.env.VITE_AILE_ID?.trim() || ''
export const aiEdgeFunctionEnabled = import.meta.env.VITE_ENABLE_AI_EDGE_FUNCTION === 'true'

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
  supabaseAnonKey &&
  !supabaseUrl.includes('YOUR_PROJECT_REF') &&
  !supabaseAnonKey.includes('YOUR_SUPABASE_ANON_KEY')
)

let activeParentToken = null

/**
 * Frontend yalnızca anon anahtar kullanır; service_role ASLA istemciye girmez.
 * Ebeveyn PIN doğrulandıktan sonra Edge Function'dan dönen kısa ömürlü JWT
 * Authorization başlığına eklenir.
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

export function setParentSessionToken(token) {
  activeParentToken = token || null
  if (!supabase) return
  if (activeParentToken) {
    supabase.rest.headers.Authorization = `Bearer ${activeParentToken}`
  } else {
    supabase.rest.headers.Authorization = `Bearer ${supabaseAnonKey}`
  }
}

export function getParentSessionToken() {
  return activeParentToken
}

export function getSupabaseClient() {
  return supabase
}
