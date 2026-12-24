// Opsiyonel Supabase Edge Function: ai-schedule-suggest
// Gemini API anahtarını tarayıcıdan gizleyerek sunucu tarafında JSON program önerisi üretir.
// Gerekli ortam değişkeni: GEMINI_API_KEY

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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return jsonResponse({ ok: false, error: 'Yalnızca POST desteklenir.' }, 405)

  try {
    const { prompt } = await req.json()
    if (!prompt || typeof prompt !== 'string') {
      return jsonResponse({ ok: false, error: 'Prompt metni eksik.' }, 400)
    }

    const apiKey = Deno.env.get('GEMINI_API_KEY')
    if (!apiKey) {
      return jsonResponse(
        {
          ok: false,
          error: 'GEMINI_API_KEY tanımlı değil. Hazır promptu kopyalayıp kendi YZ aracınızda çalıştırabilirsiniz.',
        },
        503
      )
    }

    const model = Deno.env.get('GEMINI_MODEL') || 'gemini-2.0-flash'
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.4,
          },
        }),
      }
    )

    if (!res.ok) {
      const txt = await res.text()
      return jsonResponse({ ok: false, error: `Gemini hatası: ${res.status} ${txt.slice(0, 180)}` }, 502)
    }

    const data = await res.json()
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || ''
    return jsonResponse({ ok: true, rawJson: rawText })
  } catch (err) {
    return jsonResponse(
      { ok: false, error: err instanceof Error ? err.message : 'Beklenmeyen hata.' },
      500
    )
  }
})
