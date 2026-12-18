-- Setelah 28. Mandat penetapan lembaga dan antrean usulan gaji pokok.
-- RPC tambah pegawai 25 memakai hris_managed_grant. Tidak memberi mandat otomatis.
begin;

create or replace function hris.hris_managed_grant(p_permission text, p_branch_id uuid)
returns boolean language sql immutable set search_path = pg_catalog, pg_temp
as $$
  select coalesce(p_permission in ('manpower.read','manpower.manage','manpower.review','manpower.approve','wage.nominal.read','wage.draft')
    or (p_permission in ('policy.read','policy.manage','wage.decide') and p_branch_id is null), false);
$$;

create or replace function hris.hris_staffing_access_settings()
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform hris.hris_require_access_manager();

  return jsonb_build_object(
    'supportsPolicy', true, 'supportsNominal', true, 'supportsWageDraft', true, 'supportsWageDecide', true,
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
    raise exception 'hris: Izin tidak tersedia atau cakupan salah. Kebijakan dan penetapan berlaku untuk seluruh lembaga.' using errcode = '22023';
  end if;
  if p_branch_id is not null and not exists (select 1 from public.cabang where id = p_branch_id) then
    raise exception 'hris: cabang tidak ditemukan' using errcode = '22023';
  end if;

  if p_permission in ('policy.read','policy.manage','wage.nominal.read','wage.draft','wage.decide') and (p_id is null or not exists (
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

revoke all on function hris.hris_managed_grant(text,uuid),
  hris.hris_staffing_access_settings(), hris.hris_save_staffing_access(uuid,text,text,uuid,boolean),
  hris.hris_add_staffing_access_for_employee(uuid,uuid,text,uuid) from public,anon,authenticated;
grant execute on function hris.hris_staffing_access_settings(),
  hris.hris_save_staffing_access(uuid,text,text,uuid,boolean),
  hris.hris_add_staffing_access_for_employee(uuid,uuid,text,uuid) to authenticated;
-- Baca hanya usulan yang boleh ditinjau. Nominal lama dibatasi pada cabang yang sama.
create or replace function hris.hris_ssu_review_queue()
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, pg_temp as $$
declare
  result jsonb;
begin
  perform hris.hris_require_wage_permission('wage.decide');
  with allowed as (
    select id, cabang from public.cabang where hris.hris_has_permission('wage.nominal.read',id)
  )
  select jsonb_build_object(
    'branches',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',cabang) order by cabang,id)
      from allowed),'[]'::jsonb),
    'proposals',coalesce((select jsonb_agg(jsonb_build_object(
      'id',d.id,'branchId',b.id,'branch',b.cabang,'employee',d.employee_name_snapshot,
      'job',c.jabatan_name_snapshot,'grade',d.grade,'effective',d.effective_from,
      'recommended',c.recommended_salary,'amount',d.official_salary,'reason',d.reason_for_difference,
      'revision',d.supersedes_id is not null,'previous',old.official_salary
    ) order by d.created_at,d.id)
    from allowed b join hris.hris_wage_decisions d on d.cabang_id=b.id
    join hris.hris_wage_calculations c on c.id=d.calculation_id and c.cabang_id=b.id and c.pegawai_id=d.pegawai_id
    left join hris.hris_wage_decisions old on old.id=d.supersedes_id and old.cabang_id=b.id
      and old.pegawai_id=d.pegawai_id and old.component=d.component and old.status='approved'
    where d.status='proposed' and d.component='base_salary'),'[]'::jsonb)
  ) into result;
  return result;
end $$;
revoke all on function hris.hris_ssu_review_queue() from public,anon,authenticated;
grant execute on function hris.hris_ssu_review_queue() to authenticated;
notify pgrst, 'reload schema';
commit;
