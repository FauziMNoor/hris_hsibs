-- Setelah 12, 13, 25, dan 29. Simpan tambah/cabut mandat sekaligus dari matriks
-- Pengaturan Mandat. Satu panggilan diproses dalam satu transaksi; RPC lama tetap ada.
begin;

create or replace function hris.hris_save_staffing_access_bulk(p_changes jsonb)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_change jsonb;
  v_action text;
  v_id uuid;
  v_employee_id uuid;
  v_user_id uuid;
  v_permission text;
  v_branch_id uuid;
  v_grant hris.hris_access_grants%rowtype;
begin
  perform hris.hris_require_access_manager();

  if p_changes is null or jsonb_typeof(p_changes) <> 'array' then
    raise exception 'hris: daftar perubahan mandat tidak valid' using errcode = '22023';
  end if;
  if jsonb_array_length(p_changes) = 0 then
    raise exception 'hris: tidak ada perubahan mandat' using errcode = '22023';
  end if;
  if jsonb_array_length(p_changes) > 500 then
    raise exception 'hris: terlalu banyak perubahan mandat dalam satu permintaan' using errcode = '22023';
  end if;

  for v_change in select value from jsonb_array_elements(p_changes) loop
    if jsonb_typeof(v_change) <> 'object' then
      raise exception 'hris: daftar perubahan mandat tidak valid' using errcode = '22023';
    end if;
    v_action := v_change->>'action';

    if v_action = 'revoke' then
      begin
        v_id := (v_change->>'id')::uuid;
      exception
        when others then
          raise exception 'hris: mandat yang akan dicabut tidak valid' using errcode = '22023';
      end;

      select * into v_grant
      from hris.hris_access_grants g
      where g.id = v_id and g.revoked_at is null and g.bidang_id is null
        and hris.hris_managed_grant(g.permission, g.cabang_id)
      for update;

      if not found then
        raise exception 'hris: mandat tidak tersedia atau sudah dicabut' using errcode = '22023';
      end if;

      update hris.hris_access_grants set revoked_at = now() where id = v_grant.id;
    elsif v_action = 'grant' then
      begin
        v_employee_id := (v_change->>'employeeId')::uuid;
        v_user_id := (v_change->>'userId')::uuid;
        v_branch_id := nullif(v_change->>'branchId', '')::uuid;
      exception
        when others then
          raise exception 'hris: data mandat baru tidak valid' using errcode = '22023';
      end;

      v_permission := v_change->>'permission';
      if not hris.hris_managed_grant(v_permission, v_branch_id) then
        raise exception 'hris: Izin tidak tersedia atau cakupan salah. Kebijakan dan penetapan berlaku untuk semua cabang.'
          using errcode = '22023';
      end if;
      if v_branch_id is not null and not exists (select 1 from public.cabang where id = v_branch_id) then
        raise exception 'hris: cabang tidak ditemukan' using errcode = '22023';
      end if;
      if not exists (
        select 1 from hris.hris_staffing_employee_accounts e
        where e.employee_id = v_employee_id and e.user_id = v_user_id
      ) then
        raise exception 'hris: akun login pegawai tidak tersedia atau sudah berubah; pilih ulang pegawai'
          using errcode = '22023';
      end if;
      if exists (
        select 1 from hris.hris_access_grants g
        where g.user_id = v_user_id and g.permission = v_permission
          and g.cabang_id is not distinct from v_branch_id
          and g.bidang_id is null and g.revoked_at is null
      ) then
        raise exception 'hris: akun sudah memiliki mandat ini untuk cakupan tersebut'
          using errcode = '22023';
      end if;

      insert into hris.hris_access_grants (user_id, permission, cabang_id, granted_by)
      values (v_user_id, v_permission, v_branch_id, auth.uid());
    else
      raise exception 'hris: tindakan mandat tidak dikenal' using errcode = '22023';
    end if;
  end loop;

  return hris.hris_staffing_access_settings();
exception
  when unique_violation then
    raise exception 'hris: akun sudah memiliki mandat ini untuk cakupan tersebut'
      using errcode = '22023';
end;
$$;

revoke all on function hris.hris_save_staffing_access_bulk(jsonb)
  from public, anon, authenticated;
grant execute on function hris.hris_save_staffing_access_bulk(jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
