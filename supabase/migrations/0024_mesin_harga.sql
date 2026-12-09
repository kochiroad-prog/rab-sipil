-- ============================================================
-- 0024 — Mesin Harga GoStruc (Fase 1)
-- HPP dibentuk dari 5 komponen: material, upah, sewa alat,
-- manajerial (pengawasan + instruksi gambar kerja), perijinan.
-- Tiap komponen punya markup sendiri; margin dijaga batas bawah.
-- Satu-satunya penghitung angka: src/lib/mesin-harga.ts
-- ============================================================

-- ---------- Pengaturan harga per proyek ----------
alter table public.projects
  add column if not exists markup_material numeric(6,2) not null default 15,
  add column if not exists markup_upah numeric(6,2) not null default 40,
  add column if not exists markup_alat numeric(6,2) not null default 20,
  add column if not exists markup_lainnya numeric(6,2) not null default 20,
  add column if not exists fee_material_klien_pct numeric(6,2) not null default 10,
  add column if not exists overhead_kantor_pct numeric(6,2) not null default 8,
  add column if not exists contingency_pct numeric(6,2) not null default 3,
  add column if not exists margin_floor_pct numeric(6,2) not null default 15,
  add column if not exists target_margin_pct numeric(6,2) not null default 30,
  add column if not exists risiko jsonb not null default '{}'::jsonb;

comment on column public.projects.overhead_percent is
  'Overhead & profit STANDAR AHSP (dipakai lembar analisa Excel). Bukan bagian mesin harga — lihat overhead_kantor_pct & markup_*.';
comment on column public.projects.fee_material_klien_pct is
  'Fee pengelolaan (%) atas nilai material yang dibeli sendiri oleh klien.';
comment on column public.projects.margin_floor_pct is
  'Batas bawah margin bersih (% dari harga jual sebelum PPN). Penawaran di bawahnya ditolak.';
comment on column public.projects.risiko is
  'Skor 12 variabel risiko proyek: { kunci: 1|2|3 }.';

-- ---------- Material dibeli klien (per baris RAB) ----------
alter table public.rab_items
  add column if not exists material_klien boolean not null default false;

comment on column public.rab_items.material_klien is
  'true = material baris ini dibelanjakan sendiri oleh klien; harga jual hanya upah+alat, ditambah fee pengelolaan.';

-- ---------- Biaya non-AHSP: manajerial, perijinan, sewa alat ----------
create table if not exists public.project_cost_extras (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  kategori text not null check (kategori in ('pengawasan', 'gambar_kerja', 'perijinan', 'sewa_alat', 'lainnya')),
  name text not null,
  qty numeric(16,3) not null default 1,
  unit text not null default 'ls',
  unit_cost numeric(16,2) not null default 0,
  markup_pct numeric(6,2) not null default 0,
  notes text,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists project_cost_extras_project_idx on public.project_cost_extras (project_id);

alter table public.project_cost_extras enable row level security;

drop policy if exists "project_cost_extras: crud via project owner" on public.project_cost_extras;
create policy "project_cost_extras: crud via project owner" on public.project_cost_extras
  for all using (
    exists (select 1 from public.projects p where p.id = project_id and p.owner_id = auth.uid())
  ) with check (
    exists (select 1 from public.projects p where p.id = project_id and p.owner_id = auth.uid())
  );

-- ---------- Catatan negosiasi ----------
create table if not exists public.negotiation_notes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  tanggal date not null default current_date,
  permintaan_klien text not null,
  tekanan text not null default 'sedang' check (tekanan in ('rendah', 'sedang', 'tinggi')),
  opsi_ditawarkan text,
  hasil text,
  harga_sebelum numeric(16,2),
  harga_sesudah numeric(16,2),
  margin_sesudah_pct numeric(6,2),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create index if not exists negotiation_notes_project_idx on public.negotiation_notes (project_id);

alter table public.negotiation_notes enable row level security;

drop policy if exists "negotiation_notes: crud via project owner" on public.negotiation_notes;
create policy "negotiation_notes: crud via project owner" on public.negotiation_notes
  for all using (
    exists (select 1 from public.projects p where p.id = project_id and p.owner_id = auth.uid())
  ) with check (
    exists (select 1 from public.projects p where p.id = project_id and p.owner_id = auth.uid())
  );
