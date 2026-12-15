-- Hapus alokasi terpilih dalam satu bulan dengan pemeriksaan mandat dan revisi.
begin;

create or replace function hris.hris_staffing_bulk_delete_allocation(p_data jsonb)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_job uuid := (p_data->>'jobId')::uuid;
  v_branch uuid := (p_data->>'branchId')::uuid;
  v_period text := p_data->>'period';
  v_start date;
  v_end date;
  v_items jsonb := p_data->'items';
  v_deleted integer := 0;
  v_row record;
begin
  if not coalesce(hris.hris_session_verified(), false) then
    raise exception 'hris: sesi belum terverifikasi' using errcode = '42501';
  end if;
  perform hris.hris_require_permission('manpower.manage', v_branch);
  if not exists (
    select 1 from public.jabatan j
    where j.id = v_job and j.cabang_id is not distinct from v_branch
  ) or v_period is null or v_period !~ '^[1-9][0-9]{3}-(0[1-9]|1[0-2])$' then
    raise exception 'hris: jabatan atau bulan penghapusan tidak valid' using errcode = '22023';
  end if;
  if jsonb_typeof(v_items) is distinct from 'array' then
    raise exception 'hris: daftar alokasi yang dihapus harus berupa array' using errcode = '22023';
  end if;
  if jsonb_array_length(v_items) not between 1 and 200 or exists (
    select 1 from jsonb_array_elements(v_items) as items(item)
    where jsonb_typeof(item) <> 'object'
      or not coalesce((item->>'id') ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$', false)
      or not coalesce((item->>'revision') ~ '^[1-9][0-9]{0,9}$', false)
  ) then
    raise exception 'hris: pilih 1–200 catatan dengan ID dan revisi yang valid' using errcode = '22023';
  end if;
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'hris: penghapusan alokasi memerlukan isolasi read committed';
  end if;

  v_start := (v_period || '-01')::date;
  v_end := (v_start + interval '1 month')::date;
  -- Urutan kunci sama dengan RPC Ubah dan Isi berpola. Revisi dicek lagi
  -- lewat DELETE setelah mendapatkan kunci, untuk melewati catatan basi.
  for v_row in
    select a.id, (item->>'revision')::bigint as revision,
      hashtextextended('hris:day:' || a.employee_id::text || ':' || a.work_date::text, 0) as lock_key
    from jsonb_array_elements(v_items) as items(item)
    join hris.hris_staffing_day_allocations a on a.id = (item->>'id')::uuid
    where a.jabatan_id = v_job and (v_branch is null or a.cabang_id = v_branch)
      and a.work_date >= v_start and a.work_date < v_end
    order by lock_key, a.id
  loop
    perform pg_advisory_xact_lock(v_row.lock_key);
    delete from hris.hris_staffing_day_allocations a
    where a.id = v_row.id and a.revision = v_row.revision
      and hris.hris_has_permission('manpower.manage', a.cabang_id);
    if found then v_deleted := v_deleted + 1; end if;
  end loop;

  return jsonb_build_object('deleted', v_deleted, 'skipped', jsonb_array_length(v_items) - v_deleted);
end;
$$;

revoke all on function hris.hris_staffing_bulk_delete_allocation(jsonb) from public, anon;
grant execute on function hris.hris_staffing_bulk_delete_allocation(jsonb) to authenticated;

notify pgrst, 'reload schema';
commit;
