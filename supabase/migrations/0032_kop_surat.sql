-- Kop surat: logo & identitas lengkap perusahaan untuk semua PDF (penawaran, PO, SPK, take-off).
alter table company_profile
  add column if not exists logo_url text,
  add column if not exists website text,
  add column if not exists npwp text,
  add column if not exists kota text,
  add column if not exists penandatangan text,
  add column if not exists jabatan_penandatangan text,
  add column if not exists bank_nama text,
  add column if not exists bank_rekening text,
  add column if not exists bank_atas_nama text,
  add column if not exists catatan_kaki text;

insert into storage.buckets (id, name, public) values ('kop-surat', 'kop-surat', true) on conflict (id) do nothing;
create policy "kop_baca" on storage.objects for select using (bucket_id = 'kop-surat');
create policy "kop_tulis" on storage.objects for insert to authenticated with check (bucket_id = 'kop-surat' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "kop_ubah" on storage.objects for update to authenticated using (bucket_id = 'kop-surat' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "kop_hapus" on storage.objects for delete to authenticated using (bucket_id = 'kop-surat' and (storage.foldername(name))[1] = auth.uid()::text);
