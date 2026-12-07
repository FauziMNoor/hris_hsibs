-- Pemilihan akun untuk mandat Perencanaan Pegawai. Memerlukan migrasi 12.
begin;

create view hris.hris_staffing_employee_accounts as
select k.id as employee_id, k.nama_lengkap as name, u.id as user_id, u.email
from public.kepegawaian k
join public.users_hibro h on h.kepegawaian_id = k.id and h.is_active
join auth.users u on u.id = h.id
where k.status = 'active'
  and (k.user_id is null or k.user_id = u.id)
  and nullif(btrim(u.email), '') is not null;

create function hris.hris_staffing_access_employees()
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform hris.hris_require_access_manager();

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', e.employee_id, 'userId', e.user_id, 'name', e.name, 'email', e.email,
      'branchId', b.branch_id
    ) order by e.name, e.email, e.employee_id)
    from hris.hris_staffing_employee_accounts e
    left join lateral (
      select case
        when count(*) filter (where l.is_primary) = 1
          then (array_agg(c.id) filter (where l.is_primary))[1]
        when count(*) = 1 then (array_agg(c.id))[1]
      end as branch_id
      from public.kepegawaian_cabang l
      join public.cabang c on c.id = l.cabang_id
      where l.kepegawaian_id = e.employee_id
    ) b on true
  ), '[]');
end;
$$;

create function hris.hris_add_staffing_access_for_employee(
  p_employee_id uuid, p_user_id uuid, p_permission text, p_branch_id uuid
)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform hris.hris_require_access_manager();

  if p_permission is null or p_permission not in (
    'manpower.read', 'manpower.manage', 'manpower.review', 'manpower.approve'
  ) then
    raise exception 'hris: pilih izin Perencanaan Pegawai' using errcode = '22023';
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

revoke all on hris.hris_staffing_employee_accounts from public, anon, authenticated;
revoke all on function hris.hris_staffing_access_employees(),
  hris.hris_add_staffing_access_for_employee(uuid, uuid, text, uuid) from public, anon, authenticated;
grant execute on function hris.hris_staffing_access_employees(),
  hris.hris_add_staffing_access_for_employee(uuid, uuid, text, uuid) to authenticated;

commit;
