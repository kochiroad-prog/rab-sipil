-- Diterapkan ke database lewat MCP pada 10 Des 2026 (nama migrasi: 0028_material_supplier_spek).
-- Supplier setara Rabtor
alter table public.suppliers
  add column if not exists email text,
  add column if not exists address text,
  add column if not exists supplier_type text,
  add column if not exists category text not null default 'material',
  add column if not exists channel text,
  add column if not exists store_link text,
  add column if not exists bank_name text,
  add column if not exists account_name text,
  add column if not exists account_number text;
alter table public.suppliers drop constraint if exists suppliers_category_check;
alter table public.suppliers add constraint suppliers_category_check check (category in ('material','operasional'));
alter table public.suppliers drop constraint if exists suppliers_channel_check;
alter table public.suppliers add constraint suppliers_channel_check check (channel is null or channel in ('online','offline'));

alter table public.materials
  add column if not exists purchase_url text,
  add column if not exists thickness_mm numeric,
  add column if not exists minimum_stock numeric not null default 0;

-- Penyesuaian milik user atas material bawaan (owner_id null) — copy-on-write.
create table if not exists public.material_overrides (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  material_id uuid not null references public.materials (id) on delete cascade,
  code text, name text, unit text, category text, kind text,
  price numeric, waste_pct numeric, brand text, specification text,
  supplier_id uuid references public.suppliers (id) on delete set null,
  image_url text, purchase_url text, aliases text[],
  length_mm numeric, sheet_width_mm numeric, sheet_height_mm numeric, thickness_mm numeric,
  coverage_per_unit numeric, minimum_stock numeric, tkdn_percent numeric,
  disembunyikan boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (owner_id, material_id)
);
alter table public.material_overrides enable row level security;
create policy "material_overrides: milik sendiri" on public.material_overrides
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- SATU-SATUNYA cara membaca material: bawaan + penyesuaian milik user yang login.
create or replace view public.materials_v with (security_invoker = true) as
select
  m.id, m.owner_id, m.created_at, greatest(m.updated_at, o.updated_at) as updated_at,
  coalesce(o.code, m.code) as code, coalesce(o.name, m.name) as name, coalesce(o.unit, m.unit) as unit,
  coalesce(o.category, m.category) as category, coalesce(o.kind, m.kind) as kind,
  coalesce(o.price, m.price) as price, coalesce(o.waste_pct, m.waste_pct) as waste_pct,
  coalesce(o.brand, m.brand) as brand, coalesce(o.specification, m.specification) as specification,
  coalesce(o.supplier_id, m.supplier_id) as supplier_id, coalesce(o.image_url, m.image_url) as image_url,
  coalesce(o.purchase_url, m.purchase_url) as purchase_url, coalesce(o.aliases, m.aliases) as aliases,
  coalesce(o.length_mm, m.length_mm) as length_mm, m.diameter_mm,
  coalesce(o.sheet_width_mm, m.sheet_width_mm) as sheet_width_mm,
  coalesce(o.sheet_height_mm, m.sheet_height_mm) as sheet_height_mm,
  coalesce(o.thickness_mm, m.thickness_mm) as thickness_mm,
  coalesce(o.coverage_per_unit, m.coverage_per_unit) as coverage_per_unit, m.consumption_per_m2,
  coalesce(o.minimum_stock, m.minimum_stock) as minimum_stock,
  coalesce(o.tkdn_percent, m.tkdn_percent) as tkdn_percent,
  (o.material_id is not null) as disesuaikan,
  coalesce(o.disembunyikan, false) as disembunyikan
from public.materials m
left join public.material_overrides o on o.material_id = m.id and o.owner_id = auth.uid();
grant select on public.materials_v to authenticated;

create table if not exists public.material_suppliers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  material_id uuid not null references public.materials (id) on delete cascade,
  supplier_id uuid not null references public.suppliers (id) on delete cascade,
  harga numeric, catatan text,
  diperbarui_at timestamptz not null default now(),
  unique (owner_id, material_id, supplier_id)
);
alter table public.material_suppliers enable row level security;
create policy "material_suppliers: milik sendiri" on public.material_suppliers
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create table if not exists public.material_price_history (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  material_id uuid not null references public.materials (id) on delete cascade,
  harga_lama numeric, harga_baru numeric not null,
  sumber text, supplier_id uuid references public.suppliers (id) on delete set null,
  dicatat_at timestamptz not null default now()
);
create index if not exists material_price_history_idx on public.material_price_history (material_id, dicatat_at desc);
alter table public.material_price_history enable row level security;
create policy "material_price_history: milik sendiri" on public.material_price_history
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Spesifikasi material per proyek. kunci = material_id atau 'name:<nama>:<satuan>' (sama dengan Purchasing).
create table if not exists public.project_material_specs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  kunci text not null, nama_komponen text not null, satuan text,
  material_id uuid references public.materials (id) on delete set null,
  merk text, spesifikasi text, harga numeric,
  supplier_id uuid references public.suppliers (id) on delete set null,
  catatan text, updated_at timestamptz not null default now(),
  unique (project_id, kunci)
);
alter table public.project_material_specs enable row level security;
create policy "project_material_specs: pemilik proyek" on public.project_material_specs
  for all using (public.milik_proyek(project_id)) with check (public.milik_proyek(project_id));
