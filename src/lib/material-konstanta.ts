import type { MaterialKind } from '@/types/database'

export const KATEGORI_MATERIAL: Record<string, string> = {
  semen: 'Semen',
  pasir: 'Pasir',
  kerikil: 'Kerikil/Split',
  besi: 'Besi Beton/Tulangan',
  baja: 'Besi & Baja Konstruksi',
  kayu: 'Kayu',
  bata: 'Bata & Pasangan Dinding',
  beton: 'Beton, Pracetak & Panel',
  keramik: 'Keramik & Penutup Lantai/Dinding',
  cat: 'Cat & Finishing',
  pipa: 'Pipa & Perpipaan',
  kabel: 'Kabel Listrik',
  elektrikal: 'Elektrikal & Penerangan',
  mep_utilitas: 'Fire Alarm, AC & Utilitas Mekanikal',
  sanitair: 'Sanitair',
  atap: 'Penutup Atap',
  rangka_atap: 'Rangka Atap',
  talang: 'Talang & Lisplank',
  insulasi: 'Insulasi & Peredam',
  waterproofing: 'Waterproofing',
  plafon: 'Plafon',
  pintu_jendela: 'Pintu & Jendela',
  kaca_aluminium: 'Kaca & Aluminium',
  ornamen: 'Ornamen & Signage',
  lansekap: 'Lansekap & Taman',
  jalan: 'Jalan, Perkerasan & Drainase',
  tanah: 'Tanah, Galian & Timbunan',
  geotekstil: 'Geotekstil & Geomembran',
  alat_bantu: 'Alat Bantu & Persiapan',
  lainnya: 'Lainnya',
}

export const labelKategori = (k: string) =>
  KATEGORI_MATERIAL[k] ?? k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

export const JENIS_HITUNG: Record<MaterialKind, string> = {
  bulk: 'Curah / satuan langsung (semen sak, pasir m³)',
  linear: 'Batangan (besi, hollow, kaso)',
  sheet: 'Lembaran (multiplek, gypsum, kalsi)',
  coverage: 'Daya sebar (cat, plamir)',
  count: 'Hitung per m² (bata, keramik, genteng)',
}

export const SATUAN_UMUM = ['sak', 'kg', 'm3', 'm2', 'm1', 'm', 'btg', 'lbr', 'bh', 'unit', 'pail', 'kaleng', 'ltr', 'roll', 'dus', 'set', 'titik', 'truk', 'ls']
