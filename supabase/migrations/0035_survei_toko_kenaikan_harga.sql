-- 0035 — Survei toko dari foto (AI) & kenaikan harga per supplier.
alter table public.material_suppliers add column if not exists merk text, add column if not exists satuan_jual text, add column if not exists berlaku_sampai date;
alter table public.suppliers add column if not exists kontak_nama text;

create table if not exists public.supplier_surveys (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  supplier_id uuid references public.suppliers(id) on delete set null,
  project_id uuid references public.projects(id) on delete set null,
  tanggal date not null default current_date,
  foto_urls text[] not null default '{}',
  ketentuan jsonb not null default '{}'::jsonb,
  jumlah_item integer not null default 0,
  model text,
  created_at timestamptz not null default now()
);
alter table public.supplier_surveys enable row level security;
create policy "supplier_surveys: milik sendiri" on public.supplier_surveys for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create table if not exists public.supplier_kenaikan_harga (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  supplier_id uuid references public.suppliers(id) on delete cascade,
  persen numeric not null,
  jumlah_item integer not null default 0,
  ikut_harga_utama boolean not null default true,
  catatan text,
  oleh text,
  created_at timestamptz not null default now()
);
alter table public.supplier_kenaikan_harga enable row level security;
create policy "supplier_kenaikan_harga: milik sendiri" on public.supplier_kenaikan_harga for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
