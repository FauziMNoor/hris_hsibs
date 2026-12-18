-- Setelah 12 dan 13. Mandat SSU tingkat lembaga untuk RPC 24.
begin;

create or replace function hris.hris_managed_grant(p_permission text, p_branch_id uuid)
returns boolean language sql immutable set search_path = pg_catalog, pg_temp
as $$
  select coalesce(p_permission in ('manpower.read','manpower.manage','manpower.review','manpower.approve')
    or (p_permission in ('policy.read','policy.manage') and p_branch_id is null), false);
$$;

create or replace function hris.hris_staffing_access_settings()
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform hris.hris_require_access_manager();

  return jsonb_build_object(
    'supportsPolicy', true,
    'branches', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.cabang) order by c.cabang)
      from public.cabang c
    ), '[]'),
    'grants', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', g.id, 'userId', g.user_id, 'email', u.email, 'permission', g.permission,
        'branchId', g.cabang_id, 'validFrom', g.valid_from, 'validTo', g.valid_to,
        'active', g.valid_from <= current_date and (g.valid_to is null or g.valid_to >= current_date)
      ) order by u.email, g.permission, g.id)
      from hris.hris_access_grants g
      left join auth.users u on u.id = g.user_id
      where hris.hris_managed_grant(g.permission,g.cabang_id)
        and g.bidang_id is null and g.revoked_at is null
    ), '[]')
  );
end;
$$;

create or replace function hris.hris_save_staffing_access(
  p_id uuid, p_email text, p_permission text, p_branch_id uuid, p_revoke boolean
)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_user_id uuid;
  v_grant hris.hris_access_grants%rowtype;
begin
  perform hris.hris_require_access_manager();

  if p_id is not null then
    select * into v_grant
    from hris.hris_access_grants g
    where g.id = p_id and g.revoked_at is null and g.bidang_id is null
      and hris.hris_managed_grant(g.permission,g.cabang_id)
    for update;

    if not found then
      raise exception 'hris: mandat tidak tersedia atau sudah dicabut' using errcode = '22023';
    end if;
  end if;

  if p_revoke then
    if p_id is null then
      raise exception 'hris: pilih mandat yang akan dicabut' using errcode = '22023';
    end if;
    update hris.hris_access_grants set revoked_at = now() where id = v_grant.id;
    return hris.hris_staffing_access_settings();
  end if;

  if not hris.hris_managed_grant(p_permission,p_branch_id) then
    raise exception 'hris: Izin tidak tersedia atau cakupan salah. Mandat SSU berlaku untuk seluruh lembaga.' using errcode = '22023';
  end if;
  if p_branch_id is not null and not exists (select 1 from public.cabang where id = p_branch_id) then
    raise exception 'hris: cabang tidak ditemukan' using errcode = '22023';
  end if;

  if p_permission in ('policy.read','policy.manage') and (p_id is null or not exists (
    select from hris.hris_staffing_employee_accounts e where e.user_id=v_grant.user_id
  )) then
    raise exception 'hris: Pilih pegawai aktif dengan akun HIBRO yang terhubung.' using errcode = '22023';
  end if;
  if p_id is null then
    select u.id into strict v_user_id
    from auth.users u
    where lower(u.email) = lower(btrim(p_email));

    insert into hris.hris_access_grants (user_id, permission, cabang_id, granted_by)
    values (v_user_id, p_permission, p_branch_id, auth.uid());
  else
    update hris.hris_access_grants
    set permission = p_permission, cabang_id = p_branch_id
    where id = v_grant.id;
  end if;

  return hris.hris_staffing_access_settings();
exception
  when no_data_found then
    raise exception 'hris: akun login dengan email tersebut tidak ditemukan' using errcode = '22023';
  when too_many_rows then
    raise exception 'hris: email tersebut cocok dengan lebih dari satu akun' using errcode = '22023';
  when unique_violation then
    raise exception 'hris: akun sudah memiliki mandat ini untuk cakupan tersebut' using errcode = '22023';
end;
$$;

create or replace function hris.hris_add_staffing_access_for_employee(
  p_employee_id uuid, p_user_id uuid, p_permission text, p_branch_id uuid
)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform hris.hris_require_access_manager();

  if not hris.hris_managed_grant(p_permission,p_branch_id) then
    raise exception 'hris: Izin tidak tersedia atau cakupan salah. Mandat SSU berlaku untuk seluruh lembaga.' using errcode = '22023';
  end if;
  if p_branch_id is not null and not exists (select 1 from public.cabang where id = p_branch_id) then
    raise exception 'hris: cabang tidak ditemukan' using errcode = '22023';
  end if;

  insert into hris.hris_access_grants (user_id, permission, cabang_id, granted_by)
  select e.user_id, p_permission, p_branch_id, auth.uid()
  from hris.hris_staffing_employee_accounts e
  where e.employee_id = p_employee_id and e.user_id = p_user_id;

  if not found then
    raise exception 'hris: akun login pegawai tidak tersedia atau sudah berubah; pilih ulang pegawai'
      using errcode = '22023';
  end if;

  return hris.hris_staffing_access_settings();
exception
  when unique_violation then
    raise exception 'hris: akun sudah memiliki mandat ini untuk cakupan tersebut' using errcode = '22023';
end;
$$;

revoke all on function hris.hris_managed_grant(text,uuid),
  hris.hris_staffing_access_settings(), hris.hris_save_staffing_access(uuid,text,text,uuid,boolean),
  hris.hris_add_staffing_access_for_employee(uuid,uuid,text,uuid) from public,anon,authenticated;
grant execute on function hris.hris_staffing_access_settings(),
  hris.hris_save_staffing_access(uuid,text,text,uuid,boolean),
  hris.hris_add_staffing_access_for_employee(uuid,uuid,text,uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
