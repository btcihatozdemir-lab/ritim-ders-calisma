// Supabase Edge Function: verify-pin
// Ebeveyn PIN doğrulamasını sunucu tarafında (hash kontrolü + 5 yanlışta 15 dk kilit) yapar.
// Gerekli ortam değişkenleri (Supabase Dashboard -> Project Settings -> Edge Functions):
//   SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY   (yalnızca sunucuda!)
//   SUPABASE_JWT_SECRET         (opsiyonel: RLS ile tam uyumlu JWT üretimi için)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const MAX_ATTEMPTS = 5
const LOCK_MINUTES = 15

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  })
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromHex(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2)
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  }
  return bytes
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('')
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

async function hashPin(pin: string, existingSaltHex?: string): Promise<string> {
  const encoder = new TextEncoder()
  const salt = existingSaltHex ? fromHex(existingSaltHex) : crypto.getRandomValues(new Uint8Array(16))
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  )
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100_000 },
    keyMaterial,
    256
  )
  return `${toHex(salt)}$${toHex(new Uint8Array(bits))}`
}

async function verifyPinHash(pin: string, storedHash: string): Promise<boolean> {
  const [saltHex, expectedHashHex] = (storedHash || '').split('$')
  if (!saltHex || !expectedHashHex) return false
  const derived = await hashPin(pin, saltHex)
  const [, derivedHex] = derived.split('$')
  return timingSafeEqual(derivedHex, expectedHashHex)
}

async function signParentJwt(aileId: string, jwtSecret: string): Promise<string> {
  const encoder = new TextEncoder()
  const now = Math.floor(Date.now() / 1000)
  const header = toBase64Url(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })))
  const payload = toBase64Url(
    encoder.encode(
      JSON.stringify({
        aud: 'authenticated',
        role: 'authenticated',
        sub: `parent:${aileId}`,
        aile_id: aileId,
        is_parent: true,
        iat: now,
        exp: now + 60 * 60 * 12, // 12 saat geçerli
      })
    )
  )
  const data = `${header}.${payload}`
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(jwtSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(data))
  return `${data}.${toBase64Url(new Uint8Array(signature))}`
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Yalnızca POST desteklenir.' }, 405)
  }

  try {
    const { aileId, pin, action = 'verify' } = await req.json()
    if (!aileId || typeof pin !== 'string' || !/^\d{4,8}$/.test(pin.trim())) {
      return jsonResponse({ ok: false, error: 'Geçerli aile ID ve 4–8 haneli rakam PIN girin.' }, 400)
    }

    const cleanPin = pin.trim()
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const jwtSecret = Deno.env.get('SUPABASE_JWT_SECRET') || serviceRoleKey

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ ok: false, error: 'Sunucu ortam değişkenleri eksik.' }, 500)
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    const { data: aile, error: fetchErr } = await admin
      .from('aileler')
      .select('id, ad, pin_hash, pin_deneme, pin_kilit_bitis')
      .eq('id', aileId)
      .single()

    if (fetchErr || !aile) {
      return jsonResponse({ ok: false, error: 'Aile kaydı bulunamadı.' }, 404)
    }

    // İlk kez PIN tanımlama (sadece pin_hash henüz boşsa)
    if (action === 'set-pin') {
      if (aile.pin_hash) {
        return jsonResponse({ ok: false, error: 'Bu aile için zaten bir PIN tanımlı.' }, 409)
      }
      const newHash = await hashPin(cleanPin)
      const { error: updateErr } = await admin
        .from('aileler')
        .update({ pin_hash: newHash, pin_deneme: 0, pin_kilit_bitis: null })
        .eq('id', aile.id)

      if (updateErr) {
        return jsonResponse({ ok: false, error: 'PIN kaydedilemedi.' }, 500)
      }
      const token = await signParentJwt(aile.id, jwtSecret!)
      return jsonResponse({ ok: true, token, aileAd: aile.ad, message: 'Ebeveyn PIN oluşturuldu.' })
    }

    // Kilit kontrolü
    if (aile.pin_kilit_bitis) {
      const lockUntil = new Date(aile.pin_kilit_bitis).getTime()
      const nowMs = Date.now()
      if (lockUntil > nowMs) {
        const remainingMinutes = Math.ceil((lockUntil - nowMs) / 60_000)
        return jsonResponse(
          {
            ok: false,
            locked: true,
            lockedUntil: aile.pin_kilit_bitis,
            remainingMinutes,
            error: `Çok fazla hatalı deneme. Lütfen ${remainingMinutes} dakika sonra tekrar deneyin.`,
          },
          423
        )
      }
    }

    if (!aile.pin_hash) {
      return jsonResponse(
        { ok: false, needsSetup: true, error: 'Bu aile için henüz ebeveyn PIN tanımlanmamış.' },
        400
      )
    }

    const isValid = await verifyPinHash(cleanPin, aile.pin_hash)

    if (!isValid) {
      const nextAttempts = (aile.pin_deneme || 0) + 1
      const shouldLock = nextAttempts >= MAX_ATTEMPTS
      const lockUntilIso = shouldLock
        ? new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString()
        : null

      await admin
        .from('aileler')
        .update({
          pin_deneme: nextAttempts,
          pin_kilit_bitis: lockUntilIso,
        })
        .eq('id', aile.id)

      if (shouldLock) {
        return jsonResponse(
          {
            ok: false,
            locked: true,
            lockedUntil: lockUntilIso,
            remainingMinutes: LOCK_MINUTES,
            attemptsLeft: 0,
            error: `5 hatalı deneme! Panel ${LOCK_MINUTES} dakika kilitlendi.`,
          },
          423
        )
      }

      const attemptsLeft = MAX_ATTEMPTS - nextAttempts
      return jsonResponse(
        {
          ok: false,
          locked: false,
          attemptsLeft,
          error: `Hatalı PIN. Kalan deneme hakkı: ${attemptsLeft}`,
        },
        401
      )
    }

    // Doğru PIN -> sayacı sıfırla ve ebeveyn JWT döndür
    await admin
      .from('aileler')
      .update({ pin_deneme: 0, pin_kilit_bitis: null })
      .eq('id', aile.id)

    const token = await signParentJwt(aile.id, jwtSecret!)
    return jsonResponse({
      ok: true,
      token,
      aileAd: aile.ad,
      expiresInSeconds: 60 * 60 * 12,
    })
  } catch (err) {
    return jsonResponse(
      { ok: false, error: err instanceof Error ? err.message : 'Beklenmeyen hata.' },
      500
    )
  }
})
