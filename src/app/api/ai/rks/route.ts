import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { ambilJson, tanyaClaude } from '@/lib/ai-claude'
import { BAB_RKS, teksPasal, type BabRks, type PasalRks } from '@/lib/rks-dokumen'

export const maxDuration = 300

const SISTEM = `Anda ahli kontrak & spesifikasi teknis konstruksi bangunan di Indonesia yang menyusun RKS (Rencana Kerja dan Syarat-syarat).
RKS adalah dokumen tertulis yang mengatur standar mutu bahan, spesifikasi teknis, syarat administrasi, dan ketentuan umum pelaksanaan — pegangan bersama gambar kerja (DED) agar hasil sesuai standar, bukan hitungan biaya.
Tulis dalam Bahasa Indonesia baku yang lugas dan bisa diperiksa di lapangan: sebut angka (mutu beton, campuran adukan, tebal, toleransi, waktu curing, uji), acu SNI/PUIL yang relevan, dan merk atau "setara" bila ada di data proyek.
JANGAN mencantumkan harga atau nilai rupiah. Isi pasal boleh memakai penomoran 1., 2., a., b. dan baris baru.`

type Konteks = { nama: string; lokasi: string; klien: string; bagian: string[]; pekerjaan: string[]; bahan: string[] }

async function konteks(supabase: Awaited<ReturnType<typeof createClient>>, projectId: string): Promise<Konteks> {
  const [{ data: p }, { data: rab }, { data: spek }] = await Promise.all([
    supabase.from('projects').select('name, location, client_name, description').eq('id', projectId).maybeSingle(),
    supabase.from('rab_items').select('section, name, unit, volume').eq('project_id', projectId).order('sort_order').limit(250),
    supabase.from('project_material_specs').select('nama_komponen, satuan, merk, spesifikasi').eq('project_id', projectId).limit(150),
  ])
  return {
    nama: p?.name ?? 'Proyek',
    lokasi: p?.location ?? '',
    klien: p?.client_name ?? '',
    bagian: [...new Set((rab ?? []).map((r) => r.section?.trim()).filter(Boolean) as string[])],
    pekerjaan: (rab ?? []).map((r) => `${r.section ? `[${r.section}] ` : ''}${r.name} (${Number(r.volume).toLocaleString('id-ID')} ${r.unit})`),
    bahan: (spek ?? []).filter((s) => s.merk || s.spesifikasi).map((s) => `${s.nama_komponen}${s.merk ? ` — merk ${s.merk}` : ''}${s.spesifikasi ? ` — ${s.spesifikasi}` : ''}`),
  }
}

const teksKonteks = (k: Konteks) =>
  `Proyek: ${k.nama}\nLokasi: ${k.lokasi || '-'}\nPemilik: ${k.klien || '-'}\n\nDaftar pekerjaan di RAB:\n${k.pekerjaan.join('\n') || '-'}\n\nMerk/spesifikasi bahan yang sudah ditetapkan:\n${k.bahan.join('\n') || '(belum ada — gunakan standar umum & "setara")'}`

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sesi habis' }, { status: 401 })
  const b = (await req.json().catch(() => ({}))) as { projectId?: string; mode?: 'susun' | 'ubah'; bab?: BabRks | null; instruksi?: string; pasal?: { bab: BabRks; judul: string; isi: string } }
  if (!b.projectId) return NextResponse.json({ error: 'projectId wajib' }, { status: 400 })
  const { data: milik } = await supabase.from('projects').select('id').eq('id', b.projectId).maybeSingle()
  if (!milik) return NextResponse.json({ error: 'Proyek tidak ditemukan' }, { status: 404 })

  try {
    const k = await konteks(supabase, b.projectId)
    if (b.mode === 'ubah') {
      if (!b.pasal || !b.instruksi?.trim()) return NextResponse.json({ error: 'Pasal dan instruksi wajib diisi' }, { status: 400 })
      const { teks, model } = await tanyaClaude(
        [
          { role: 'system', content: SISTEM },
          {
            role: 'user',
            content: `${teksKonteks(k)}\n\nPasal RKS saat ini (bab ${b.pasal.bab}):\nJudul: ${b.pasal.judul}\nIsi:\n${b.pasal.isi}\n\nInstruksi pengguna: ${b.instruksi.trim()}\n\nTulis ulang pasal ini sesuai instruksi. Pertahankan bagian yang tidak diminta diubah.\nBalas HANYA JSON: {"judul": string, "isi": string, "ringkasan_perubahan": string}`,
          },
        ],
        { maxTokens: 4000, temperature: 0.2 },
      )
      const j = ambilJson<{ judul: string; isi: string; ringkasan_perubahan?: string }>(teks)
      return NextResponse.json({ judul: j.judul || b.pasal.judul, isi: j.isi || b.pasal.isi, ringkasan: j.ringkasan_perubahan ?? '', model })
    }

    // susun: seluruh RKS atau satu bab
    const { data: ada } = await supabase.from('project_rks_pasal').select('bab, judul, isi').eq('project_id', b.projectId).order('bab').order('urut')
    const babDiminta = b.bab ? BAB_RKS.filter((x) => x.kunci === b.bab) : BAB_RKS
    const { teks, model } = await tanyaClaude(
      [
        { role: 'system', content: SISTEM },
        {
          role: 'user',
          content:
            `${teksKonteks(k)}\n\n` +
            (ada?.length && b.bab ? `Pasal yang sudah ada di bab lain (untuk konsistensi, jangan diulang):\n${teksPasal((ada ?? []).filter((x) => x.bab !== b.bab)).slice(0, 6000)}\n\n` : '') +
            `Susun pasal-pasal RKS untuk: ${babDiminta.map((x) => `${x.kunci} = ${x.judul} (${x.ket})`).join('; ')}.\n` +
            `Bab "teknis": satu pasal untuk SETIAP jenis/bagian pekerjaan yang ada di RAB proyek ini (cara kerja, urutan, toleransi, uji/pemeriksaan). Bab "bahan": satu pasal per kelompok bahan utama yang dipakai.\n` +
            (b.instruksi?.trim() ? `Instruksi tambahan pengguna: ${b.instruksi.trim()}\n` : '') +
            `Balas HANYA JSON: {"pasal": [{"bab": "umum"|"administrasi"|"teknis"|"bahan", "judul": string, "isi": string}]}`,
        },
      ],
      { maxTokens: 16000, temperature: 0.2 },
    )
    const j = ambilJson<{ pasal: PasalRks[] }>(teks)
    const pasal = (j.pasal ?? []).filter((p) => p?.judul && babDiminta.some((x) => x.kunci === p.bab)).map((p) => ({ bab: p.bab, judul: String(p.judul), isi: String(p.isi ?? '') }))
    if (!pasal.length) return NextResponse.json({ error: 'AI tidak menghasilkan pasal. Coba lagi.' }, { status: 422 })
    return NextResponse.json({ pasal, model })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'AI gagal' }, { status: 500 })
  }
}
