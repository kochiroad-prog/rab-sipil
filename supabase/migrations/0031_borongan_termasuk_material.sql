-- Harga borongan yang ditulis tukang umumnya SUDAH termasuk material (tukang yang belanja).
-- Bawaan true: material breakdown estimator hanya membagi harga itu jadi porsi material & jasa,
-- tidak ditambahkan di atasnya, dan tidak ikut dibeli lewat Purchasing.
alter table borongan_sheets add column if not exists termasuk_material boolean not null default true;
alter table rab_items add column if not exists material_pemborong boolean not null default false;
comment on column rab_items.material_pemborong is 'Material disediakan pemborong (borongan all-in) — tidak masuk daftar beli Purchasing.';
