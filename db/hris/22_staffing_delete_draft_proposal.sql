-- Hapus usulan perencanaan pegawai berstatus draft beserta kandidatnya.
-- Hanya draft yang dapat dihapus (bukan dikembalikan/diajukan/disetujui),
-- memerlukan mandat manpower.manage pada cakupan cabang usulan. Kandidat
-- dihapus lebih dulu karena FK kandidat -> usulan tanpa ON DELETE CASCADE.
-- Audit kedua tabel tetap tercatat lewat trigger yang sudah terpasang.
-- Dapat dijalankan ulang (create or replace); tidak mengubah data tersimpan.
-- Prasyarat: migrasi 11 (tabel usulan/kandidat) dan 08 (helper sesi).
begin;

create or replace function hris.hris_staffing_delete_proposal(p_id uuid)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_plan hris.hris_staffing_proposals%rowtype;
  v_candidates integer := 0;
begin
  if not coalesce(hris.hris_session_verified(), false) then
    raise exception 'hris: sesi belum terverifikasi' using errcode = '42501';
  end if;
  if p_id is null then
    raise exception 'hris: usulan tidak tersedia' using errcode = '42501';
  end if;

  select * into v_plan
  from hris.hris_staffing_proposals
  where id = p_id
  for update;
  if not found then
    raise exception 'hris: usulan tidak tersedia' using errcode = '42501';
  end if;

  perform hris.hris_require_permission('manpower.manage', v_plan.cabang_id);

  if v_plan.status <> 'draft' then
    raise exception 'hris: hanya usulan berstatus draft yang dapat dihapus'
      using errcode = '22023';
  end if;

  delete from hris.hris_candidates c where c.proposal_id = v_plan.id;
  get diagnostics v_candidates = row_count;
  delete from hris.hris_staffing_proposals p where p.id = v_plan.id;

  return jsonb_build_object(
    'deleted', true,
    'candidatesDeleted', v_candidates
  );
end;
$$;

revoke all on function hris.hris_staffing_delete_proposal(uuid) from public, anon;
grant execute on function hris.hris_staffing_delete_proposal(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
