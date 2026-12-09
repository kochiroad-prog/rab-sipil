-- ============================================================
-- 0025 — Fase 2 (eksekusi), Fase 3 (lapangan & bonus), Fase 4 (take-off visual)
-- Semua penambahan; tidak ada data lama yang diubah.
-- ============================================================

-- ---------- helper RLS: proyek milik user ----------
create or replace function public.milik_proyek(pid uuid)
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select exists (select 1 from public.projects p where p.id = pid and p.owner_id = auth.uid())
$$;

-- =========================== FASE 2 ===========================

-- Uang masuk dari klien (DP, termin, pelunasan). Pilar "DP klien" dibaca dari sini.
create table if not exists public.project_incomes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  tanggal date not null default current_date,
  jenis text not null default 'dp' check (jenis in ('dp', 'termin', 'pelunasan', 'lainnya')),
  amount numeric(16,2) not null check (amount > 0),
  note text,
  proof_url text,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists project_incomes_project_idx on public.project_incomes (project_id);
alter table public.project_incomes enable row level security;
drop policy if exists "project_incomes: via proyek" on public.project_incomes;
create policy "project_incomes: via proyek" on public.project_incomes
  for all using (public.milik_proyek(project_id)) with check (public.milik_proyek(project_id));

-- Kapan & oleh siapa proyek resmi masuk produksi (status 'active').
alter table public.projects
  add column if not exists produksi_mulai_at timestamptz,
  add column if not exists produksi_potret jsonb;

comment on column public.projects.produksi_potret is
  'Potret pilar kesiapan & angka harga saat proyek dimulai (jejak audit).';

-- SPK tiga tahap: draft -> final (nilai beku) -> agreed (disepakati/ditandatangani).
-- Kolom status adalah text bebas sejak 0019; 'final' ditambahkan di kode.
alter table public.manpower_spk
  add column if not exists final_at timestamptz,
  add column if not exists peran text not null default 'tukang',
  add column if not exists porsi_tetap_pct numeric(5,2) not null default 80;

do $$ begin
  alter table public.manpower_spk
    add constraint manpower_spk_peran_check check (peran in ('mandor', 'tukang', 'kenek'));
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.manpower_spk
    add constraint manpower_spk_porsi_check check (porsi_tetap_pct > 0 and porsi_tetap_pct <= 100);
exception when duplicate_object then null; end $$;

comment on column public.manpower_spk.grand_total is
  'Nilai upah PENUH (100%) yang dianggarkan. Dibayar: porsi_tetap_pct lewat termin + bonus kinerja sesuai penilaian.';

alter table public.labour_termins
  add column if not exists is_retensi boolean not null default false,
  add column if not exists is_bonus boolean not null default false;

-- =========================== FASE 3 ===========================

-- Penilaian bonus per kriteria (0–100% tercapai). Satu baris per kriteria per SPK.
create table if not exists public.spk_bonus_penilaian (
  id uuid primary key default gen_random_uuid(),
  spk_id uuid not null references public.manpower_spk (id) on delete cascade,
  kriteria text not null,
  persen_tercapai numeric(5,2) not null check (persen_tercapai >= 0 and persen_tercapai <= 100),
  catatan text,
  dinilai_oleh uuid references auth.users (id) on delete set null default auth.uid(),
  dinilai_at timestamptz not null default now(),
  unique (spk_id, kriteria)
);
alter table public.spk_bonus_penilaian enable row level security;
drop policy if exists "spk_bonus_penilaian: via spk" on public.spk_bonus_penilaian;
create policy "spk_bonus_penilaian: via spk" on public.spk_bonus_penilaian
  for all using (exists (select 1 from public.manpower_spk s where s.id = spk_id and s.owner_id = auth.uid()))
  with check (exists (select 1 from public.manpower_spk s where s.id = spk_id and s.owner_id = auth.uid()));

