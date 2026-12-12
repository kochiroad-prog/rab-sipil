-- 0034 — Pekerjaan Tambah Kurang (CCO), SPK Kontrak (klien → GoStruc, sinkron OMNISALES),
-- BAST (bertahap / PHO / FHO), RKS dokumen (pasal + log perubahan).

-- ============ Tambah Kurang (Contract Change Order) ============
create table if not exists public.project_cco (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  nomor text not null,
  tanggal date not null default current_date,
  judul text not null default 'Pekerjaan tambah kurang',
  kategori text not null default 'permintaan_klien'
    check (kategori in ('permintaan_klien','perubahan_desain','kondisi_lapangan','koreksi_volume','lainnya')),
  alasan text,
  diminta_oleh text,
  dampak_hari integer not null default 0,
  status text not null default 'draft' check (status in ('draft','diajukan','disetujui','ditolak')),
  diputus_oleh text,
  diputus_at timestamptz,
  catatan_putusan text,
  foto_urls text[] not null default '{}',
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists project_cco_project_idx on public.project_cco(project_id);

create table if not exists public.project_cco_items (
  id uuid primary key default gen_random_uuid(),
  cco_id uuid not null references public.project_cco(id) on delete cascade,
  jenis text not null check (jenis in ('tambah','kurang')),
  rab_item_id uuid references public.rab_items(id) on delete set null,
  uraian text not null,
  satuan text not null default 'ls',
  volume numeric not null default 0,
  harga_satuan numeric not null default 0,
  sumber_harga text not null default 'kontrak' check (sumber_harga in ('kontrak','baru')),
  catatan text,
  sort integer not null default 0
);
create index if not exists project_cco_items_cco_idx on public.project_cco_items(cco_id);

-- ============ SPK Kontrak (Surat Perintah Kerja dari klien) ============
create table if not exists public.project_spk_kontrak (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  nomor text not null,
  tanggal date not null default current_date,
  pemberi_nama text, pemberi_jabatan text, pemberi_alamat text, pemberi_kontak text,
  penerima_nama text, penerima_jabatan text,
  nilai numeric not null default 0,
  termasuk_ppn boolean not null default true,
  mulai date, selesai date,
  masa_pemeliharaan_hari integer not null default 90,
  retensi_pct numeric not null default 5,
  termin jsonb not null default '[]'::jsonb,
  items jsonb not null default '[]'::jsonb,
  klausul text,
  catatan text,
  status text not null default 'draft' check (status in ('draft','aktif','selesai','batal')),
  omnisales_spk_id text,
  omnisales_nomor text,
  sinkron_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists project_spk_kontrak_project_idx on public.project_spk_kontrak(project_id);

-- ============ BAST ============
create table if not exists public.project_bast (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  jenis text not null check (jenis in ('tahap','pho','fho')),
  nomor text not null,
  tanggal date not null default current_date,
  progres_pct numeric not null default 0,
  nilai_kontrak numeric not null default 0,
  nilai_diserahkan numeric not null default 0,
  nilai_tagihan numeric not null default 0,
  retensi_pct numeric not null default 5,
  retensi_nominal numeric not null default 0,
  masa_pemeliharaan_hari integer,
  pihak_pertama text, jabatan_pertama text,
  pihak_kedua text, jabatan_kedua text,
  checklist jsonb not null default '[]'::jsonb,
  catatan text,
  foto_urls text[] not null default '{}',
  status text not null default 'draft' check (status in ('draft','ditandatangani','batal')),
  ditandatangani_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists project_bast_project_idx on public.project_bast(project_id);

-- ============ RKS (Rencana Kerja dan Syarat-syarat) ============
create table if not exists public.project_rks (
  project_id uuid primary key references public.projects(id) on delete cascade,
  versi integer not null default 0,
  status text not null default 'draft' check (status in ('draft','diajukan','disetujui')),
  judul text,
  disetujui_oleh text,
  disetujui_at timestamptz,
  catatan text,
  updated_at timestamptz not null default now()
);

create table if not exists public.project_rks_pasal (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  bab text not null check (bab in ('umum','administrasi','teknis','bahan')),
  urut integer not null default 0,
  judul text not null,
  isi text not null default '',
  diubah_oleh text,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists project_rks_pasal_project_idx on public.project_rks_pasal(project_id, bab, urut);

create table if not exists public.project_rks_log (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  pasal_id uuid,
  versi integer,
  aksi text not null,
  judul text,
  isi_lama text,
  isi_baru text,
  alasan text,
  oleh text,
  created_at timestamptz not null default now()
);
create index if not exists project_rks_log_project_idx on public.project_rks_log(project_id, created_at desc);

-- ============ RLS ============
alter table public.project_cco enable row level security;
alter table public.project_cco_items enable row level security;
alter table public.project_spk_kontrak enable row level security;
alter table public.project_bast enable row level security;
alter table public.project_rks enable row level security;
alter table public.project_rks_pasal enable row level security;
alter table public.project_rks_log enable row level security;

drop policy if exists "project_cco: pemilik proyek" on public.project_cco;
create policy "project_cco: pemilik proyek" on public.project_cco for all using (milik_proyek(project_id)) with check (milik_proyek(project_id));
drop policy if exists "project_cco_items: via cco" on public.project_cco_items;
create policy "project_cco_items: via cco" on public.project_cco_items for all
  using (exists (select 1 from public.project_cco c where c.id = cco_id and milik_proyek(c.project_id)))
  with check (exists (select 1 from public.project_cco c where c.id = cco_id and milik_proyek(c.project_id)));
drop policy if exists "project_spk_kontrak: pemilik proyek" on public.project_spk_kontrak;
create policy "project_spk_kontrak: pemilik proyek" on public.project_spk_kontrak for all using (milik_proyek(project_id)) with check (milik_proyek(project_id));
drop policy if exists "project_bast: pemilik proyek" on public.project_bast;
create policy "project_bast: pemilik proyek" on public.project_bast for all using (milik_proyek(project_id)) with check (milik_proyek(project_id));
drop policy if exists "project_rks: pemilik proyek" on public.project_rks;
create policy "project_rks: pemilik proyek" on public.project_rks for all using (milik_proyek(project_id)) with check (milik_proyek(project_id));
drop policy if exists "project_rks_pasal: pemilik proyek" on public.project_rks_pasal;
create policy "project_rks_pasal: pemilik proyek" on public.project_rks_pasal for all using (milik_proyek(project_id)) with check (milik_proyek(project_id));
drop policy if exists "project_rks_log: pemilik proyek" on public.project_rks_log;
create policy "project_rks_log: pemilik proyek" on public.project_rks_log for all using (milik_proyek(project_id)) with check (milik_proyek(project_id));
