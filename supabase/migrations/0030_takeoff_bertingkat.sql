-- Take-off bertingkat: tiap lembar punya lantai, peran (denah/atap/lain), elevasi manual (opsional),
-- dan titik acuan (px) untuk menyejajarkan lembar-lembar dalam satu gedung 3D.
alter table public.takeoff_sheets
  add column if not exists lantai int not null default 1,
  add column if not exists peran text not null default 'denah',
  add column if not exists elevasi numeric(8,3),
  add column if not exists acuan jsonb;
alter table public.takeoff_sheets drop constraint if exists takeoff_sheets_peran_check;
alter table public.takeoff_sheets add constraint takeoff_sheets_peran_check check (peran in ('denah','atap','lain'));
alter table public.takeoff_sheets drop constraint if exists takeoff_sheets_lantai_check;
alter table public.takeoff_sheets add constraint takeoff_sheets_lantai_check check (lantai between -3 and 60);