-- Laporan harian lapangan (satu per proyek per tanggal).
create table if not exists public.daily_reports (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  tanggal date not null default current_date,
  cuaca text,
  catatan text,
  kendala text,
  foto_urls text[] not null default '{}',
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, tanggal)
);
alter table public.daily_reports enable row level security;
drop policy if exists "daily_reports: via proyek" on public.daily_reports;
create policy "daily_reports: via proyek" on public.daily_reports
  for all using (public.milik_proyek(project_id)) with check (public.milik_proyek(project_id));

-- Kehadiran per SPK (orang/tim) di hari itu — bahan kriteria "disiplin".
create table if not exists public.daily_report_hadir (
  report_id uuid not null references public.daily_reports (id) on delete cascade,
  spk_id uuid not null references public.manpower_spk (id) on delete cascade,
  hadir boolean not null default true,
  primary key (report_id, spk_id)
);
alter table public.daily_report_hadir enable row level security;
drop policy if exists "daily_report_hadir: via laporan" on public.daily_report_hadir;
create policy "daily_report_hadir: via laporan" on public.daily_report_hadir
  for all using (exists (select 1 from public.daily_reports r where r.id = report_id and public.milik_proyek(r.project_id)))
  with check (exists (select 1 from public.daily_reports r where r.id = report_id and public.milik_proyek(r.project_id)));

-- Volume terpasang per item SPK + lolos/tidak QC — bahan kriteria "volume memenuhi standar".
create table if not exists public.daily_report_volumes (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.daily_reports (id) on delete cascade,
  spk_item_id uuid not null references public.manpower_spk_items (id) on delete cascade,
  volume numeric(16,3) not null check (volume >= 0),
  lolos_qc boolean not null default true,
  catatan text,
  unique (report_id, spk_item_id)
);
alter table public.daily_report_volumes enable row level security;
drop policy if exists "daily_report_volumes: via laporan" on public.daily_report_volumes;
create policy "daily_report_volumes: via laporan" on public.daily_report_volumes
  for all using (exists (select 1 from public.daily_reports r where r.id = report_id and public.milik_proyek(r.project_id)))
  with check (exists (select 1 from public.daily_reports r where r.id = report_id and public.milik_proyek(r.project_id)));

-- =========================== FASE 4 ===========================

-- Lembar gambar (denah/potongan) per proyek. PDF dirender jadi gambar di browser.
create table if not exists public.takeoff_sheets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null,
  image_url text not null,
  width int not null,
  height int not null,
  px_per_m numeric(14,6),
  kalibrasi jsonb,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists takeoff_sheets_project_idx on public.takeoff_sheets (project_id);
alter table public.takeoff_sheets enable row level security;
drop policy if exists "takeoff_sheets: via proyek" on public.takeoff_sheets;
create policy "takeoff_sheets: via proyek" on public.takeoff_sheets
  for all using (public.milik_proyek(project_id)) with check (public.milik_proyek(project_id));

-- Ukuran yang digambar di atas lembar. Koordinat dalam piksel gambar asli.
create table if not exists public.takeoff_marks (
  id uuid primary key default gen_random_uuid(),
  sheet_id uuid not null references public.takeoff_sheets (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  tipe text not null check (tipe in ('panjang', 'luas', 'jumlah', 'dinding', 'plat')),
  label text not null default '',
  warna text not null default '#fd6701',
  points jsonb not null,
  tinggi numeric(10,3),
  tebal numeric(10,3),
  pengurang numeric(14,3) not null default 0,
  ahsp_item_id uuid references public.ahsp_items (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists takeoff_marks_sheet_idx on public.takeoff_marks (sheet_id);
create index if not exists takeoff_marks_project_idx on public.takeoff_marks (project_id);
alter table public.takeoff_marks enable row level security;
drop policy if exists "takeoff_marks: via proyek" on public.takeoff_marks;
create policy "takeoff_marks: via proyek" on public.takeoff_marks
  for all using (public.milik_proyek(project_id)) with check (public.milik_proyek(project_id));

-- Baris RAB yang volumenya diisi dari take-off (diperbarui, bukan digandakan, saat dikirim ulang).
alter table public.rab_items
  add column if not exists dari_takeoff boolean not null default false;
