/**
 * Satu-satunya jalan bahan "ketikan" (resep borongan, input manual) masuk ke
 * database Material. Bukan file "use server": menerima klien Supabase.
 *
 * Latar: resep borongan dulu menulis nama + harga perkiraan langsung ke
 * komponen AHSP tanpa material_id. Bahannya muncul di RAB & Purchasing tapi
 * tidak ada di menu Material — harganya tidak bisa diatur di satu tempat dan
 * Purchasing tidak bisa membawa supplier/merk.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

const ATURAN: [RegExp, string][] = [
  [/plafon|platon|plafond|gypsum|kalsi|list pvc|compound/i, 'plafon'],
  [/sekrup roofing|atap|genteng|spandek/i, 'atap'],
  [/talang|lisplank/i, 'talang'],
  [/pipa|paralon|socket|sambungan|elbow|lem pvc/i, 'pipa'],
  [/mcb|saklar|stop ?kontak|lampu|kabel/i, 'elektrikal'],
  [/keramik|nat\b|granit/i, 'keramik'],
  [/cat|epoxy|thinner|plamir|meni/i, 'cat'],
  [/rumput|tanaman|pupuk/i, 'lansekap'],
  [/hollow|besi/i, 'baja'],
  [/semen|mortar/i, 'semen'],
]

export function tebakKategori(nama: string): string {
  return ATURAN.find(([re]) => re.test(nama))?.[1] ?? 'lainnya'
}

/**
 * Cari material dengan nama & satuan yang sama (bawaan maupun milik user);
 * kalau tidak ada, daftarkan sebagai material milik user. Mengembalikan id,
 * atau null bila gagal (pemanggil tetap jalan dengan bahan tak tertaut).
 */
export async function pastikanMaterial(
  supabase: SupabaseClient,
  ownerId: string,
  b: { nama: string; satuan: string; harga: number },
  cache?: Map<string, string | null>,
): Promise<{ id: string | null; baru: boolean }> {
  const nama = b.nama.trim()
  const satuan = b.satuan.trim()
  if (!nama || !satuan) return { id: null, baru: false }
  const k = `${nama.toLowerCase()}|${satuan.toLowerCase()}`
  if (cache?.has(k)) return { id: cache.get(k)!, baru: false }

  const { data: ada } = await supabase
    .from('materials_v')
    .select('id')
    .ilike('name', nama.replace(/[%_]/g, '\\$&'))
    .ilike('unit', satuan)
    .limit(1)
    .maybeSingle()
  if (ada?.id) {
    cache?.set(k, ada.id)
    return { id: ada.id, baru: false }
  }
  const { data: baru } = await supabase
    .from('materials')
    .insert({
      owner_id: ownerId,
      name: nama,
      unit: satuan,
      price: b.harga > 0 ? b.harga : 0,
      category: tebakKategori(nama),
      kind: 'count',
      specification: 'Didaftarkan otomatis dari resep/breakdown borongan — periksa harga, kategori & supplier.',
    })
    .select('id')
    .single()
  const id = baru?.id ?? null
  cache?.set(k, id)
  return { id, baru: !!id }
}
