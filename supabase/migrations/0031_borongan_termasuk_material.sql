-- Bawaan FALSE: harga tukang = jasa saja, material estimator ditambahkan & dibeli lewat Purchasing.
-- TRUE (dipilih per lembar): harga tukang sudah termasuk material; breakdown hanya membagi harga itu.
alter table borongan_sheets add column if not exists termasuk_material boolean not null default false;
alter table rab_items add column if not exists material_pemborong boolean not null default false;
comment on column rab_items.material_pemborong is 'Material disediakan pemborong (borongan all-in) — tidak masuk daftar beli Purchasing.';
