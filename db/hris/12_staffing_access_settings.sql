-- Pengaturan mandat Perencanaan Pegawai. Memerlukan fondasi 01–06 dan 08.
begin;

create function hris.hris_require_access_manager()
returns void
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if not hris.hris_session_verified() then
    raise exception 'hris: sesi terverifikasi diperlukan' using errcode = '42501';
  end if;
  perform hris.hris_require_permission('access.manage');
end;
$$;

create function hris.hris_staffing_access_settings()
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform hris.hris_require_access_manager();

  return jsonb_build_object(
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
      where g.permission in ('manpower.read', 'manpower.manage', 'manpower.review', 'manpower.approve')
        and g.bidang_id is null and g.revoked_at is null
    ), '[]')
  );
end;
$$;

create function hris.hris_save_staffing_access(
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
      and g.permission in ('manpower.read', 'manpower.manage', 'manpower.review', 'manpower.approve')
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

  if p_permission is null or p_permission not in (
    'manpower.read', 'manpower.manage', 'manpower.review', 'manpower.approve'
  ) then
    raise exception 'hris: pilih izin Perencanaan Pegawai' using errcode = '22023';
  end if;
  if p_branch_id is not null and not exists (select 1 from public.cabang where id = p_branch_id) then
    raise exception 'hris: cabang tidak ditemukan' using errcode = '22023';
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

revoke all on function hris.hris_require_access_manager(), hris.hris_staffing_access_settings(),
  hris.hris_save_staffing_access(uuid, text, text, uuid, boolean) from public, anon, authenticated;
grant execute on function hris.hris_staffing_access_settings(),
  hris.hris_save_staffing_access(uuid, text, text, uuid, boolean) to authenticated;

commit;
