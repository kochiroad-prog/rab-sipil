/**
 * Pemanggil AI Claude lewat OpenRouter — satu pintu untuk fitur yang butuh membaca
 * tulisan tangan / menyusun dokumen (Borongan dari foto, RKS).
 *
 * Model dipilih lewat env `OPENROUTER_CLAUDE_MODEL`. Bila model itu ditolak OpenRouter
 * (nama model berubah / belum tersedia di akun), otomatis turun ke cadangan berikutnya,
 * supaya fitur tidak mati hanya karena nama model.
 */
type Konten = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }
export type PesanAi = { role: 'system' | 'user' | 'assistant'; content: string | Konten[] }

export const MODEL_CLAUDE_UTAMA = 'anthropic/claude-sonnet-5.5'
const CADANGAN = ['anthropic/claude-sonnet-5', 'anthropic/claude-sonnet-4.5', 'openai/gpt-4o']

export function daftarModel(): string[] {
  const env = process.env.OPENROUTER_CLAUDE_MODEL?.trim()
  return [...new Set([env || MODEL_CLAUDE_UTAMA, MODEL_CLAUDE_UTAMA, ...CADANGAN].filter(Boolean))]
}

export async function tanyaClaude(
  messages: PesanAi[],
  opsi: { maxTokens?: number; temperature?: number } = {},
): Promise<{ teks: string; model: string }> {
  const apiKey = process.env.OPENROUTER_API_KEY
  if (!apiKey) throw new Error('OPENROUTER_API_KEY belum diisi di Environment Variables Vercel.')
  let terakhir = ''
  for (const model of daftarModel()) {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': process.env.NEXT_PUBLIC_APP_URL ?? 'https://rab-sipil.vercel.app',
        'X-Title': 'GoStruc',
      },
      body: JSON.stringify({ model, messages, temperature: opsi.temperature ?? 0.1, max_tokens: opsi.maxTokens ?? 8000 }),
    })
    if (res.ok) {
      const data = await res.json()
      const teks = data?.choices?.[0]?.message?.content
      if (typeof teks === 'string' && teks.trim()) return { teks, model: data?.model ?? model }
      terakhir = 'AI tidak mengembalikan jawaban.'
      continue
    }
    const t = await res.text()
    terakhir = `OpenRouter ${res.status}: ${t.slice(0, 240)}`
    // 400/404 = model tidak dikenal → coba cadangan. 401/402/429 = masalah akun/kuota → berhenti.
    if (![400, 404, 503].includes(res.status)) break
  }
  throw new Error(terakhir || 'AI gagal dipanggil')
}

/** Ambil JSON dari jawaban AI (kadang dibungkus ```json). */
export function ambilJson<T>(teks: string): T {
  let t = teks.trim().replace(/^```(?:json)?/i, '').replace(/```\s*$/i, '').trim()
  const a = t.indexOf('{')
  const b = t.indexOf('[')
  const pakaiArr = b >= 0 && (a < 0 || b < a)
  const awal = pakaiArr ? b : a
  const akhir = pakaiArr ? t.lastIndexOf(']') : t.lastIndexOf('}')
  if (awal >= 0 && akhir > awal) t = t.slice(awal, akhir + 1)
  return JSON.parse(t) as T
}
