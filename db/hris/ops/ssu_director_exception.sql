-- OPERASIONAL OPSIONAL, bukan migrasi. Hanya dijalankan oleh pengelola database.
-- Periksa UID di Authentication > Users dan rujukan penunjukan sebelum menjalankan.
-- Ganti NULL di tiga baris berikut. Untuk mencabut gunakan 'cabut' dengan UID yang sama.
do $mandat$
declare
  target_uid uuid := null;     -- 'UUID akun Direktur'
  tindakan text := null;       -- 'aktifkan' atau 'cabut'
  dasar text := null;          -- rujukan penunjukan atau pencabutan
begin
  if target_uid is null or tindakan is null or tindakan not in ('aktifkan','cabut')
    or coalesce(dasar,'') !~ '[^[:space:]]' then
    raise exception 'Isi UID Direktur, tindakan, dan dasar pemberian atau pencabutan mandat.';
  end if;
  if to_regclass('hris.hris_uq_ssu_self_approval_director') is null then
    raise exception 'Pasang migrasi 38 terlebih dahulu.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('hris.ssu',0));
  if tindakan='cabut' then
    update hris.hris_access_grants set revoked_at=now(),
      reason=concat_ws(E'\n',reason,'Pencabutan — '||btrim(dasar))
      where permission='policy.self_approve' and user_id=target_uid and revoked_at is null;
    if not found then raise exception 'Tidak ada mandat khusus untuk UID tersebut.'; end if;
    return;
  end if;
  if not exists (select from hris.hris_staffing_employee_accounts where user_id=target_uid) then
    raise exception 'UID tidak terhubung ke akun pegawai aktif.';
  end if;
  if (select count(distinct permission) from hris.hris_access_grants
      where user_id=target_uid and permission in ('policy.manage','policy.decide')
        and cabang_id is null and bidang_id is null and revoked_at is null
        and current_date between valid_from and coalesce(valid_to,'infinity')) <> 2 then
    raise exception 'Aktifkan policy.manage dan policy.decide tingkat lembaga untuk Direktur.';
  end if;
  insert into hris.hris_access_grants(user_id,permission,reason,granted_by)
    values(target_uid,'policy.self_approve',btrim(dasar),auth.uid());
exception when unique_violation then
  raise exception 'Mandat khusus sudah ada. Periksa penunjukan sebelumnya sebelum menggantinya.';
end $mandat$;
