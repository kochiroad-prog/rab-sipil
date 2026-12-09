-- Tenaga kerja setara Rabtor: spesialisasi, rekening terstruktur, alamat, upah per jam,
-- skor kualitas/kecepatan, dan status kerja beralasan.
alter table public.labours drop constraint if exists labours_kategori_check;
alter table public.labours add constraint labours_kategori_check check (kategori in (
  'tukang_batu','tukang_besi','tukang_kayu','tukang_cat','tukang_keramik','tukang_listrik',
  'tukang_pipa','tukang_las','tukang_gypsum','tukang_taman','mandor','operator_alat','helper','lainnya'));

alter table public.labours
  add column if not exists spesialisasi text[] not null default '{}',
  add column if not exists hourly_rate numeric,
  add column if not exists address text,
  add column if not exists bank_name text,
  add column if not exists account_number text,
  add column if not exists account_name text,
  add column if not exists quality_score numeric(2,1),
  add column if not exists speed_score numeric(2,1),
  add column if not exists status_kerja text not null default 'aktif',
  add column if not exists status_alasan text,
  add column if not exists status_pada timestamptz;
alter table public.labours drop constraint if exists labours_status_kerja_check;
alter table public.labours add constraint labours_status_kerja_check check (status_kerja in ('aktif','peringatan','blacklist'));
alter table public.labours drop constraint if exists labours_skor_check;
alter table public.labours add constraint labours_skor_check check (
  (quality_score is null or quality_score between 1 and 5) and (speed_score is null or speed_score between 1 and 5));

-- Aktivitas kerja bawaan (owner_id null) tidak bisa disunting langsung; salinan milik
-- user menunjuk yang digantikannya, dan pembaca menyembunyikan bawaan yang sudah diganti.
alter table public.work_activities add column if not exists menggantikan_id uuid references public.work_activities (id) on delete set null;
alter table public.work_activities drop constraint if exists work_activities_skill_kategori_check;
alter table public.work_activities add constraint work_activities_skill_kategori_check check (skill_kategori in (
  'tukang_batu','tukang_besi','tukang_kayu','tukang_cat','tukang_keramik','tukang_listrik',
  'tukang_pipa','tukang_las','tukang_gypsum','tukang_taman','mandor','operator_alat','helper','lainnya'));
