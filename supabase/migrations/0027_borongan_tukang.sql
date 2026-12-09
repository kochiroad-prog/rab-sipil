-- ============================================================
-- 0027 — Borongan tukang
-- Journey: tukang menghitung sendiri harga borongan (upah per item),
-- estimator membreakdown material per item, arsitek mengunggah denah
-- kemudian untuk verifikasi volume. Hasilnya diterbitkan ke RAB sebagai
-- AHSP milik user (komponen upah + material) sehingga mesin harga,
-- purchasing, dan SPK membaca jalur yang sama dengan item AHSP biasa.
-- ============================================================

create table if not exists public.borongan_sheets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  judul text not null default 'Penawaran borongan tukang',
  worker_name text,
  labour_id uuid references public.labours (id) on delete set null,
  tanggal date not null default current_date,
  total_tulisan numeric(16,2),
  catatan text,
  foto_urls text[] not null default '{}',
  spk_id uuid references public.manpower_spk (id) on delete set null,
  diterbitkan_at timestamptz,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists borongan_sheets_project_idx on public.borongan_sheets (project_id);

create table if not exists public.borongan_zona (
  id uuid primary key default gen_random_uuid(),
  sheet_id uuid not null references public.borongan_sheets (id) on delete cascade,
  kode text not null,
  nama text,
  lantai text,
  total_tulisan numeric(16,2),
  catatan text,
  sort integer not null default 0
);
create index if not exists borongan_zona_sheet_idx on public.borongan_zona (sheet_id);

create table if not exists public.borongan_items (
  id uuid primary key default gen_random_uuid(),
  sheet_id uuid not null references public.borongan_sheets (id) on delete cascade,
  zona_id uuid not null references public.borongan_zona (id) on delete cascade,
  uraian text not null,
  satuan text not null default 'ls',
  volume numeric(14,3) not null default 1,
  harga_upah numeric(16,2),
  total_tulisan numeric(16,2),
  catatan text,
  dicoret boolean not null default false,
  sort integer not null default 0,
  ahsp_item_id uuid references public.ahsp_items (id) on delete set null,
  rab_item_id uuid references public.rab_items (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists borongan_items_sheet_idx on public.borongan_items (sheet_id);

create table if not exists public.borongan_materials (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.borongan_items (id) on delete cascade,
  material_id uuid references public.materials (id) on delete set null,
  nama text not null,
  satuan text not null,
  koef numeric(14,5) not null default 0,
  harga numeric(16,2) not null default 0,
  sumber text not null default 'manual' check (sumber in ('manual', 'saran', 'database')),
  sort integer not null default 0
);
create index if not exists borongan_materials_item_idx on public.borongan_materials (item_id);

-- ---------- RLS: semuanya ikut kepemilikan proyek ----------
alter table public.borongan_sheets enable row level security;
alter table public.borongan_zona enable row level security;
alter table public.borongan_items enable row level security;
alter table public.borongan_materials enable row level security;

create or replace function public.milik_sheet_borongan(sid uuid)
returns boolean language sql stable security invoker set search_path = public as $$
  select exists (select 1 from public.borongan_sheets s where s.id = sid and public.milik_proyek(s.project_id))
$$;

drop policy if exists "borongan_sheets: pemilik proyek" on public.borongan_sheets;
create policy "borongan_sheets: pemilik proyek" on public.borongan_sheets
  for all using (public.milik_proyek(project_id)) with check (public.milik_proyek(project_id));

drop policy if exists "borongan_zona: pemilik proyek" on public.borongan_zona;
create policy "borongan_zona: pemilik proyek" on public.borongan_zona
  for all using (public.milik_sheet_borongan(sheet_id)) with check (public.milik_sheet_borongan(sheet_id));

drop policy if exists "borongan_items: pemilik proyek" on public.borongan_items;
create policy "borongan_items: pemilik proyek" on public.borongan_items
  for all using (public.milik_sheet_borongan(sheet_id)) with check (public.milik_sheet_borongan(sheet_id));

drop policy if exists "borongan_materials: pemilik proyek" on public.borongan_materials;
create policy "borongan_materials: pemilik proyek" on public.borongan_materials
  for all using (exists (select 1 from public.borongan_items i where i.id = item_id and public.milik_sheet_borongan(i.sheet_id)))
  with check (exists (select 1 from public.borongan_items i where i.id = item_id and public.milik_sheet_borongan(i.sheet_id)));
