-- ============================================================
-- 0026 — Integrasi antarmenu, WhatsApp, pustaka take-off
-- ============================================================

-- Kontak WhatsApp (tujuan notifikasi selain grup)
create table if not exists public.wa_contacts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  nama text not null,
  nomor text not null,
  peran text,
  created_at timestamptz not null default now()
);
alter table public.wa_contacts enable row level security;
drop policy if exists "wa_contacts: crud own" on public.wa_contacts;
create policy "wa_contacts: crud own" on public.wa_contacts
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

alter table public.wa_settings add column if not exists grup_cache jsonb;

-- Tenaga kerja: kontak & rekening (dipakai SPK & pembayaran termin)
alter table public.labours
  add column if not exists phone text,
  add column if not exists bank_info text;

-- SPK menunjuk ke master tenaga kerja
alter table public.manpower_spk
  add column if not exists labour_id uuid references public.labours (id) on delete set null;
create index if not exists manpower_spk_labour_idx on public.manpower_spk (labour_id);

-- Peralatan: tarif sewa internal (dipakai biaya sewa alat proyek)
alter table public.equipment
  add column if not exists tarif_sewa_harian numeric(16,2) not null default 0;

-- Biaya non-AHSP menunjuk ke master peralatan/supplier
alter table public.project_cost_extras
  add column if not exists equipment_id uuid references public.equipment (id) on delete set null,
  add column if not exists supplier_id uuid references public.suppliers (id) on delete set null;

-- Take-off: kategori pekerjaan, preset alat, parameter & item turunan
alter table public.takeoff_marks
  add column if not exists kategori text,
  add column if not exists preset text,
  add column if not exists params jsonb not null default '{}'::jsonb,
  add column if not exists tautan jsonb not null default '{}'::jsonb;

comment on column public.takeoff_marks.tautan is
  'Peta { kunci_turunan: ahsp_item_id } — satu ukuran bisa menghasilkan beberapa item RAB (mis. dinding → bata, plester, acian, cat).';
