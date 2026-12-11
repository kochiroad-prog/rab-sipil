-- Koreksi kebutuhan material per proyek (± dari hitungan AHSP) + persetujuan RKS oleh PM.
alter table project_material_specs
  add column if not exists koreksi_qty numeric not null default 0,
  add column if not exists alasan_koreksi text,
  add column if not exists koreksi_oleh text,
  add column if not exists koreksi_at timestamptz;

alter table projects
  add column if not exists rks_disetujui_at timestamptz,
  add column if not exists rks_disetujui_oleh text,
  add column if not exists rks_catatan text,
  add column if not exists rks_sidik text,
  add column if not exists rks_potret jsonb;

create table if not exists public.project_harga_log (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  dibuat_at timestamptz not null default now(),
  oleh text,
  jenis text not null,
  uraian text not null,
  alasan text
);
create index if not exists project_harga_log_proyek on public.project_harga_log (project_id, dibuat_at desc);
alter table public.project_harga_log enable row level security;
create policy "project_harga_log: pemilik proyek" on public.project_harga_log
  for all using (public.milik_proyek(project_id)) with check (public.milik_proyek(project_id));
